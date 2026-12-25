import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ulid } from 'ulid';
import { hashPassword } from 'better-auth/crypto';
import { db } from '$lib/server/db';
import { account, emailChangeRequests, user } from '$lib/server/db/schema';

const emailMocks = vi.hoisted(() => ({
	sendEmailChangeVerificationEmail: vi.fn(
		async (_user: { name: string; newEmail: string }, _url: string) => {}
	),
	sendEmailChangedNotificationEmail: vi.fn(
		async (_user: { name: string; oldEmail: string; newEmail: string }) => {}
	)
}));

vi.mock('$lib/server/email', () => emailMocks);

const { mockAuth } = vi.hoisted(() => ({
	mockAuth: { api: { getSession: vi.fn() } }
}));
vi.mock('$lib/server/auth', () => ({ createAuth: vi.fn(() => mockAuth) }));

import {
	actions as accountActions,
	load as accountLoad
} from '../../src/routes/(app)/settings/account/+page.server';
import {
	actions as confirmActions,
	load as confirmLoad
} from '../../src/routes/(standalone)/confirm-email-change/+page.server';

const lowerUlid = () => ulid().toLowerCase();

const USER_PW = `email-change-pw-${lowerUlid()}`;
const USER_OAUTH = `email-change-oauth-${lowerUlid()}`;
const OTHER = `email-change-other-${lowerUlid()}`;

const EMAIL_PW = `email-change-pw-${lowerUlid()}@example.com`;
const EMAIL_OAUTH = `email-change-oauth-${lowerUlid()}@example.com`;
const EMAIL_OTHER = `email-change-other-${lowerUlid()}@example.com`;
const PASSWORD = 'correct-password-12345';

function mockSessionFor(id: string, email: string) {
	return {
		user: {
			id,
			email,
			name: id,
			emailVerified: true,
			twoFactorEnabled: false,
			createdAt: new Date(),
			updatedAt: new Date()
		},
		session: {
			id: lowerUlid(),
			userId: id,
			expiresAt: new Date(Date.now() + 60 * 60 * 1000),
			createdAt: new Date(),
			updatedAt: new Date(),
			token: `token-${id}`
		}
	};
}

function makeCookies() {
	return {
		get: vi.fn(() => undefined),
		set: vi.fn(),
		delete: vi.fn(),
		serialize: vi.fn(),
		getAll: vi.fn(() => [])
	};
}

function makeEvent(params: {
	url: string;
	method?: string;
	fields?: Record<string, string>;
	session?: unknown;
	cookies?: ReturnType<typeof makeCookies>;
}) {
	const cookies = params.cookies ?? makeCookies();
	const url = new URL(params.url, 'https://sazanami.test');
	let request: Request;
	if (params.method === 'POST') {
		const body = new URLSearchParams();
		for (const [k, v] of Object.entries(params.fields ?? {})) body.set(k, v);
		request = new Request(url, {
			method: 'POST',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'accept-language': 'ja' },
			body
		});
	} else {
		request = new Request(url, { headers: { 'accept-language': 'ja' } });
	}
	const session = params.session as
		{ user?: { id: string; email: string }; session?: unknown } | null | undefined;
	return {
		request,
		url,
		params: {},
		cookies,
		fetch: vi.fn(),
		getClientAddress: vi.fn(() => '127.0.0.1'),
		locals: { user: session?.user ?? null, session: session?.session ?? null },
		platform: { env: { BETTER_AUTH_URL: 'https://sazanami.test' } },
		route: { id: '/test' },
		setHeaders: vi.fn(),
		isDataRequest: false,
		isSubRequest: false
	};
}

type ActionResultLike = {
	status?: number;
	data?: Record<string, unknown>;
	[key: string]: unknown;
};

function failureOf(result: unknown): { status?: number; error?: string; message?: string } {
	const r = result as ActionResultLike;
	const inner = (r.data ?? r) as Record<string, unknown>;
	return {
		status: r.status,
		error: inner.emailChangeError as string | undefined,
		message: (inner.error ?? inner.message) as string | undefined
	};
}

