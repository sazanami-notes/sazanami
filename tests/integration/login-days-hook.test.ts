import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ulid } from 'ulid';
import { eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { user, userLoginDays } from '$lib/server/db/schema';
import { createAuth } from '$lib/server/auth';
import { todayKeyAt } from '$lib/utils/activity';

const mockSvelteKitCookies = vi.hoisted(() => ({
	set: vi.fn(),
	get: vi.fn(),
	delete: vi.fn()
}));

vi.mock('$app/server', () => ({
	getRequestEvent: () => ({ cookies: mockSvelteKitCookies })
}));
vi.mock('$app/environment', () => ({ building: false }));

const AUTH_SECRET = 'test-auth-secret-for-login-days';
const AUTH_URL = 'http://localhost:5173';

const ENV_KEYS = ['BETTER_AUTH_SECRET', 'BETTER_AUTH_URL'] as const;
const originalEnv: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>> = {};
for (const key of ENV_KEYS) originalEnv[key] = process.env[key];

function restoreEnv() {
	for (const key of ENV_KEYS) {
		const value = originalEnv[key];
		if (value === undefined) delete process.env[key];
		else process.env[key] = value;
	}
}

function authRequest(path: string, body: unknown): Request {
	return new Request(`${AUTH_URL}/api/auth${path}`, {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			origin: AUTH_URL,
			'cf-connecting-ip': '198.51.100.60'
		},
		body: JSON.stringify(body)
	});
}

describe('ログイン成功時の連続ログイン記録（auth databaseHook）', () => {
	beforeEach(() => {
		process.env.BETTER_AUTH_URL = AUTH_URL;
		process.env.BETTER_AUTH_SECRET = AUTH_SECRET;
		delete process.env.TURNSTILE_SITE_KEY;
		delete process.env.TURNSTILE_SECRET_KEY;
	});

	afterEach(() => {
		restoreEnv();
	});

	it('サインインでセッションを作ると今日のログイン日が1行だけ記録される', async () => {
		const email = `login-days-${ulid().toLowerCase()}@example.com`;
		const auth = createAuth();

		const signup = await auth.handler(
			authRequest('/sign-up/email', { name: 'Login Days', email, password: 'password12345' })
		);
		expect(signup.status).toBe(200);

		const rows = await db.select().from(user).where(eq(user.email, email)).limit(1);
		const created = rows[0];
		expect(created?.id).toBeTruthy();

		// メール確認済みにしてパスワードでサインインする（セッション作成→hook発火）
		await db.update(user).set({ emailVerified: true }).where(eq(user.id, created!.id));

		const first = await auth.handler(
			authRequest('/sign-in/email', { email, password: 'password12345' })
		);
		expect(first.status).toBe(200);
		// 同じ日の2回目ログインでも記録は増えない
		const second = await auth.handler(
			authRequest('/sign-in/email', { email, password: 'password12345' })
		);
		expect(second.status).toBe(200);

		const loginDays = await db
			.select({ date: userLoginDays.date })
			.from(userLoginDays)
			.where(eq(userLoginDays.userId, created!.id));
		expect(loginDays.map((row) => row.date)).toEqual([todayKeyAt(Date.now())]);

		await db.delete(user).where(eq(user.id, created!.id));
	}, 30_000);
});
