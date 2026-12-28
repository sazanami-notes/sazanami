import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ulid } from 'ulid';
import { db } from '$lib/server/db';
import {
	user as userSchema,
	session as sessionSchema,
	account as accountSchema,
	verification as verificationSchema
} from '$lib/server/db/schema';

// メール送信はテストではモックし、送信されたURL（確認リンク・マジックリンク）を取り出す。
const emailMocks = vi.hoisted(() => ({
	sendVerificationEmail: vi.fn(async (_user: { name: string; email: string }, _url: string) => {}),
	sendMagicLink: vi.fn(async (_payload: { email: string; url: string; token: string }) => {}),
	sendResetPasswordEmail: vi.fn(async (_user: { name: string; email: string }, _url: string) => {}),
	sendOtpEmail: vi.fn(async (_payload: { email: string; otp: string; type: string }) => {})
}));

vi.mock('$lib/server/email', () => emailMocks);
vi.mock('$app/environment', () => ({
	building: false,
	browser: false,
	dev: true,
	version: 'test'
}));
vi.mock('$app/server', () => ({
	getRequestEvent: () => ({ cookies: { set: () => {} } })
}));

import { createAuth } from '$lib/server/auth';

const BASE = 'http://localhost:5173';

process.env.BETTER_AUTH_URL = BASE;
process.env.BETTER_AUTH_SECRET = 'test-secret-for-email-verification-tests-0123456789';
process.env.GOOGLE_CLIENT_ID = 'test-google-client-id';
process.env.GOOGLE_CLIENT_SECRET = 'test-google-client-secret';

const auth = createAuth();

async function api(path: string, init?: RequestInit): Promise<Response> {
	return auth.handler(new Request(`${BASE}/api/auth${path}`, init));
}

function postJson(path: string, body: Record<string, unknown>) {
	return api(path, {
		method: 'POST',
		headers: { 'content-type': 'application/json', origin: BASE },
		body: JSON.stringify(body)
	});
}

async function findUser(email: string) {
	// better-auth はメールアドレスを小文字に正規化して保存する
	const rows = await db
		.select()
		.from(userSchema)
		.where(eq(userSchema.email, email.toLowerCase()))
		.limit(1);
	return rows[0];
}

async function sessionsOf(userId: string) {
	return db.select().from(sessionSchema).where(eq(sessionSchema.userId, userId));
}

const createdEmails: string[] = [];

function track(email: string): string {
	createdEmails.push(email);
	return email;
}

beforeEach(() => {
	for (const mock of Object.values(emailMocks)) mock.mockClear();
});

afterEach(async () => {
	for (const email of createdEmails.splice(0)) {
		const user = await findUser(email);
		if (!user) continue;
		await db.delete(sessionSchema).where(eq(sessionSchema.userId, user.id));
		await db.delete(accountSchema).where(eq(accountSchema.userId, user.id));
		await db.delete(verificationSchema).where(eq(verificationSchema.identifier, user.email));
		await db.delete(userSchema).where(eq(userSchema.id, user.id));
	}
});

beforeAll(() => {
	expect(auth).toBeDefined();
});