function successMessage(result: unknown): string | undefined {
	return (result as { emailChangeSuccess?: string }).emailChangeSuccess;
}

function extractTokenFromUrl(url: string): string {
	return new URL(url).searchParams.get('token') ?? '';
}

async function callChangeEmail(fields: Record<string, string>, session: unknown) {
	mockAuth.api.getSession.mockResolvedValue(session);
	return accountActions.changeEmail(
		makeEvent({
			url: 'https://sazanami.test/settings/account?/changeEmail',
			method: 'POST',
			fields,
			session
		}) as never
	);
}

async function requestValidToken(params: {
	userId: string;
	email: string;
	newEmail: string;
	password?: string;
}): Promise<string> {
	const fields: Record<string, string> = { newEmail: params.newEmail };
	if (params.password !== undefined) fields.currentPassword = params.password;
	const res = await callChangeEmail(fields, mockSessionFor(params.userId, params.email));
	expect(successMessage(res)).toBeTruthy();
	expect(emailMocks.sendEmailChangeVerificationEmail).toHaveBeenCalled();
	const lastCall =
		emailMocks.sendEmailChangeVerificationEmail.mock.calls[
			emailMocks.sendEmailChangeVerificationEmail.mock.calls.length - 1
		];
	return extractTokenFromUrl(lastCall[1]);
}

async function callConfirm(token: string, session: unknown = null) {
	mockAuth.api.getSession.mockResolvedValue(session);
	const cookies = makeCookies();
	const result = await confirmActions.confirm(
		makeEvent({
			url: 'https://sazanami.test/confirm-email-change?/confirm',
			method: 'POST',
			fields: { token },
			session,
			cookies
		}) as never
	);
	return { result, cookies };
}

async function findUserById(id: string) {
	const rows = await db.select().from(user).where(eq(user.id, id)).limit(1);
	return rows[0];
}

async function resetFixture() {
	await db.delete(emailChangeRequests);
	await db.update(user).set({ email: EMAIL_PW, emailVerified: true }).where(eq(user.id, USER_PW));
	await db
		.update(user)
		.set({ email: EMAIL_OAUTH, emailVerified: true })
		.where(eq(user.id, USER_OAUTH));
	await db.update(user).set({ email: EMAIL_OTHER, emailVerified: true }).where(eq(user.id, OTHER));
}

beforeAll(async () => {
	await resetFixture();
	await db.delete(user).where(eq(user.id, USER_PW));
	await db.delete(user).where(eq(user.id, USER_OAUTH));
	await db.delete(user).where(eq(user.id, OTHER));
	await db.delete(account).where(eq(account.userId, USER_PW));
	await db.delete(account).where(eq(account.userId, USER_OAUTH));

	const now = new Date();
	await db.insert(user).values([
		{ id: USER_PW, name: 'Password User', email: EMAIL_PW, emailVerified: true },
		{ id: USER_OAUTH, name: 'OAuth User', email: EMAIL_OAUTH, emailVerified: true },
		{ id: OTHER, name: 'Other User', email: EMAIL_OTHER, emailVerified: true }
	]);
	const passwordHash = await hashPassword(PASSWORD);
	await db.insert(account).values([
		{
			id: `acct-pw-${lowerUlid()}`,
			accountId: USER_PW,
			providerId: 'credential',
			userId: USER_PW,
			password: passwordHash,
			createdAt: now,
			updatedAt: now
		},
		{
			id: `acct-oauth-${lowerUlid()}`,
			accountId: USER_OAUTH,
			providerId: 'google',
			userId: USER_OAUTH,
			password: null,
			createdAt: now,
			updatedAt: now
		}
	]);
});

