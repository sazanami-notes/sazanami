/**
 * マイグレーション適用（CI・本番・beta・dev 共通）。
 *
 * drizzle-kit migrate は本番DBで使えない（`__drizzle_migrations` の履歴が古いマイグレーション
 * を欠いていて途中で失敗する。しかもエラー本文を出さない）。そこで **適用済みのファイル名を
 * DB内のテーブル `__applied_migrations` に記録**し、未適用のファイルだけを順に当てる。
 *
 * 使い方:
 *   TURSO_DATABASE_URL=... TURSO_AUTH_TOKEN=... bun run scripts/apply-migrations.ts
 *
 * - 状態は DB 側にあるので、CI（main の db-migrate ジョブ）からそのまま実行できる
 * - 旧方式の JSON state（MIGRATION_STATE）と MIGRATION_SEED も引き続き読む（DBの記録へ取り込む）
 * - 各ファイルは `--> statement-breakpoint` で分割して順に実行し、成功したファイルだけ記録（冪等）
 * - 何も未適用が無ければ `{"applied":[],"pending":0}` を出して終了
 */
import { createClient } from '@libsql/client';
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const env =
	(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const url = env.TURSO_DATABASE_URL;
const authToken = env.TURSO_AUTH_TOKEN;
const statePath = env.MIGRATION_STATE;

if (!url) {
	console.error('TURSO_DATABASE_URL is required');
	process.exit(1);
}

const MIGRATIONS_TABLE = '__applied_migrations';

const db = createClient({ url, authToken });

async function readAppliedFromDb(): Promise<Set<string>> {
	await db.execute(
		`CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE} (name text PRIMARY KEY NOT NULL, applied_at integer NOT NULL)`
	);
	const result = await db.execute(`SELECT name FROM ${MIGRATIONS_TABLE}`);
	return new Set(result.rows.map((row) => String(row.name)));
}

async function recordApplied(name: string, appliedAt: number): Promise<void> {
	await db.execute({
		sql: `INSERT OR IGNORE INTO ${MIGRATIONS_TABLE} (name, applied_at) VALUES (?, ?)`,
		args: [name, appliedAt]
	});
}

const dir = 'drizzle';
const files = readdirSync(dir)
	.filter((f) => f.endsWith('.sql'))
	.sort();

const appliedFromDb = await readAppliedFromDb();

// 旧方式（JSON state / MIGRATION_SEED）で「適用済み」とされているものもDBの記録へ取り込む
const legacyApplied: string[] = [];
if (statePath && existsSync(statePath)) {
	try {
		const state = JSON.parse(readFileSync(statePath, 'utf8')) as { applied?: string[] };
		legacyApplied.push(...(state.applied ?? []));
	} catch {
		console.error(`invalid migration state: ${statePath}`);
		process.exit(1);
	}
}
legacyApplied.push(
	...(env.MIGRATION_SEED ?? '')
		.split(',')
		.map((s) => s.trim())
		.filter(Boolean)
);
for (const name of legacyApplied) {
	if (!appliedFromDb.has(name)) {
		await recordApplied(name, Date.now());
		appliedFromDb.add(name);
	}
}

const pending = files.filter((f) => !appliedFromDb.has(f));
if (pending.length === 0) {
	console.log(JSON.stringify({ applied: [], pending: 0 }));
	process.exit(0);
}

const applied: string[] = [];

for (const file of pending) {
	const sqlText = readFileSync(join(dir, file), 'utf8');
	const statements = sqlText
		.split('--> statement-breakpoint')
		.map((s) => s.trim())
		.filter(Boolean);

	try {
		for (const statement of statements) {
			await db.execute(statement);
		}
	} catch (error) {
		console.error(JSON.stringify({ failed: file, error: String(error).slice(0, 300) }));
		process.exit(1);
	}

	await recordApplied(file, Date.now());
	applied.push(file);
}

// 旧方式の state ファイルを渡されている場合は互換のため同期しておく
if (statePath) {
	try {
		const previous = existsSync(statePath)
			? (JSON.parse(readFileSync(statePath, 'utf8')) as { applied?: string[] })
			: {};
		const merged = [...new Set([...(previous.applied ?? []), ...applied])];
		mkdirSync(dirname(statePath), { recursive: true });
		writeFileSync(statePath, JSON.stringify({ ...previous, applied: merged }, null, 2));
	} catch {
		// stateファイルは互換用なので書けなくても致命的ではない
	}
}

console.log(JSON.stringify({ applied, pending: pending.length - applied.length }));
