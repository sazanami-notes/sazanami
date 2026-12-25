import { describe, it, expect, afterAll, beforeEach, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';
import { ulid } from 'ulid';
import { db } from '$lib/server/db';
import { verification } from '$lib/server/db/schema';

const emailMocks = vi.hoisted(() => ({
	sendEmailChangeVerificationEmail: vi.fn(async () => {})
}));
vi.mock('$lib/server/email', () => emailMocks);

const { mockAuth } = vi.hoisted(() => ({
	mockAuth: { api: { getSession: vi.fn(), requestPasswordReset: vi.fn() } }
}));
vi.mock('$lib/server/auth', () => ({ createAuth: vi.fn(() => mockAuth) }));

import { actions as accountActions } from '../../src/routes/(app)/settings/account/+page.server';

const lowerUlid = () => ulid().toLowerCase();

const USER_ID = `pwreset-user-${lowerUlid()}`;
const OTHER_ID = `pwreset-other-${lowerUlid()}`;
const USER_EMAIL = `${USER_ID}@example.com`;

let issuedToken = '';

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

function makeEvent(params: { url: string; method?: string; session?: unknown }) {
	const url = new URL(params.url, 'https://sazanami.test');
	const request =
		params.method === 'POST'
			? new Request(url, {
					method: 'POST',
					headers: {
						'Content-Type': 'application/x-www-form-urlencoded',
						'accept-language': 'ja'
					},
					body: new URLSearchParams()
				})
			: new Request(url, { headers: { 'accept-language': 'ja' } });
	const session = params.session as
		{ user?: { id: string; email: string }; session?: unknown } | null | undefined;
	return {
		request,
		url,
		params: {},
		cookies: makeCookies(),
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

function failureOf(result: unknown): { status?: number; message?: string } {
	const r = result as ActionResultLike;
	const inner = (r.data ?? r) as Record<string, unknown>;
	return {
		status: r.status,
		message: (inner.message ?? inner.error) as string | undefined
	};
}

async function insertVerification(
	identifier: string,
	value: string,
	createdAt: Date,
	expiresAt: Date
) {
	await db.insert(verification).values({
		id: lowerUlid(),
		identifier,
		value,
		createdAt,
		expiresAt
	});
}

/** better-auth の requestPasswordReset と同じ形の verification 行を作る */
function simulateForgetPasswordIssuingToken(forUserId: string = USER_ID) {
	mockAuth.api.requestPasswordReset.mockImplementation(async () => {
		const now = Date.now();
		await insertVerification(
			`reset-password:${issuedToken}`,
			forUserId,
			new Date(now),
			new Date(now + 60 * 60 * 1000)
		);
		return { status: true, message: 'ok' };
	});
}

async function callResetPasswordDirect(session: unknown = mockSessionFor(USER_ID, USER_EMAIL)) {
	mockAuth.api.getSession.mockResolvedValue(session);
	try {
		const result = await accountActions.resetPasswordDirect(
			makeEvent({
				url: 'https://sazanami.test/settings/account?/resetPasswordDirect',
				method: 'POST',
				session
			}) as never
		);
		return { result, thrown: undefined as unknown };
	} catch (thrown) {
		return { result: undefined as unknown, thrown };
	}
}

beforeEach(async () => {
	await db.delete(verification);
	issuedToken = `tok-${lowerUlid()}`;
	mockAuth.api.getSession.mockReset();
	mockAuth.api.requestPasswordReset.mockReset();
	mockAuth.api.getSession.mockResolvedValue(mockSessionFor(USER_ID, USER_EMAIL));
	simulateForgetPasswordIssuingToken();
});

afterAll(async () => {
	await db.delete(verification);
});

describe('パスワード未設定からのリセット（/settings/account?/resetPasswordDirect）', () => {
	it('verification（identifier=reset-password:<token>, value=userId）からトークンを取り出し /reset-password?token=... へ302', async () => {
		const { thrown, result } = await callResetPasswordDirect();

		expect(result).toBeUndefined();
		expect(isRedirect(thrown)).toBe(true);
		if (isRedirect(thrown)) {
			expect(thrown.status).toBe(302);
			expect(thrown.location).toBe(`/reset-password?token=${issuedToken}`);
		}

		expect(mockAuth.api.requestPasswordReset).toHaveBeenCalledTimes(1);
		expect(mockAuth.api.requestPasswordReset.mock.calls[0][0]).toEqual({
			body: { email: USER_EMAIL, redirectTo: '/reset-password' }
		});
	});

	it('自分より新しい他ユーザーの verification 行があっても、自分の最新トークンを使う', async () => {
		await insertVerification(
			`reset-password:other-${lowerUlid()}`,
			OTHER_ID,
			new Date(Date.now() + 60_000),
			new Date(Date.now() + 60 * 60 * 1000)
		);

		const { thrown } = await callResetPasswordDirect();

		expect(isRedirect(thrown)).toBe(true);
		if (isRedirect(thrown)) {
			expect(thrown.location).toBe(`/reset-password?token=${issuedToken}`);
		}
	});

	it('自分の古い行が残っていても最新の行（新しいトークン）を選ぶ', async () => {
		const oldToken = `old-${lowerUlid()}`;
		await insertVerification(
			`reset-password:${oldToken}`,
			USER_ID,
			new Date(Date.now() - 10_000),
			new Date(Date.now() + 60 * 60 * 1000)
		);

		const { thrown } = await callResetPasswordDirect();

		expect(isRedirect(thrown)).toBe(true);
		if (isRedirect(thrown)) {
			expect(thrown.location).toBe(`/reset-password?token=${issuedToken}`);
		}
	});

	it('他ユーザーの行しか無ければ拾わず fail(500) でトークン生成失敗メッセージを返す', async () => {
		mockAuth.api.requestPasswordReset.mockResolvedValue({ status: true });
		await insertVerification(
			`reset-password:other-${lowerUlid()}`,
			OTHER_ID,
			new Date(),
			new Date(Date.now() + 60 * 60 * 1000)
		);

		const { result, thrown } = await callResetPasswordDirect();

		expect(thrown).toBeUndefined();
		const failure = failureOf(result);
		expect(failure.status).toBe(500);
		expect(failure.message).toBe('トークンの生成に失敗しました。');
	});

	it('期限切れの自分の行は無視して fail(500) を返す', async () => {
		mockAuth.api.requestPasswordReset.mockResolvedValue({ status: true });
		await insertVerification(
			`reset-password:expired-${lowerUlid()}`,
			USER_ID,
			new Date(Date.now() - 10_000),
			new Date(Date.now() - 1000)
		);

		const { result, thrown } = await callResetPasswordDirect();

		expect(thrown).toBeUndefined();
		const failure = failureOf(result);
		expect(failure.status).toBe(500);
		expect(failure.message).toBe('トークンの生成に失敗しました。');
	});

	it('未認証は /login へ302し、requestPasswordReset を呼ばない', async () => {
		const { thrown } = await callResetPasswordDirect(null);

		expect(isRedirect(thrown)).toBe(true);
		if (isRedirect(thrown)) {
			expect(thrown.status).toBe(302);
			expect(thrown.location).toBe('/login');
		}
		expect(mockAuth.api.requestPasswordReset).not.toHaveBeenCalled();
	});
});
