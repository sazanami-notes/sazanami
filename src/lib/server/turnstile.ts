// Cloudflare Turnstile による人間確認（任意機能・環境変数でオプトイン）と、
// 確認成功時に発行する HMAC 署名付き短期Cookieの検証。
//
// - TURNSTILE_SITE_KEY と TURNSTILE_SECRET_KEY が両方ある時だけ有効。
//   未設定なら isTurnstileConfigured() が false を返し、検証は素通り（no-op）になる。
// - Cookie `sznm_human` は BETTER_AUTH_SECRET を鍵にした HMAC-SHA256 で署名し、
//   10分で失効する。Cloudflare Workers / Node の双方で動くよう Web Crypto のみを使う。

export const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const HUMAN_COOKIE_NAME = 'sznm_human';
export const HUMAN_COOKIE_MAX_AGE_SECONDS = 10 * 60;
export const TURNSTILE_TIMEOUT_MS = 5_000;

const COOKIE_VERSION = 'v1';
const MAX_TOKEN_LENGTH = 4096;

export type TurnstileEnvLike = {
	TURNSTILE_SITE_KEY?: string;
	TURNSTILE_SECRET_KEY?: string;
};

/** SITE_KEY と SECRET_KEY が両方あれば Turnstile を有効とみなす */
export function isTurnstileConfigured(envLike: TurnstileEnvLike | null | undefined): boolean {
	const siteKey = envLike?.TURNSTILE_SITE_KEY?.trim();
	const secretKey = envLike?.TURNSTILE_SECRET_KEY?.trim();
	return Boolean(siteKey && secretKey);
}

/**
 * 人間確認Cookieの署名鍵を BETTER_AUTH_SECRET から導出する。
 * 用途を分離するため固定の接頭辞を付ける（セッション等の署名と鍵を共有しない）。
 */
export function humanCookieSecretFrom(authSecret: string | null | undefined): string | null {
	const trimmed = authSecret?.trim();
	return trimmed ? `sazanami-human-verification:${trimmed}` : null;
}

/** ウィジェット表示用のサイトキー。Turnstile 未設定なら null */
export function getTurnstileSiteKey(envLike: TurnstileEnvLike | null | undefined): string | null {
	if (!isTurnstileConfigured(envLike)) return null;
	return envLike?.TURNSTILE_SITE_KEY?.trim() ?? null;
}

export type VerifyTurnstileOptions = {
	fetchImpl?: typeof fetch;
	timeoutMs?: number;
};

/**
 * Turnstile の siteverify を呼ぶ。成功なら true。
 * ネットワーク失敗・タイムアウト（既定5秒）・非2xx・不正JSONはすべて false（fail-closed）。
 */
export async function verifyTurnstileToken(
	token: string | null | undefined,
	secretKey: string | null | undefined,
	remoteIp?: string | null,
	options: VerifyTurnstileOptions = {}
): Promise<boolean> {
	const trimmedToken = token?.trim();
	const trimmedSecret = secretKey?.trim();
	if (!trimmedToken || !trimmedSecret || trimmedToken.length > MAX_TOKEN_LENGTH) return false;

	const fetchImpl = options.fetchImpl ?? fetch;
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? TURNSTILE_TIMEOUT_MS);

	try {
		const body = new URLSearchParams({ secret: trimmedSecret, response: trimmedToken });
		if (remoteIp?.trim()) body.set('remoteip', remoteIp.trim());

		const res = await fetchImpl(TURNSTILE_VERIFY_URL, {
			method: 'POST',
			headers: { 'content-type': 'application/x-www-form-urlencoded' },
			body,
			signal: controller.signal
		});
		if (!res.ok) return false;
		const data = (await res.json()) as { success?: unknown } | null;
		return data?.success === true;
	} catch {
		return false;
	} finally {
		clearTimeout(timer);
	}
}

function toBase64Url(bytes: Uint8Array): string {
	let binary = '';
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hmacSha256Base64Url(secret: string, message: string): Promise<string> {
	const encoder = new TextEncoder();
	const key = await crypto.subtle.importKey(
		'raw',
		encoder.encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign']
	);
	const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
	return toBase64Url(new Uint8Array(signature));
}

function timingSafeEqual(a: string, b: string): boolean {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return diff === 0;
}

/**
 * 人間確認済み Cookie の値（`v1.<expiresAtEpochSeconds>.<hmacBase64Url>`）を作る。
 * 署名対象は `v1.<exp>` の部分。
 */
export async function createHumanCookieValue(
	secret: string,
	nowMs: number = Date.now(),
	ttlSeconds: number = HUMAN_COOKIE_MAX_AGE_SECONDS
): Promise<string> {
	if (!secret) throw new Error('Human verification cookie secret is required');
	const expiresAt = Math.floor(nowMs / 1000) + Math.max(1, Math.floor(ttlSeconds));
	const payload = `${COOKIE_VERSION}.${expiresAt}`;
	const signature = await hmacSha256Base64Url(secret, payload);
	return `${payload}.${signature}`;
}

/**
 * Cookie 値の署名と有効期限を検証する。期限切れ・改ざん・形式不正・鍵未設定はすべて false。
 */
export async function verifyHumanCookie(
	value: string | null | undefined,
	secret: string | null | undefined,
	nowMs: number = Date.now()
): Promise<boolean> {
	if (!value || !secret) return false;
	const parts = value.split('.');
	if (parts.length !== 3) return false;
	const [version, expiresRaw, providedSignature] = parts;
	if (version !== COOKIE_VERSION) return false;
	if (!/^\d+$/.test(expiresRaw)) return false;
	const expiresAt = Number(expiresRaw);
	if (!Number.isFinite(expiresAt) || expiresAt * 1000 <= nowMs) return false;
	try {
		const expected = await hmacSha256Base64Url(secret, `${version}.${expiresRaw}`);
		return timingSafeEqual(providedSignature, expected);
	} catch {
		return false;
	}
}

/** Cookie ヘッダーから指定名の値を取り出す（無ければ null） */
export function readCookie(headers: Headers | null | undefined, name: string): string | null {
	const raw = headers?.get('cookie');
	if (!raw) return null;
	for (const part of raw.split(';')) {
		const eq = part.indexOf('=');
		if (eq === -1) continue;
		if (part.slice(0, eq).trim() !== name) continue;
		const value = part.slice(eq + 1).trim();
		try {
			return decodeURIComponent(value);
		} catch {
			return value;
		}
	}
	return null;
}

/**
 * リクエストの人間確認ゲート。
 * Turnstile 未設定なら常に true（no-op）。設定時は有効な `sznm_human` Cookie が必須。
 */
export async function verifyTurnstileGate(options: {
	env: TurnstileEnvLike | null | undefined;
	headers: Headers | null | undefined;
	secret: string | null | undefined;
	nowMs?: number;
}): Promise<boolean> {
	if (!isTurnstileConfigured(options.env)) return true;
	const value = readCookie(options.headers, HUMAN_COOKIE_NAME);
	return verifyHumanCookie(value, options.secret, options.nowMs ?? Date.now());
}

/** Cloudflare Workers の cf-connecting-ip を優先し、無ければ x-forwarded-for の先頭を使う */
export function clientIpFromHeaders(headers: Headers): string | null {
	const cf = headers.get('cf-connecting-ip')?.trim();
	if (cf) return cf;
	const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
	return forwarded || null;
}