afterAll(async () => {
	await db.delete(emailChangeRequests);
	await db.delete(account).where(eq(account.userId, USER_PW));
	await db.delete(account).where(eq(account.userId, USER_OAUTH));
	await db.delete(user).where(eq(user.id, USER_PW));
	await db.delete(user).where(eq(user.id, USER_OAUTH));
	await db.delete(user).where(eq(user.id, OTHER));
});

beforeEach(async () => {
	await resetFixture();
	for (const mock of Object.values(emailMocks)) mock.mockClear();
	mockAuth.api.getSession.mockResolvedValue(mockSessionFor(USER_PW, EMAIL_PW));
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('メールアドレス変更リクエスト（/settings/account?/changeEmail）', () => {
	it('未認証は401でリクエストもメール送信も行わない', async () => {
		const res = await callChangeEmail({ newEmail: 'new@example.com' }, null);
		const failure = failureOf(res);
		expect(failure.status).toBe(401);
		expect(emailMocks.sendEmailChangeVerificationEmail).not.toHaveBeenCalled();
		expect(await db.select().from(emailChangeRequests)).toHaveLength(0);
	});

	it('パスワード正しい場合に確認メールを新アドレスへ送り、この時点ではメールを変更しない', async () => {
		const newEmail = `new-${lowerUlid()}@example.com`;
		const res = await callChangeEmail(
			{ newEmail, currentPassword: PASSWORD },
			mockSessionFor(USER_PW, EMAIL_PW)
		);
		const success = successMessage(res);
		expect(success).toBeTruthy();
		expect(success).toContain(newEmail);

		// DBのユーザーメールはまだ変わらない
		expect((await findUserById(USER_PW))?.email).toBe(EMAIL_PW);

		// 確認メールは新アドレスに送られ、URLにトークンが入っている
		expect(emailMocks.sendEmailChangeVerificationEmail).toHaveBeenCalledTimes(1);
		const call = emailMocks.sendEmailChangeVerificationEmail.mock.calls[0];
		expect(call[0]).toEqual({ name: USER_PW, newEmail });
		expect(call[1]).toContain('https://sazanami.test/confirm-email-change?token=');
		const token = extractTokenFromUrl(call[1]);
		expect(token.length).toBeGreaterThan(20);

		// DBには平文トークンではなくハッシュのみ保存
		const rows = await db
			.select()
			.from(emailChangeRequests)
			.where(eq(emailChangeRequests.userId, USER_PW));
		expect(rows).toHaveLength(1);
		expect(rows[0].newEmail).toBe(newEmail);
		expect(rows[0].oldEmail).toBe(EMAIL_PW);
		expect(rows[0].tokenHash).not.toBe(token);
		expect(rows[0].tokenHash).toMatch(/^[0-9a-f]{64}$/);
		expect(rows[0].usedAt).toBeNull();
		expect(rows[0].expiresAt.getTime()).toBeGreaterThan(Date.now());
	});

	it('パスワード設定済みアカウントは現在のパスワードが必要（未入力・誤りは拒否）', async () => {
		const newEmail = `pw-required-${lowerUlid()}@example.com`;
		const session = mockSessionFor(USER_PW, EMAIL_PW);

		const missing = failureOf(await callChangeEmail({ newEmail }, session));
		expect(missing.status).toBe(400);

		const wrong = failureOf(
			await callChangeEmail({ newEmail, currentPassword: 'wrong-password' }, session)
		);
		expect(wrong.status).toBe(400);

		expect(emailMocks.sendEmailChangeVerificationEmail).not.toHaveBeenCalled();
		expect(await db.select().from(emailChangeRequests)).toHaveLength(0);
	});

	it('パスワード未設定（OAuthのみ）のアカウントはパスワードなしでリクエストできる', async () => {
		const newEmail = `oauth-new-${lowerUlid()}@example.com`;
		const res = await callChangeEmail({ newEmail }, mockSessionFor(USER_OAUTH, EMAIL_OAUTH));
		expect(successMessage(res)).toContain(newEmail);
		expect(emailMocks.sendEmailChangeVerificationEmail).toHaveBeenCalledTimes(1);
		expect(emailMocks.sendEmailChangeVerificationEmail.mock.calls[0][0].newEmail).toBe(newEmail);
	});

	it('他アカウントが使用中のメールアドレスへの変更は拒否する', async () => {
		const res = failureOf(
			await callChangeEmail(
				{ newEmail: EMAIL_OTHER, currentPassword: PASSWORD },
				mockSessionFor(USER_PW, EMAIL_PW)
			)
		);
		expect(res.status).toBe(400);
		expect(emailMocks.sendEmailChangeVerificationEmail).not.toHaveBeenCalled();
		expect(await db.select().from(emailChangeRequests)).toHaveLength(0);
		expect((await findUserById(USER_PW))?.email).toBe(EMAIL_PW);
		expect((await findUserById(OTHER))?.email).toBe(EMAIL_OTHER);
	});

	it('現在と同じメールアドレス・不正な形式・予約ドメインは拒否する', async () => {
		const session = mockSessionFor(USER_PW, EMAIL_PW);
		for (const newEmail of [EMAIL_PW.toUpperCase(), 'not-an-email', 'x@sazanami.local', '']) {
			const failure = failureOf(
				await callChangeEmail({ newEmail, currentPassword: PASSWORD }, session)
			);
			expect(failure.status).toBe(400);
			expect(failure.error).toBeTruthy();
		}
		expect(emailMocks.sendEmailChangeVerificationEmail).not.toHaveBeenCalled();
		expect(await db.select().from(emailChangeRequests)).toHaveLength(0);
	});

	it('再リクエストすると以前の確認リンクは無効になる', async () => {
		const firstToken = await requestValidToken({
			userId: USER_PW,
			email: EMAIL_PW,
			newEmail: `first-${lowerUlid()}@example.com`,
			password: PASSWORD
		});
		const secondEmail = `second-${lowerUlid()}@example.com`;
		const secondToken = await requestValidToken({
			userId: USER_PW,
			email: EMAIL_PW,
			newEmail: secondEmail,
			password: PASSWORD
		});
		expect(firstToken).not.toBe(secondToken);

		const firstResult = failureOf((await callConfirm(firstToken)).result);
		expect(firstResult.status).toBe(400);
		expect((await findUserById(USER_PW))?.email).toBe(EMAIL_PW);

		const secondResult = await callConfirm(secondToken);
		expect((secondResult.result as { success?: string }).success).toBeTruthy();
		expect((await findUserById(USER_PW))?.email).toBe(secondEmail);
	});

	it('メール送信に失敗した場合はエラーを返し未完了リクエストを残さない', async () => {
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
		emailMocks.sendEmailChangeVerificationEmail.mockRejectedValueOnce(new Error('send failed'));
		const res = failureOf(
			await callChangeEmail(
				{ newEmail: `send-fail-${lowerUlid()}@example.com`, currentPassword: PASSWORD },
				mockSessionFor(USER_PW, EMAIL_PW)
			)
		);
		expect(res.status).toBe(500);
		expect(await db.select().from(emailChangeRequests)).toHaveLength(0);
		expect((await findUserById(USER_PW))?.email).toBe(EMAIL_PW);
		errorSpy.mockRestore();
	});
});

describe('メールアドレス変更の確定（/confirm-email-change）', () => {
	it('正しいトークンで自分のメールアドレスが更新され、旧アドレスへ通知が送られる', async () => {
		const newEmail = `confirmed-${lowerUlid()}@example.com`;
		const token = await requestValidToken({
			userId: USER_PW,
			email: EMAIL_PW,
			newEmail,
			password: PASSWORD
		});

		const { result, cookies } = await callConfirm(token, mockSessionFor(USER_PW, EMAIL_PW));
		expect((result as { success?: string }).success).toBeTruthy();

		const updated = await findUserById(USER_PW);
		expect(updated?.email).toBe(newEmail);
		expect(updated?.emailVerified).toBe(true);

		// 旧メールアドレスへの通知（ベストエフォート）
		expect(emailMocks.sendEmailChangedNotificationEmail).toHaveBeenCalledTimes(1);
		expect(emailMocks.sendEmailChangedNotificationEmail).toHaveBeenCalledWith({
			name: 'Password User',
			oldEmail: EMAIL_PW,
			newEmail
		});

		// 確認したブラウザのセッションキャッシュだけ消す（ログアウトはしない）
		const deletedNames = cookies.delete.mock.calls.map((c) => c[0]);
		expect(deletedNames).toContain('better-auth.session_data');
		expect(deletedNames).toContain('__Secure-better-auth.session_data');
		expect(deletedNames).not.toContain('better-auth.session_token');

		// 1回限り: 同じトークンを再利用できない
		const replay = await callConfirm(token, mockSessionFor(USER_PW, newEmail));
		expect(failureOf(replay.result).status).toBe(400);
		expect((await findUserById(USER_PW))?.email).toBe(newEmail);
		expect(emailMocks.sendEmailChangedNotificationEmail).toHaveBeenCalledTimes(1);
	});

	it('未ログイン（セッションなし）でも有効なトークンなら確定できる', async () => {
		const newEmail = `no-session-${lowerUlid()}@example.com`;
		const token = await requestValidToken({
			userId: USER_OAUTH,
			email: EMAIL_OAUTH,
			newEmail
		});
		const { result } = await callConfirm(token, null);
		expect((result as { success?: string }).success).toBeTruthy();
		expect((await findUserById(USER_OAUTH))?.email).toBe(newEmail);
	});

	it('別アカウントでログイン中の場合は拒否し、メールを変更しない', async () => {
		const newEmail = `wrong-user-${lowerUlid()}@example.com`;
		const token = await requestValidToken({
			userId: USER_PW,
			email: EMAIL_PW,
			newEmail,
			password: PASSWORD
		});

		const { result } = await callConfirm(token, mockSessionFor(OTHER, EMAIL_OTHER));
		expect(failureOf(result).status).toBe(403);
		expect((await findUserById(USER_PW))?.email).toBe(EMAIL_PW);
		expect(emailMocks.sendEmailChangedNotificationEmail).not.toHaveBeenCalled();

		// 本人のセッションなら同じトークンで確定できる（不正試行で消費されない）
		const ok = await callConfirm(token, mockSessionFor(USER_PW, EMAIL_PW));
		expect((ok.result as { success?: string }).success).toBeTruthy();
		expect((await findUserById(USER_PW))?.email).toBe(newEmail);
	});

	it('期限切れ・存在しないトークンは拒否する', async () => {
		const newEmail = `expired-${lowerUlid()}@example.com`;
		const token = await requestValidToken({
			userId: USER_PW,
			email: EMAIL_PW,
			newEmail,
			password: PASSWORD
		});
		await db
			.update(emailChangeRequests)
			.set({ expiresAt: new Date(Date.now() - 1000) })
			.where(eq(emailChangeRequests.userId, USER_PW));

		const expired = failureOf((await callConfirm(token)).result);
		expect(expired.status).toBe(400);
		expect((await findUserById(USER_PW))?.email).toBe(EMAIL_PW);

		const bogus = failureOf((await callConfirm('not-a-real-token')).result);
		expect(bogus.status).toBe(400);
	});

	it('確定直前に別アカウントが同じメールアドレスを使い始めた場合は拒否する', async () => {
		const raceEmail = `race-${lowerUlid()}@example.com`;
		const token = await requestValidToken({
			userId: USER_PW,
			email: EMAIL_PW,
			newEmail: raceEmail,
			password: PASSWORD
		});
		await db.update(user).set({ email: raceEmail }).where(eq(user.id, OTHER));

		const { result } = await callConfirm(token, mockSessionFor(USER_PW, EMAIL_PW));
		expect(failureOf(result).status).toBe(400);
		expect((await findUserById(USER_PW))?.email).toBe(EMAIL_PW);
		expect((await findUserById(OTHER))?.email).toBe(raceEmail);
		expect(emailMocks.sendEmailChangedNotificationEmail).not.toHaveBeenCalled();
	});

	it('旧アドレスへの通知送信が失敗しても変更自体は成功する', async () => {
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
		const newEmail = `notify-fail-${lowerUlid()}@example.com`;
		const token = await requestValidToken({
			userId: USER_PW,
			email: EMAIL_PW,
			newEmail,
			password: PASSWORD
		});
		emailMocks.sendEmailChangedNotificationEmail.mockRejectedValueOnce(new Error('notify failed'));

		const { result } = await callConfirm(token, mockSessionFor(USER_PW, EMAIL_PW));
		expect((result as { success?: string }).success).toBeTruthy();
		expect((await findUserById(USER_PW))?.email).toBe(newEmail);
		errorSpy.mockRestore();
	});
});

describe('確認ページのload', () => {
	it('有効なトークンでは新メールアドレスを表示し、別ユーザーのログイン中はwrongUserを返す', async () => {
		type ConfirmLoadData = {
			valid: boolean;
			wrongUser: boolean;
			newEmail: string | null;
			loggedIn: boolean;
			token: string;
		};
		const newEmail = `load-${lowerUlid()}@example.com`;
		const token = await requestValidToken({
			userId: USER_PW,
			email: EMAIL_PW,
			newEmail,
			password: PASSWORD
		});

		mockAuth.api.getSession.mockResolvedValue(mockSessionFor(USER_PW, EMAIL_PW));
		const valid = (await confirmLoad(
			makeEvent({
				url: `https://sazanami.test/confirm-email-change?token=${token}`,
				session: mockSessionFor(USER_PW, EMAIL_PW)
			}) as never
		)) as unknown as ConfirmLoadData;
		expect(valid.valid).toBe(true);
		expect(valid.newEmail).toBe(newEmail);
		expect(valid.wrongUser).toBe(false);

		mockAuth.api.getSession.mockResolvedValue(mockSessionFor(OTHER, EMAIL_OTHER));
		const wrong = (await confirmLoad(
			makeEvent({
				url: `https://sazanami.test/confirm-email-change?token=${token}`,
				session: mockSessionFor(OTHER, EMAIL_OTHER)
			}) as never
		)) as unknown as ConfirmLoadData;
		expect(wrong.valid).toBe(false);
		expect(wrong.wrongUser).toBe(true);
		expect(wrong.newEmail).toBeNull();

		mockAuth.api.getSession.mockResolvedValue(null);
		const invalid = (await confirmLoad(
			makeEvent({
				url: 'https://sazanami.test/confirm-email-change?token=bogus'
			}) as never
		)) as unknown as ConfirmLoadData;
		expect(invalid.valid).toBe(false);
		expect(invalid.newEmail).toBeNull();
	});
});

describe('アカウント設定ページのload', () => {
	it('セッションのキャッシュが古くてもDBの最新メールアドレスを返す', async () => {
		const newEmail = `fresh-${lowerUlid()}@example.com`;
		await db.update(user).set({ email: newEmail }).where(eq(user.id, USER_PW));
		mockAuth.api.getSession.mockResolvedValue(mockSessionFor(USER_PW, EMAIL_PW));

		const data = (await accountLoad(
			makeEvent({
				url: 'https://sazanami.test/settings/account',
				session: mockSessionFor(USER_PW, EMAIL_PW)
			}) as never
		)) as unknown as { user: { email: string }; hasPassword: boolean };
		expect(data.user.email).toBe(newEmail);
		expect(data.hasPassword).toBe(true);
	});
});
