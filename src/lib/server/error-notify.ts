/**
 * 想定外エラー（500）の Discord Webhook 通知。
 *
 * - 送信先は環境変数 `ERROR_WEBHOOK_URL`（platform.env 優先 → $env/dynamic/private）。
 *   未設定なら完全な no-op（fetch も例外も投げない）。
 * - 通知は `platform.context.waitUntil`（無ければ fire-and-forget）に載せる。
 *   失敗は console.error のみで、本処理には絶対に影響させない。
 * - 秘匿情報（Cookie / Authorization / トークン / メール / クエリ文字列）は
 *   送信前にマスク・除去する（path は origin + pathname のみ）。
 * - 同一エラー（name + message + path のハッシュ）は 10 分に 1 回だけ送る。
 *   重複抑止はモジュールスコープの Map で行うため isolate ごと（複数 isolate では
 *   それぞれで最大1回送られる）。通知の嵐を抑える目的にはこれで十分。
 * - SSRF 対策: https のみ・ホストは Discord の Webhook ホストに限定。
 */

import { env as privateEnv } from '$env/dynamic/private';

/** Discord の content 上限（文字数）。 */
export const ERROR_CONTENT_MAX_LENGTH = 2000;

/** スタックトレースに載せる先頭行数。 */
export const ERROR_STACK_MAX_LINES = 8;

/** スタックトレース部分の最大文字数。 */
export const ERROR_STACK_MAX_LENGTH = 900;

/** エラー種別・メッセージの最大文字数。 */
const ERROR_NAME_MAX_LENGTH = 100;
const ERROR_MESSAGE_MAX_LENGTH = 400;

/** path の最大文字数。 */
const PATH_MAX_LENGTH = 300;

/** 同一エラーを再通知しない期間（ミリ秒）。 */
export const ERROR_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

/** Map の肥大化を防ぐための上限（超えたら期限切れのキーを掃除する）。 */
const ERROR_RATE_LIMIT_MAX_ENTRIES = 200;

/** 送信タイムアウト（短め）。レスポンスを待たせない。 */
const ERROR_FETCH_TIMEOUT_MS = 3000;

const MASK = '***';

/** 送信を許可する Discord の Webhook ホスト（https のみ）。 */
export const ALLOWED_ERROR_WEBHOOK_HOSTS = new Set([
	'discord.com',
	'discordapp.com',
	'ptb.discord.com',
	'canary.discord.com'
]);

export interface ErrorDetails {
	name: string;
	message: string;
	stack: string | null;
}

export interface ErrorPayloadInput {
	name: string;
	message: string;
	stack?: string | null;
	path?: string | null;
	method?: string | null;
	/** 表示用の環境ラベル（例: sazanami-dev.kaedesato.work） */
	env?: string | null;
}

export interface ErrorWebhookPayload {
	content: string;
}

export interface ServerErrorContext {
	path?: string | null;
	method?: string | null;
	env?: string | null;
}

