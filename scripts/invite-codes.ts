/**
 * 招待制ベータの招待コード発行・一覧スクリプト。
 *
 * 使い方:
 *   TURSO_DATABASE_URL=... TURSO_AUTH_TOKEN=... \
 *     bun run scripts/invite-codes.ts create --note "beta friend" --max-uses 1 --expires-days 14
 *   TURSO_DATABASE_URL=... TURSO_AUTH_TOKEN=... \
 *     bun run scripts/invite-codes.ts list
 *
 * - create: コードを1つ発行して表示する（`SZNM-XXXX-XXXX-XXXX`）
 *   --note <text>        任意メモ（誰向けのコードか等）
 *   --max-uses <n>       使用上限（既定 1）
 *   --expires-days <n>   有効日数（既定 14。0 なら無期限）
 * - list: 発行済みコードの一覧（使用数・有効期限・メモ・最終使用）を表示する
 */
import { createClient } from '@libsql/client';
import { randomBytes } from 'node:crypto';
import { ulid } from 'ulid';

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

const CODE_PREFIX = 'SZNM';
// I/O/0/1 を除いた32文字（見間違い防止）。32 なので byte % 32 に偏りがない。
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const GROUPS = 3;
const GROUP_LENGTH = 4;

function generateCode(): string {
	const chars: string[] = [];
	const bytes = randomBytes(GROUPS * GROUP_LENGTH);
	for (const byte of bytes) chars.push(CODE_ALPHABET[byte % CODE_ALPHABET.length]);
	const groups: string[] = [];
	for (let i = 0; i < GROUPS; i++) {
		groups.push(chars.slice(i * GROUP_LENGTH, (i + 1) * GROUP_LENGTH).join(''));
	}
	return `${CODE_PREFIX}-${groups.join('-')}`;
}

function usage(): string {
	return [
		'usage:',
		'  bun run scripts/invite-codes.ts create [--note TEXT] [--max-uses N] [--expires-days N]',
		'  bun run scripts/invite-codes.ts list'
	].join('\n');
}

function requirePositiveInt(value: string | undefined, flag: string, fallback: number): number {
	if (value === undefined) return fallback;
	const parsed = Number.parseInt(value, 10);
	if (!Number.isFinite(parsed) || parsed < 1 || String(parsed) !== value.trim()) {
		throw new Error(`${flag} requires a positive integer`);
	}
	return parsed;
}

function requireNonNegativeInt(value: string | undefined, flag: string, fallback: number): number {
	if (value === undefined) return fallback;
	const parsed = Number.parseInt(value, 10);
	if (!Number.isFinite(parsed) || parsed < 0 || String(parsed) !== value.trim()) {
		throw new Error(`${flag} requires a non-negative integer`);
	}
	return parsed;
}

function formatDate(ms: number | null): string {
	if (ms === null) return '-';
	return new Date(ms).toISOString().replace('T', ' ').slice(0, 19) + 'Z';
}

function connect() {
	const url = env.TURSO_DATABASE_URL;
	if (!url) {
		console.error('TURSO_DATABASE_URL is required');
		return exit(1);
	}
	const authToken = env.TURSO_AUTH_TOKEN;
	return authToken ? createClient({ url, authToken }) : createClient({ url });
}

type CreateArgs = { note: string | null; maxUses: number; expiresDays: number };

function parseCreateArgs(argv: string[]): CreateArgs {
	const args: CreateArgs = { note: null, maxUses: 1, expiresDays: 14 };
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === '--note') {
			args.note = argv[++i] ?? null;
		} else if (arg === '--max-uses') {
			args.maxUses = requirePositiveInt(argv[++i], '--max-uses', 1);
		} else if (arg === '--expires-days') {
			args.expiresDays = requireNonNegativeInt(argv[++i], '--expires-days', 14);
		} else if (arg === '--help' || arg === '-h') {
			console.log(usage());
			exit(0);
		} else {
			throw new Error(`unknown argument: ${arg}`);
		}
	}
	return args;
}

async function createCode(argv: string[]) {
	const args = parseCreateArgs(argv);
	const db = connect();
	const now = new Date();
	const expiresAt = args.expiresDays > 0 ? now.getTime() + args.expiresDays * 86_400_000 : null;

	// 万一の重複（ユニーク制約違反）に備えて数回リトライする
	let code = '';
	for (let attempt = 0; attempt < 5; attempt++) {
		code = generateCode();
		try {
			await db.execute({
				sql: `INSERT INTO invite_codes
					(id, code, note, max_uses, used_count, expires_at, created_at)
					VALUES (?, ?, ?, ?, 0, ?, ?)`,
				args: [ulid(), code, args.note, args.maxUses, expiresAt, now.getTime()]
			});
			break;
		} catch (error) {
			if (attempt === 4) throw error;
		}
	}

	console.log(`Invite code: ${code}`);
	console.log(`  note:       ${args.note ?? '-'}`);
	console.log(`  max uses:   ${args.maxUses}`);
	console.log(
		`  expires:    ${expiresAt === null ? 'never' : `${formatDate(expiresAt)} (${args.expiresDays} days)`}`
	);
}

type InviteRow = {
	code: string;
	note: string | null;
	max_uses: number;
	used_count: number;
	expires_at: number | null;
	created_at: number;
	last_used_at: number | null;
	last_used_by_user_id: string | null;
};

async function listCodes() {
	const db = connect();
	const result = await db.execute({
		sql: `SELECT code, note, max_uses, used_count, expires_at, created_at, last_used_at, last_used_by_user_id
			FROM invite_codes
			ORDER BY created_at DESC, code ASC`,
		args: []
	});
	const rows = result.rows as unknown as InviteRow[];
	if (rows.length === 0) {
		console.log('No invite codes.');
		return;
	}
	const now = Date.now();
	const lines = rows.map((row) => {
		const expired = row.expires_at !== null && row.expires_at <= now;
		const exhausted = row.used_count >= row.max_uses;
		const status = expired ? 'expired' : exhausted ? 'exhausted' : 'active';
		const lastUsed = row.last_used_at === null ? '-' : formatDate(row.last_used_at);
		const lastUser = row.last_used_by_user_id ?? '-';
		return [
			row.code.padEnd(24),
			`${row.used_count}/${row.max_uses}`.padEnd(7),
			formatDate(row.expires_at).padEnd(24),
			status.padEnd(10),
			`created=${formatDate(row.created_at)}`,
			`last=${lastUsed}`,
			`by=${lastUser}`,
			`note=${row.note ?? '-'}`
		].join('  ');
	});
	console.log('CODE'.padEnd(24) + '  ' + 'USED'.padEnd(7) + '  ' + 'EXPIRES'.padEnd(26) + 'STATUS');
	for (const line of lines) console.log(line);
}

async function main() {
	const [command, ...rest] = runtime.process.argv.slice(2);
	if (!command || command === '--help' || command === '-h') {
		console.log(usage());
		return;
	}
	if (command === 'create') {
		await createCode(rest);
	} else if (command === 'list') {
		if (rest.length > 0) throw new Error(`unknown argument: ${rest[0]}`);
		await listCodes();
	} else {
		console.error(`unknown command: ${command}\n${usage()}`);
		exit(1);
	}
}

main().catch((error) => {
	console.error(error instanceof Error ? error.message : error);
	exit(1);
});
