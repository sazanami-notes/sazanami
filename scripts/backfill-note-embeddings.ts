/**
 * note_embeddings を全件作り直す（バックフィル）。
 *
 * 使い方:
 *   TURSO_DATABASE_URL=... TURSO_AUTH_TOKEN=... OPENROUTER_API_KEY=... \
 *     bun run scripts/backfill-note-embeddings.ts [--limit N] [--dry-run]
 *
 * - model と content_hash が一致する行はスキップ（冪等。途中で落ちても再実行で続きから進む）
 * - API へは最大32件ずつまとめて投げる
 * - --limit N   : 先頭から N 件だけ処理する（動作確認用）
 * - --dry-run   : API も DB 書き込みもせず、更新対象件数だけ数える
 *
 * 本番 Turso の URL を渡すとそのまま本番に書き込むので注意（このスクリプトは環境を見ない）。
 */
import { createClient } from '@libsql/client';

import {
	EMBEDDING_BATCH_SIZE,
	EMBEDDING_MODEL,
	embedTexts,
	embeddingText,
	hashText
} from '../src/lib/server/embedding-text';

// SvelteKit の tsconfig は Workers 型のみなので process は globalThis 経由で触る
// （scripts/apply-migrations.ts と同じ流儀。実行は bun）。
const runtime = globalThis as unknown as {
	process: {
		argv: string[];
		env: Record<string, string | undefined>;
		exit(code?: number): never;
	};
};
const env = runtime.process.env;
const exit = (code: number) => runtime.process.exit(code);

type Args = { limit: number; dryRun: boolean; pageSize: number };

function parseArgs(argv: string[]): Args {
	const args: Args = {
		limit: Number.POSITIVE_INFINITY,
		dryRun: false,
		pageSize: EMBEDDING_BATCH_SIZE
	};
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === '--dry-run') {
			args.dryRun = true;
		} else if (arg === '--limit') {
			const value = Number.parseInt(argv[++i] ?? '', 10);
			if (!Number.isFinite(value) || value < 0) {
				throw new Error('--limit requires a non-negative integer');
			}
			args.limit = value;
		} else if (arg === '--help' || arg === '-h') {
			console.log('usage: bun run scripts/backfill-note-embeddings.ts [--limit N] [--dry-run]');
			exit(0);
		} else {
			throw new Error(`unknown argument: ${arg}`);
		}
	}
	return args;
}

const url = env.TURSO_DATABASE_URL;
const authToken = env.TURSO_AUTH_TOKEN;
const apiKey = env.OPENROUTER_API_KEY;
let args: Args = { limit: Number.POSITIVE_INFINITY, dryRun: false, pageSize: EMBEDDING_BATCH_SIZE };

try {
	args = parseArgs(runtime.process.argv.slice(2));
} catch (error) {
	console.error(String(error instanceof Error ? error.message : error));
	exit(2);
}

if (!url) {
	console.error('TURSO_DATABASE_URL is required');
	exit(1);
}
if (!args.dryRun && !apiKey) {
	console.error('OPENROUTER_API_KEY is required (use --dry-run to skip embedding)');
	exit(1);
}

const db = createClient({ url, authToken });

type NoteRow = { id: string; title: string | null; content: string | null };

const stats = {
	processed: 0,
	updated: 0,
	unchanged: 0,
	empty: 0,
	failed: 0
};
const failedIds: string[] = [];

const totalRow = await db.execute('SELECT count(*) AS n FROM notes');
let total = Number(totalRow.rows[0]?.n ?? 0);
if (Number.isFinite(args.limit)) total = Math.min(total, args.limit);

console.log(
	JSON.stringify({
		event: 'start',
		model: EMBEDDING_MODEL,
		total,
		limit: Number.isFinite(args.limit) ? args.limit : null,
		dryRun: args.dryRun,
		batchSize: EMBEDDING_BATCH_SIZE,
		database: url.startsWith('file:') ? url : url.replace(/\/\/.*@/, '//***@')
	})
);

let cursor = '';
while (stats.processed < total) {
	const remaining = total - stats.processed;
	const pageSize = Math.min(args.pageSize, remaining);
	if (pageSize <= 0) break;

	const page = await db.execute({
		sql: 'SELECT id, title, content FROM notes WHERE id > ? ORDER BY id ASC LIMIT ?',
		args: [cursor, pageSize]
	});
	const rows = page.rows as unknown as NoteRow[];
	if (rows.length === 0) break;

	// 1) テキストとハッシュを作り、既存行と突き合わせる
	const candidates: { row: NoteRow; text: string; hash: string }[] = [];
	for (const row of rows) {
		const text = embeddingText(row.title, row.content);
		if (!text) {
			stats.empty++;
			continue;
		}
		candidates.push({ row, text, hash: await hashText(text) });
	}

	const stored = new Map<string, { model: string; contentHash: string }>();
	if (candidates.length > 0) {
		const placeholders = candidates.map(() => '?').join(',');
		const existing = await db.execute({
			sql: `SELECT note_id, model, content_hash FROM note_embeddings WHERE note_id IN (${placeholders})`,
			args: candidates.map((item) => item.row.id)
		});
		for (const record of existing.rows as unknown as {
			note_id: string;
			model: string;
			content_hash: string;
		}[]) {
			stored.set(record.note_id, { model: record.model, contentHash: record.content_hash });
		}
	}

	const pending = candidates.filter((item) => {
		const current = stored.get(item.row.id);
		if (current && current.model === EMBEDDING_MODEL && current.contentHash === item.hash) {
			stats.unchanged++;
			return false;
		}
		return true;
	});

	// 2) 埋め込んで書き込む
	if (pending.length > 0 && !args.dryRun) {
		try {
			const vectors = await embedTexts(
				apiKey!,
				pending.map((item) => item.text)
			);
			const now = Date.now();
			const statements = pending.flatMap((item, i) => [
				{
					sql: 'DELETE FROM note_embeddings WHERE note_id = ?',
					args: [item.row.id]
				},
				{
					sql: 'INSERT INTO note_embeddings (note_id, model, content_hash, embedding, updated_at) VALUES (?, ?, ?, vector8(vector32(?)), ?)',
					args: [
						item.row.id,
						EMBEDDING_MODEL,
						item.hash,
						`[${vectors[i].map((v) => Number(v.toFixed(6))).join(',')}]`,
						now
					]
				}
			]);
			await db.batch(statements, 'write');
			stats.updated += pending.length;
		} catch (error) {
			stats.failed += pending.length;
			failedIds.push(...pending.map((item) => item.row.id));
			console.error(
				JSON.stringify({
					event: 'batch_failed',
					count: pending.length,
					error: String(error instanceof Error ? error.message : error).slice(0, 300)
				})
			);
		}
	} else if (pending.length > 0) {
		stats.updated += pending.length;
	}

	stats.processed += rows.length;
	cursor = rows[rows.length - 1].id;

	console.log(
		JSON.stringify({
			event: 'progress',
			processed: stats.processed,
			total,
			updated: stats.updated,
			unchanged: stats.unchanged,
			empty: stats.empty,
			failed: stats.failed
		})
	);
}

console.log(
	JSON.stringify({
		event: 'done',
		...stats,
		dryRun: args.dryRun,
		failedIds: failedIds.slice(0, 50)
	})
);

exit(stats.failed > 0 ? 1 : 0);
