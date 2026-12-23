// src/lib/server/invite.ts
// 招待制ベータ用の招待コード検証・消費・署名Cookieヘルパー。
// - 招待コードは DB（invite_codes）に平文で保持する。
// - 登録前の確認（/api/invite/redeem）で HMAC 署名付きの短期 Cookie を発行し、
//   実際の消費（used_count +1）は better-auth の user.create.before フックで行う。
import { and, eq, gt, isNull, or, sql } from 'drizzle-orm';
import { env } from '$env/dynamic/private';
import { db } from './db/connection';
import { inviteCodes } from './db/schema';

export const INVITE_COOKIE = 'sznm_invite';
/** 招待確認 Cookie の有効期間（秒）。10分。 */
export const INVITE_COOKIE_MAX_AGE = 60 * 10;

type PlatformEnv = Record<string, string | undefined> | undefined;

/** INVITE_REQUIRED === 'true' の時だけ招待コード必須にする。 */
export function isInviteRequired(platformEnv?: PlatformEnv): boolean {
	const value =
		platformEnv?.INVITE_REQUIRED ?? (env as Record<string, string | undefined>).INVITE_REQUIRED;
	return value === 'true';
}

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
	let binary = '';
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> | null {
	if (!/^[A-Za-z0-9_-]*$/.test(value)) return null;
	const padded = value
		.replace(/-/g, '+')
		.replace(/_/g, '/')
		.padEnd(Math.ceil(value.length / 4) * 4, '=');
	try {
		const binary = atob(padded);
		const out = new Uint8Array(binary.length);
		for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
		return out;
	} catch {
		return null;
	}
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
	return crypto.subtle.importKey(
		'raw',
		encoder.encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign', 'verify']
	);
}

/**
 * 招待コードを含む HMAC 署名トークンを作る。
 * 形式: `<base64url(code)>.<exp(秒)>.<base64url(hmac-sha256)>`
 */
export async function createInviteToken(
	code: string,
	secret: string,
	ttlSeconds = INVITE_COOKIE_MAX_AGE,
	nowMs = Date.now()
): Promise<string> {
	const exp = Math.floor(nowMs / 1000) + ttlSeconds;
	const payload = `${toBase64Url(encoder.encode(code))}.${exp}`;
	const key = await importHmacKey(secret);
	const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
	return `${payload}.${toBase64Url(new Uint8Array(signature))}`;
}

/** トークンの署名・有効期限を検証し、コードを取り出す。無効なら null。 */
export async function verifyInviteToken(
	token: string,
	secret: string,
	nowMs = Date.now()
): Promise<{ code: string } | null> {
	const parts = token.split('.');
	if (parts.length !== 3) return null;
	const [encodedCode, expRaw, signatureRaw] = parts;
	if (!/^\d+$/.test(expRaw)) return null;
	const exp = Number.parseInt(expRaw, 10);
	if (!Number.isFinite(exp) || exp * 1000 <= nowMs) return null;
	const signature = fromBase64Url(signatureRaw);
	if (!signature) return null;
	const key = await importHmacKey(secret);
	const valid = await crypto.subtle.verify(
		'HMAC',
		key,
		signature,
		encoder.encode(`${encodedCode}.${expRaw}`)
	);
	if (!valid) return null;
	const bytes = fromBase64Url(encodedCode);
	if (!bytes) return null;
	try {
		return { code: new TextDecoder().decode(bytes) };
	} catch {
		return null;
	}
}

function readCookieFromHeader(cookieHeader: string, name: string): string | null {
	for (const part of cookieHeader.split(';')) {
		const eq = part.indexOf('=');
		if (eq === -1) continue;
		if (part.slice(0, eq).trim() !== name) continue;
		const value = part.slice(eq + 1).trim();
		return value || null;
	}
	return null;
}

/**
 * better-auth の databaseHooks に渡される endpoint context（getCookie / headers を持つ）から
 * 招待 Cookie を読む。context が無い・読めない場合は null。
 */
export function readInviteCookie(context: unknown): string | null {
	if (!context || typeof context !== 'object') return null;
	const ctx = context as {
		getCookie?: (name: string) => string | null;
		headers?: Headers | Record<string, string> | null;
		request?: { headers?: Headers } | null;
	};
	try {
		if (typeof ctx.getCookie === 'function') {
			const value = ctx.getCookie(INVITE_COOKIE);
			if (value) return value;
		}
	} catch {
		// getCookie が使えない context では headers から読む
	}
	let headers: Headers | null = null;
	if (ctx.headers instanceof Headers) {
		headers = ctx.headers;
	} else if (ctx.headers && typeof ctx.headers === 'object') {
		headers = new Headers(ctx.headers);
	} else if (ctx.request?.headers instanceof Headers) {
		headers = ctx.request.headers;
	}
	const raw = headers?.get('cookie');
	return raw ? readCookieFromHeader(raw, INVITE_COOKIE) : null;
}

export type InviteCodeRow = typeof inviteCodes.$inferSelect;

/** 有効な招待コード（存在・未失効・使用回数内）を返す。無効なら null。 */
export async function findValidInviteCode(
	code: string,
	now: Date = new Date()
): Promise<InviteCodeRow | null> {
	const rows = await db.select().from(inviteCodes).where(eq(inviteCodes.code, code)).limit(1);
	const row = rows[0];
	if (!row) return null;
	if (row.expiresAt && row.expiresAt.getTime() <= now.getTime()) return null;
	if (row.usedCount >= row.maxUses) return null;
	return row;
}

/**
 * 招待コードを1回消費する（used_count +1 / last_used_at 更新）。
 * 条件付き UPDATE で上限超過・失効を原子的に弾く。消費できたら true。
 */
export async function consumeInviteCode(code: string, now: Date = new Date()): Promise<boolean> {
	const result = await db
		.update(inviteCodes)
		.set({
			usedCount: sql`${inviteCodes.usedCount} + 1`,
			lastUsedAt: now
		})
		.where(
			and(
				eq(inviteCodes.code, code),
				sql`${inviteCodes.usedCount} < ${inviteCodes.maxUses}`,
				or(isNull(inviteCodes.expiresAt), gt(inviteCodes.expiresAt, now))
			)
		);
	return result.rowsAffected > 0;
}

/** 使用したユーザーIDを記録する（ユーザー作成後、IDが確定してから呼ぶ）。 */
export async function recordInviteUsedBy(code: string, userId: string): Promise<void> {
	await db.update(inviteCodes).set({ lastUsedByUserId: userId }).where(eq(inviteCodes.code, code));
}