function truncate(value: string, max: number): string {
	if (max <= 0) return '';
	return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function fnv1a(value: string): string {
	let hash = 0x811c9dc5;
	for (let i = 0; i < value.length; i++) {
		hash ^= value.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * 文字列から秘匿情報を落とす（メッセージ・スタック共通の最終防衛線）。
 * - Cookie / Set-Cookie / Authorization ヘッダー行は値ごとマスク
 * - Bearer トークン・`sk_` シークレット・`sznm_` API トークンをマスク
 * - メールアドレスをマスク
 * - URL のクエリ文字列（`?` 以降）を落とす
 * - `token=` 等のクエリ風パラメータもマスク
 * - `@everyone` / `@here` のメンション誤爆を防止（ゼロ幅スペースを挟む）
 */
export function maskSecrets(input: string): string {
	if (!input) return '';
	let text = String(input);

	text = text.replace(
		/\b(set-cookie|cookie|authorization)\b\s*[:=]\s*[^\n]*/gi,
		(_match, name: string) => `${name}: ${MASK}`
	);
	text = text.replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, `Bearer ${MASK}`);
	text = text.replace(/\bsk_[A-Za-z0-9_-]+/g, `sk_${MASK}`);
	text = text.replace(/\bsznm_[A-Za-z0-9_-]+/g, `sznm_${MASK}`);
	text = text.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, `${MASK}@${MASK}`);
	text = text.replace(/(https?:\/\/[^\s?#"'<>]+)\?[^\s"'<>]*/gi, '$1');
	text = text.replace(
		/([?&](?:token|access_token|refresh_token|code|key|api_key|secret|password|auth)=)[^&\s"'<>]+/gi,
		`$1${MASK}`
	);
	text = text.replace(
		/\b((?:access|refresh)_token|token|api_key|secret|password)=[^&\s"'<>]+/gi,
		(_match, key: string) => `${key}=${MASK}`
	);
	text = text.replace(/@(everyone|here)\b/gi, '@\u200b$1');
	return text;
}

/**
 * path を「origin + pathname」だけにする（クエリ文字列・ハッシュ・認証情報を落とす）。
 * 相対パスは `?` / `#` 以降を落とす。URL として解釈できなければそのままマスクのみ。
 */
export function sanitizePath(raw: string | null | undefined): string | null {
	if (!raw) return null;
	const trimmed = String(raw).trim();
	if (!trimmed) return null;

	let pathOnly: string;
	if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
		try {
			const url = new URL(trimmed);
			pathOnly = `${url.origin}${url.pathname}`;
		} catch {
			pathOnly = trimmed.split(/[?#]/, 1)[0];
		}
	} else {
		pathOnly = trimmed.split(/[?#]/, 1)[0];
	}

	const masked = maskSecrets(pathOnly);
	return masked.length > PATH_MAX_LENGTH ? masked.slice(0, PATH_MAX_LENGTH) : masked;
}

/** レート制限のキー（name + message + path のハッシュ）。 */
export function computeErrorFingerprint(input: {
	name?: string | null;
	message?: string | null;
	path?: string | null;
}): string {
	const name = (input.name ?? '').trim();
	const message = maskSecrets((input.message ?? '').trim());
	const path = sanitizePath(input.path) ?? '';
	return fnv1a(`${name}\u0000${message}\u0000${path}`);
}

/** isolate ごとの最終通知時刻。 */
const errorNotificationTimestamps = new Map<string, number>();

/**
 * このエラーを今送ってよいか（送ってよければ最終通知時刻を更新して true）。
 * 同期処理なので、同一 isolate 内の同時リクエストでも1回に抑えられる。
 */
export function shouldNotifyError(fingerprint: string, now: number = Date.now()): boolean {
	const last = errorNotificationTimestamps.get(fingerprint);
	if (last !== undefined && now - last < ERROR_RATE_LIMIT_WINDOW_MS) return false;
	errorNotificationTimestamps.set(fingerprint, now);
	if (errorNotificationTimestamps.size > ERROR_RATE_LIMIT_MAX_ENTRIES) {
		for (const [key, timestamp] of errorNotificationTimestamps) {
			if (now - timestamp >= ERROR_RATE_LIMIT_WINDOW_MS) {
				errorNotificationTimestamps.delete(key);
			}
		}
	}
	return true;
}

/** テスト用: レート制限の状態をリセットする。 */
export function resetErrorNotificationRateLimit(): void {
	errorNotificationTimestamps.clear();
}

/** 任意の例外から name / message / stack を取り出す（例外を投げない）。 */
export function extractErrorDetails(error: unknown): ErrorDetails {
	if (error instanceof Error) {
		return {
			name: error.name || 'Error',
			message: error.message || '',
			stack: typeof error.stack === 'string' ? error.stack : null
		};
	}
	if (typeof error === 'string') {
		return { name: 'Error', message: error, stack: null };
	}
	if (error && typeof error === 'object') {
		const record = error as { name?: unknown; message?: unknown; stack?: unknown };
		const name = typeof record.name === 'string' && record.name ? record.name : 'UnknownError';
		const message = typeof record.message === 'string' ? record.message : safeStringify(error);
		const stack = typeof record.stack === 'string' ? record.stack : null;
		return { name, message, stack };
	}
	return { name: 'UnknownError', message: String(error), stack: null };
}

function safeStringify(value: unknown): string {
	try {
		return JSON.stringify(value) ?? String(value);
	} catch {
		return String(value);
	}
}

function formatStack(stack: string | null | undefined): string | null {
	if (!stack) return null;
	const lines = maskSecrets(stack)
		.split(/\r?\n/)
		.map((line) => line.trimEnd())
		.filter((line) => line.trim().length > 0);
	if (lines.length === 0) return null;

	const head = lines.slice(0, ERROR_STACK_MAX_LINES);
	let text = head.join('\n');
	if (lines.length > head.length) {
		text += `\n…（以下 ${lines.length - head.length} 行省略）`;
	}
	if (text.length > ERROR_STACK_MAX_LENGTH) {
		text = `${text.slice(0, ERROR_STACK_MAX_LENGTH)}…`;
	}
	return text;
}

function truncateContent(content: string, max: number): string {
	if (content.length <= max) return content;
	const suffix = '…（切り詰め）';
	return content.slice(0, Math.max(0, max - suffix.length)) + suffix;
}

/**
 * Discord Webhook の JSON ペイロードを組み立てる（純粋関数・テスト対象）。
 * content は 2000 字以内に収め、スタックトレースは先頭数行＋切り詰め。
 */
export function buildErrorPayload(input: ErrorPayloadInput): ErrorWebhookPayload {
	const name = truncate(
		maskSecrets(input.name || 'Error')
			.replace(/\s+/g, ' ')
			.trim() || 'Error',
		ERROR_NAME_MAX_LENGTH
	);
	const message = truncate(
		maskSecrets(input.message || '')
			.replace(/\s+/g, ' ')
			.trim() || '(no message)',
		ERROR_MESSAGE_MAX_LENGTH
	);
	const path = sanitizePath(input.path);
	const method = (input.method ?? '')
		.trim()
		.toUpperCase()
		.replace(/[^A-Z]/g, '')
		.slice(0, 10);
	const env = truncate(
		maskSecrets(input.env ?? '')
			.replace(/\s+/g, ' ')
			.trim(),
		80
	);

	const lines = ['🚨 Sazanami サーバーエラー'];
	if (env) lines.push(`env: ${env}`);
	if (method || path) lines.push(`request: ${method || 'GET'} ${path ?? '(unknown)'}`);
	lines.push(`error: ${name}: ${message}`);

	let content = lines.join('\n');
	const stack = formatStack(input.stack);
	if (stack) content += `\n\`\`\`\n${stack}\n\`\`\``;

	return { content: truncateContent(content, ERROR_CONTENT_MAX_LENGTH) };
}

/**
 * Webhook URL として送信してよいか（SSRF 対策）。
 * https かつホストが Discord の Webhook ホストのみ許可する。
 */
export function isAllowedErrorWebhookUrl(raw: string | null | undefined): boolean {
	if (!raw) return false;
	let url: URL;
	try {
		url = new URL(raw.trim());
	} catch {
		return false;
	}
	if (url.protocol !== 'https:') return false;
	if (url.username || url.password) return false;
	return ALLOWED_ERROR_WEBHOOK_HOSTS.has(url.hostname);
}

/**
 * エラー通知の送信先を解決する。未設定なら null（完全な no-op）。
 * 設定されているが許可外の URL なら console.error を出して null。
 */
export function resolveErrorWebhookUrl(envVars?: Record<string, unknown> | null): string | null {
	const fromPlatform =
		envVars && typeof envVars.ERROR_WEBHOOK_URL === 'string' ? envVars.ERROR_WEBHOOK_URL : '';
	const fromPrivate =
		typeof privateEnv?.ERROR_WEBHOOK_URL === 'string' ? privateEnv.ERROR_WEBHOOK_URL : '';
	const raw = (fromPlatform || fromPrivate).trim();
	if (!raw) return null;
	if (!isAllowedErrorWebhookUrl(raw)) {
		console.error(
			'Refusing to send error notification: ERROR_WEBHOOK_URL is not an allowed Discord webhook URL'
		);
		return null;
	}
	return raw;
}

async function sendErrorWebhook(webhookUrl: string, payload: ErrorWebhookPayload): Promise<void> {
	if (!isAllowedErrorWebhookUrl(webhookUrl)) {
		console.error(
			'Refusing to send error notification: webhook URL is not an allowed Discord host'
		);
		return;
	}
	try {
		const response = await fetch(webhookUrl, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(payload),
			signal: AbortSignal.timeout(ERROR_FETCH_TIMEOUT_MS)
		});
		if (!response.ok) {
			console.error('Error notification webhook responded with status:', response.status);
		}
	} catch (error) {
		console.error('Failed to send error notification:', error);
	}
}

/** waitUntil が使えればそこに載せる（無ければ投げっぱなし）。 */
function runInBackground(platform: App.Platform | undefined, task: Promise<unknown>): void {
	const ctx = platform as
		| {
				context?: { waitUntil?: (p: Promise<unknown>) => void };
				ctx?: { waitUntil?: (p: Promise<unknown>) => void };
		  }
		| undefined;
	if (ctx?.context?.waitUntil) {
		ctx.context.waitUntil(task);
	} else if (ctx?.ctx?.waitUntil) {
		ctx.ctx.waitUntil(task);
	} else {
		void task;
	}
}

/**
 * 想定外エラーを通知する。どのような入力でも例外を投げない。
 * ・ERROR_WEBHOOK_URL 未設定なら何もしない
 * ・同一エラー（name + message + path）は 10 分に 1 回だけ
 * ・送信は waitUntil（無ければ投げっぱなし）で非同期に行う
 */
export function notifyServerError(
	platform: App.Platform | undefined,
	error: unknown,
	context: ServerErrorContext = {}
): void {
	try {
		const webhookUrl = resolveErrorWebhookUrl(platform?.env as Record<string, unknown> | undefined);
		if (!webhookUrl) return;

		const details = extractErrorDetails(error);
		const path = sanitizePath(context.path);
		const fingerprint = computeErrorFingerprint({
			name: details.name,
			message: details.message,
			path
		});
		if (!shouldNotifyError(fingerprint)) return;

		const payload = buildErrorPayload({
			name: details.name,
			message: details.message,
			stack: details.stack,
			path,
			method: context.method,
			env: context.env
		});
		const task = sendErrorWebhook(webhookUrl, payload);
		runInBackground(platform, task);
	} catch (notifyError) {
		console.error('Failed to notify server error:', notifyError);
	}
}
