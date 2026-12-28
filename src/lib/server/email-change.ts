// メールアドレス変更のドメインロジック。
// 設定画面のアクションで確認リクエストを作成し、確認リンクのページで確定する。
// - トークンは 32 バイトのランダム値を URL に載せ、DB には SHA-256 ハッシュだけ保存する
// - 有効期限は 1 時間・1 回限り・ユーザー ID と旧メールアドレスに紐付ける
// - 確定時に旧メールアドレスへ変更通知を送る（失敗しても変更自体は成功扱い）
import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import { db } from '$lib/server/db/connection';
import { account, emailChangeRequests, user } from '$lib/server/db/schema';
import { sendEmailChangedNotificationEmail } from '$lib/server/email';

/** 確認リンクの有効期限（1時間） */
export const EMAIL_CHANGE_TTL_MS = 60 * 60 * 1000;

/** 実メールを受け取れない仮想アカウント用ドメイン（変更先としては許可しない） */
const RESERVED_EMAIL_DOMAIN = '@sazanami.local';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value: string): string {
	return value.trim().toLowerCase();
}

export function isValidEmailChangeAddress(email: string): boolean {
	if (!email || email.length > 254) return false;
	if (email.endsWith(RESERVED_EMAIL_DOMAIN)) return false;
	return EMAIL_PATTERN.test(email);
}

async function sha256Hex(input: string): Promise<string> {
	const data = new TextEncoder().encode(input);
	const digest = await crypto.subtle.digest('SHA-256', data);
	let out = '';
	for (const b of new Uint8Array(digest)) out += b.toString(16).padStart(2, '0');
	return out;
}

export function hashEmailChangeToken(token: string): Promise<string> {
	return sha256Hex(token);
}