describe('メールアドレス確認（requireEmailVerification）', () => {
	it('未確認のメール/パスワード登録ではセッションを発行せず、サインインも EMAIL_NOT_VERIFIED で拒否する', async () => {
		const email = track(`unverified-${ulid()}@example.com`);
		const password = 'password-12345';

		const signUpRes = await postJson('/sign-up/email', {
			name: 'Unverified User',
			email,
			password,
			callbackURL: '/home'
		});
		expect(signUpRes.status).toBe(200);
		const signUpBody = (await signUpRes.json()) as {
			token: string | null;
			user: { emailVerified: boolean };
		};
		expect(signUpBody.token).toBeNull();
		expect(signUpBody.user.emailVerified).toBe(false);
		// サインアップ直後はセッションcookieを発行しない
		expect(signUpRes.headers.get('set-cookie')).toBeNull();

		const user = await findUser(email);
		expect(user?.emailVerified).toBe(false);
		expect(await sessionsOf(user!.id)).toHaveLength(0);

		// 登録時に確認メールが1通送られている
		expect(emailMocks.sendVerificationEmail).toHaveBeenCalledTimes(1);
		const sentUrl = emailMocks.sendVerificationEmail.mock.calls[0][1];
		expect(sentUrl).toContain('/api/auth/verify-email?token=');

		const signInRes = await postJson('/sign-in/email', { email, password });
		expect(signInRes.status).toBe(403);
		const signInBody = (await signInRes.json()) as { code?: string };
		expect(signInBody.code).toBe('EMAIL_NOT_VERIFIED');
		expect(signInRes.headers.get('set-cookie')).toBeNull();
		expect(await sessionsOf(user!.id)).toHaveLength(0);

		// sendOnSignIn: true により、サインイン拒否時にも確認メールが再送される
		expect(emailMocks.sendVerificationEmail).toHaveBeenCalledTimes(2);
	});

	it('確認メールのリンクを開くと確認済みになり、サインインできる（再送も可能）', async () => {
		const email = track(`verified-${ulid()}@example.com`);
		const password = 'password-12345';

		const signUpRes = await postJson('/sign-up/email', {
			name: 'Verified User',
			email,
			password,
			callbackURL: '/home'
		});
		expect(signUpRes.status).toBe(200);

		// 確認メール未着時: セッションなしでもメールアドレス指定で再送できる
		const resendRes = await postJson('/send-verification-email', {
			email,
			callbackURL: '/home'
		});
		expect(resendRes.status).toBe(200);
		expect(emailMocks.sendVerificationEmail).toHaveBeenCalledTimes(2);
		const verifyUrl = emailMocks.sendVerificationEmail.mock.calls[1][1] as string;
		expect(verifyUrl).toContain('/api/auth/verify-email?token=');

		// メール内リンク（GET /api/auth/verify-email）を再現
		const verifyRes = await api(verifyUrl.replace(`${BASE}/api/auth`, ''));
		expect(verifyRes.status).toBe(302);
		expect(verifyRes.headers.get('location')).toBe('/home');
		// autoSignInAfterVerification によりセッションcookieが発行される
		expect(verifyRes.headers.get('set-cookie')).toContain('better-auth.session_token');

		const user = await findUser(email);
		expect(user?.emailVerified).toBe(true);
		expect(await sessionsOf(user!.id)).toHaveLength(1);

		// 確認後はメール/パスワードでサインインできる
		const signInRes = await postJson('/sign-in/email', {
			email,
			password,
			callbackURL: '/home'
		});
		expect(signInRes.status).toBe(200);
		const signInBody = (await signInRes.json()) as {
			token?: string;
			user: { emailVerified: boolean };
		};
		expect(signInBody.token).toBeTruthy();
		expect(signInBody.user.emailVerified).toBe(true);
		expect(signInRes.headers.get('set-cookie')).toContain('better-auth.session_token');
	});

	it('旧ゲスト形式（guest_*@sazanami.local）は既存アカウント互換として確認済みで扱われる', async () => {
		// 新規のゲスト登録は廃止済み。過去に作られた @sazanami.local の既存アカウントが
		// 確認メール不要・確認済み扱いのまま動くことを保証する互換テスト。
		const guestId = `guest_${ulid().toLowerCase()}`;
		const email = track(`${guestId}@sazanami.local`);
		const password = 'guest-password-12345';

		const signUpRes = await postJson('/sign-up/email', {
			name: guestId,
			email,
			password,
			callbackURL: '/home'
		});
		expect(signUpRes.status).toBe(200);

		// 仮想アドレスには確認メールを送らない
		expect(emailMocks.sendVerificationEmail).not.toHaveBeenCalled();

		const user = await findUser(email);
		expect(user?.emailVerified).toBe(true);

		const signInRes = await postJson('/sign-in/email', {
			email,
			password,
			callbackURL: '/home'
		});
		expect(signInRes.status).toBe(200);
		const signInBody = (await signInRes.json()) as { token?: string };
		expect(signInBody.token).toBeTruthy();
		expect(await sessionsOf(user!.id)).toHaveLength(1);
	});

	it('ユーザーID登録（ID@sazanami.local）も従来通り確認済みで作成される', async () => {
		const localId = ulid().toLowerCase();
		const email = track(`${localId}@sazanami.local`);
		const password = 'id-password-12345';

		const signUpRes = await postJson('/sign-up/email', {
			name: localId,
			email,
			password,
			callbackURL: '/home'
		});
		expect(signUpRes.status).toBe(200);
		expect(emailMocks.sendVerificationEmail).not.toHaveBeenCalled();

		const user = await findUser(email);
		expect(user?.emailVerified).toBe(true);

		const signInRes = await postJson('/sign-in/email', {
			email,
			password,
			callbackURL: '/home'
		});
		expect(signInRes.status).toBe(200);
	});

	it('マジックリンクの登録/サインインは requireEmailVerification 有効化後も動く', async () => {
		const email = track(`magic-${ulid()}@example.com`);

		const res = await postJson('/sign-in/magic-link', {
			email,
			name: 'Magic User',
			callbackURL: '/home'
		});
		expect(res.status).toBe(200);
		expect(emailMocks.sendMagicLink).toHaveBeenCalledTimes(1);

		const magicUrl = emailMocks.sendMagicLink.mock.calls[0][0].url;
		expect(magicUrl).toContain('/api/auth/magic-link/verify?token=');

		const verifyRes = await api(magicUrl.replace(`${BASE}/api/auth`, ''));
		expect(verifyRes.status).toBe(302);
		expect(verifyRes.headers.get('set-cookie')).toContain('better-auth.session_token');

		const user = await findUser(email);
		expect(user).toBeDefined();
		expect(user?.emailVerified).toBe(true);
		expect(await sessionsOf(user!.id)).toHaveLength(1);
	});

	it('email OTP: 既存ユーザーへ6桁コードを送り、コード検証でセッションが作られる', async () => {
		const email = track(`otp-${ulid()}@example.com`);
		const uid = ulid();
		await db.insert(userSchema).values({
			id: uid,
			email: email.toLowerCase(),
			name: 'OTP User',
			emailVerified: true,
			twoFactorEnabled: false,
			createdAt: new Date(),
			updatedAt: new Date()
		});

		const sendRes = await postJson('/email-otp/send-verification-otp', {
			email,
			type: 'sign-in'
		});
		expect(sendRes.status).toBe(200);
		expect(emailMocks.sendOtpEmail).toHaveBeenCalledTimes(1);
		const payload = emailMocks.sendOtpEmail.mock.calls[0][0];
		expect(payload.type).toBe('sign-in');
		expect(payload.otp).toMatch(/^\d{6}$/);

		const wrong = payload.otp === '000000' ? '111111' : '000000';
		const badRes = await postJson('/sign-in/email-otp', { email, otp: wrong });
		expect(badRes.status).toBe(400);

		const okRes = await postJson('/sign-in/email-otp', { email, otp: payload.otp });
		expect(okRes.status).toBe(200);
		expect(okRes.headers.get('set-cookie')).toContain('better-auth.session_token');
		expect(await sessionsOf(uid)).toHaveLength(1);
	});

	it('email OTP: 未登録メールには送信されず、サインインもできない', async () => {
		const email = `otp-unknown-${ulid()}@example.com`;
		const res = await postJson('/email-otp/send-verification-otp', {
			email,
			type: 'sign-in'
		});
		expect(res.status).toBe(200);
		expect(emailMocks.sendOtpEmail).not.toHaveBeenCalled();
		const signIn = await postJson('/sign-in/email-otp', { email, otp: '123456' });
		expect(signIn.status).toBe(400);
	});

	it('OAuth（Google）のサインイン導線は維持される', async () => {
		const res = await postJson('/sign-in/social', {
			provider: 'google',
			callbackURL: '/home'
		});
		expect(res.status).toBe(200);
		const body = (await res.json()) as { url?: string };
		expect(body.url).toContain('accounts.google.com');
	});
});