function generateEmailChangeToken(): string {
	const bytes = new Uint8Array(32);
	crypto.getRandomValues(bytes);
	let bin = '';
	for (const b of bytes) bin += String.fromCharCode(b);
	return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** 指定メールアドレスが他アカウントで使われているか（excludeUserId は自分を除く） */
export async function isEmailTaken(email: string, excludeUserId?: string): Promise<boolean> {
	const normalized = normalizeEmail(email);
	const conditions = [sql`lower(${user.email}) = ${normalized}`];
	if (excludeUserId) conditions.push(ne(user.id, excludeUserId));
	const rows = await db
		.select({ id: user.id })
		.from(user)
		.where(and(...conditions))
		.limit(1);
	return rows.length > 0;
}

/** ユーザーの現在のメールアドレスを DB から取得する（セッションのキャッシュに依存しない） */
export async function getUserEmailById(userId: string): Promise<string | null> {
	const rows = await db
		.select({ email: user.email })
		.from(user)
		.where(eq(user.id, userId))
		.limit(1);
	return rows[0] ? normalizeEmail(rows[0].email) : null;
}

/** パスワード設定済み（credential アカウントにパスワードがある）ならそのハッシュを返す */
export async function getCredentialPasswordHash(userId: string): Promise<string | null> {
	const rows = await db
		.select({ password: account.password })
		.from(account)
		.where(and(eq(account.userId, userId), eq(account.providerId, 'credential')))
		.limit(1);
	return rows[0]?.password ?? null;
}

/**
 * 確認リクエストを作成する。同じユーザーの未完了リクエストは破棄（最新の1件だけ有効）。
 * 返る token は平文なので、メールの URL にだけ載せて保存しない。
 */
export async function createEmailChangeRequest(params: {
	userId: string;
	oldEmail: string;
	newEmail: string;
}): Promise<{ token: string; expiresAt: Date }> {
	const oldEmail = normalizeEmail(params.oldEmail);
	const newEmail = normalizeEmail(params.newEmail);
	const token = generateEmailChangeToken();
	const tokenHash = await hashEmailChangeToken(token);
	const expiresAt = new Date(Date.now() + EMAIL_CHANGE_TTL_MS);

	await db.delete(emailChangeRequests).where(eq(emailChangeRequests.userId, params.userId));
	await db.insert(emailChangeRequests).values({
		userId: params.userId,
		oldEmail,
		newEmail,
		tokenHash,
		expiresAt,
		createdAt: new Date()
	});

	return { token, expiresAt };
}

/** メール送信に失敗した時に未完了リクエストを片付ける */
export async function clearEmailChangeRequests(userId: string): Promise<void> {
	await db.delete(emailChangeRequests).where(eq(emailChangeRequests.userId, userId));
}

/** 有効（未使用かつ期限内）な確認リクエストをトークンから引く */
export async function findActiveEmailChangeRequest(token: string) {
	if (!token) return null;
	const tokenHash = await hashEmailChangeToken(token);
	const rows = await db
		.select()
		.from(emailChangeRequests)
		.where(eq(emailChangeRequests.tokenHash, tokenHash))
		.limit(1);
	const request = rows[0];
	if (!request || request.usedAt) return null;
	if (request.expiresAt.getTime() <= Date.now()) return null;
	return request;
}

export type ConfirmEmailChangeResult =
	| { status: 'ok'; userId: string; oldEmail: string; newEmail: string }
	| { status: 'invalid' }
	| { status: 'wrong_user' }
	| { status: 'email_taken' };

/**
 * 確認リンクのトークンでメールアドレス変更を確定する。
 * sessionUserId が渡された場合は、リクエスト主と別アカウントのログイン中なら拒否する。
 */
export async function confirmEmailChange(params: {
	token: string;
	sessionUserId?: string | null;
}): Promise<ConfirmEmailChangeResult> {
	const request = await findActiveEmailChangeRequest(params.token);
	if (!request) return { status: 'invalid' };

	if (params.sessionUserId && params.sessionUserId !== request.userId) {
		return { status: 'wrong_user' };
	}

	const targetRows = await db.select().from(user).where(eq(user.id, request.userId)).limit(1);
	const target = targetRows[0];
	if (!target) return { status: 'invalid' };
	// リクエスト後にメールアドレスが変わっていたら古いリクエストは無効
	if (normalizeEmail(target.email) !== request.oldEmail) return { status: 'invalid' };

	// 確定直前にも重複を確認（リクエスト後に他アカウントが使い始めた可能性）
	if (await isEmailTaken(request.newEmail, request.userId)) return { status: 'email_taken' };

	// 1回限り: 先にリクエストを消費する（同時クリック・リプレイ防止）
	const now = new Date();
	const claimed = await db
		.update(emailChangeRequests)
		.set({ usedAt: now })
		.where(and(eq(emailChangeRequests.id, request.id), isNull(emailChangeRequests.usedAt)))
		.returning({ id: emailChangeRequests.id });
	if (claimed.length === 0) return { status: 'invalid' };

	try {
		await db
			.update(user)
			.set({ email: request.newEmail, emailVerified: true, updatedAt: now })
			.where(eq(user.id, request.userId));
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		if (message.includes('UNIQUE') || message.includes('SQLITE_CONSTRAINT')) {
			return { status: 'email_taken' };
		}
		throw error;
	}

	// 旧メールアドレスへの通知はベストエフォート（失敗しても変更は成功扱い）
	// 仮想アドレス（@sazanami.local）は実メールを受け取れないので送らない
	// （ユーザーID登録と、廃止済みゲスト登録の既存アカウント互換のため残す）
	if (!request.oldEmail.endsWith('@sazanami.local')) {
		try {
			await sendEmailChangedNotificationEmail({
				name: target.name || '',
				oldEmail: request.oldEmail,
				newEmail: request.newEmail
			});
		} catch (error) {
			console.error('Failed to send email changed notification:', error);
		}
	}

	return {
		status: 'ok',
		userId: request.userId,
		oldEmail: request.oldEmail,
		newEmail: request.newEmail
	};
}
