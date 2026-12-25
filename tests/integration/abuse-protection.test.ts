import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ulid } from 'ulid';
import { eq } from 'drizzle-orm';
import type { RequestEvent } from '@sveltejs/kit';
import { db } from '$lib/server/db';
import { user } from '$lib/server/db/schema';
import { createAuth } from '$lib/server/auth';
import {
	createHumanCookieValue,
	HUMAN_COOKIE_NAME,
	humanCookieSecretFrom,
	verifyHumanCookie
} from '$lib/server/turnstile';
import { POST as verifyTurnstileRoute } from '../../src/routes/api/verify/turnstile/+server';

const mockSvelteKitCookies = vi.hoisted(() => ({
	set: vi.fn(),
	get: vi.fn(),
	delete: vi.fn()
}));

vi.mock('$app/server', () => ({
	getRequestEvent: () => ({ cookies: mockSvelteKitCookies })
}));
vi.mock('$app/environment', () => ({ building: false }));

const AUTH_SECRET = 'test-auth-secret-for-abuse-protection';
const HUMAN_SECRET = humanCookieSecretFrom(AUTH_SECRET)!;
const AUTH_URL = 'http://localhost:5173';

type EnvKey =
	'TURNSTILE_SITE_KEY' | 'TURNSTILE_SECRET_KEY' | 'BETTER_AUTH_SECRET' | 'BETTER_AUTH_URL';
const ENV_KEYS: EnvKey[] = [
	'TURNSTILE_SITE_KEY',
	'TURNSTILE_SECRET_KEY',
	'BETTER_AUTH_SECRET',
	'BETTER_AUTH_URL'
];

const originalEnv: Partial<Record<EnvKey, string | undefined>> = {};
for (const key of ENV_KEYS) originalEnv[key] = process.env[key];

function restoreEnv() {
	for (const key of ENV_KEYS) {
		const value = originalEnv[key];
		if (value === undefined) delete process.env[key];
		else process.env[key] = value;
	}
}

function authRequest(
	path: string,
	body: unknown,
	extraHeaders: Record<string, string> = {}
): Request {
	return new Request(`${AUTH_URL}/api/auth${path}`, {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			origin: AUTH_URL,
			...extraHeaders
		},
		body: JSON.stringify(body)
	});
}

async function findUserByEmail(email: string) {
	const rows = await db.select().from(user).where(eq(user.email, email)).limit(1);
	return rows[0];
}

describe('Turnstile ゲート付き認証（auth.ts）', () => {
	beforeEach(() => {
		process.env.BETTER_AUTH_URL = AUTH_URL;
		process.env.BETTER_AUTH_SECRET = AUTH_SECRET;
		delete process.env.TURNSTILE_SITE_KEY;
		delete process.env.TURNSTILE_SECRET_KEY;
	});

	afterEach(() => {
		restoreEnv();
		vi.unstubAllGlobals();
	});

	it('Turnstile 未設定なら Cookie 無しのサインアップも従来どおり通る', async () => {
		const auth = createAuth();
		const email = `abuse-pass-${ulid().toLowerCase()}@example.com`;
		const res = await auth.handler(
			authRequest(
				'/sign-up/email',
				{ name: 'Pass Through', email, password: 'password12345' },
				{ 'cf-connecting-ip': '198.51.100.10' }
			)
		);
		expect(res.status).toBe(200);
		const row = await findUserByEmail(email);
		expect(row?.email).toBe(email);
		await db.delete(user).where(eq(user.email, email));
	}, 30_000);

	it('Turnstile 設定時は Cookie 無しのサインアップを 400 で拒否し、ユーザーを作らない', async () => {
		process.env.TURNSTILE_SITE_KEY = 'test-site-key';
		process.env.TURNSTILE_SECRET_KEY = 'test-secret-key';
		const auth = createAuth();
		const email = `abuse-blocked-${ulid().toLowerCase()}@example.com`;
		const res = await auth.handler(
			authRequest(
				'/sign-up/email',
				{ name: 'Blocked', email, password: 'password12345' },
				{ 'cf-connecting-ip': '198.51.100.11' }
			)
		);
		// create フックの拒否は 400（403 は requireEmailVerification 下で better-auth が 200 に握り潰す）
		expect(res.status).toBe(400);
		const row = await findUserByEmail(email);
		expect(row).toBeUndefined();
	}, 30_000);

	it('Turnstile 設定時でも有効な人間確認Cookieがあればサインアップできる', async () => {
		process.env.TURNSTILE_SITE_KEY = 'test-site-key';
		process.env.TURNSTILE_SECRET_KEY = 'test-secret-key';
		const auth = createAuth();
		const email = `abuse-allowed-${ulid().toLowerCase()}@example.com`;
		const cookieValue = await createHumanCookieValue(HUMAN_SECRET, Date.now(), 600);
		const res = await auth.handler(
			authRequest(
				'/sign-up/email',
				{ name: 'Allowed', email, password: 'password12345' },
				{
					'cf-connecting-ip': '198.51.100.12',
					cookie: `${HUMAN_COOKIE_NAME}=${cookieValue}`
				}
			)
		);
		expect(res.status).toBe(200);
		const row = await findUserByEmail(email);
		expect(row?.email).toBe(email);
		await db.delete(user).where(eq(user.email, email));
	}, 30_000);

	it('Turnstile 設定時は Cookie 無しのマジックリンク送信を 400 で拒否する', async () => {
		process.env.TURNSTILE_SITE_KEY = 'test-site-key';
		process.env.TURNSTILE_SECRET_KEY = 'test-secret-key';
		const auth = createAuth();
		const res = await auth.handler(
			authRequest(
				'/sign-in/magic-link',
				{ email: `magic-${ulid().toLowerCase()}@example.com`, callbackURL: '/home' },
				{ 'cf-connecting-ip': '198.51.100.13' }
			)
		);
		expect(res.status).toBe(400);
	}, 30_000);

	it('Turnstile 設定時でも既存ユーザーのマジックリンク送信は Cookie 無しで受理する（ログインはチャレンジ不要）', async () => {
		// まず Turnstile 無しで既存ユーザーを作る
		const email = `magic-existing-${ulid().toLowerCase()}@example.com`;
		const signup = await createAuth().handler(
			authRequest(
				'/sign-up/email',
				{ name: 'Existing', email, password: 'password12345' },
				{ 'cf-connecting-ip': '198.51.100.14' }
			)
		);
		expect(signup.status).toBe(200);

		process.env.TURNSTILE_SITE_KEY = 'test-site-key';
		process.env.TURNSTILE_SECRET_KEY = 'test-secret-key';
		const res = await createAuth().handler(
			authRequest(
				'/sign-in/magic-link',
				{ email, callbackURL: '/home' },
				{ 'cf-connecting-ip': '198.51.100.15' }
			)
		);
		expect(res.status).toBe(200);
		await db.delete(user).where(eq(user.email, email));
	}, 30_000);

	it('Turnstile 設定時でも有効な Cookie があればマジックリンク送信を受理する', async () => {
		process.env.TURNSTILE_SITE_KEY = 'test-site-key';
		process.env.TURNSTILE_SECRET_KEY = 'test-secret-key';
		const auth = createAuth();
		const cookieValue = await createHumanCookieValue(HUMAN_SECRET, Date.now(), 600);
		const res = await auth.handler(
			authRequest(
				'/sign-in/magic-link',
				{ email: `magic-ok-${ulid().toLowerCase()}@example.com`, callbackURL: '/home' },
				{
					'cf-connecting-ip': '198.51.100.14',
					cookie: `${HUMAN_COOKIE_NAME}=${cookieValue}`
				}
			)
		);
		expect(res.status).toBe(200);
	}, 30_000);

	it('サインアップのレート制限（5回/60秒・メモリ）が 429 を返す', async () => {
		process.env.TURNSTILE_SITE_KEY = 'test-site-key';
		process.env.TURNSTILE_SECRET_KEY = 'test-secret-key';
		const auth = createAuth();
		const ip = '203.0.113.99';
		const statuses: number[] = [];
		for (let i = 0; i < 6; i += 1) {
			const res = await auth.handler(
				authRequest(
					'/sign-up/email',
					{
						name: `Rate ${i}`,
						email: `rate-${i}-${ulid().toLowerCase()}@example.com`,
						password: 'password12345'
					},
					{ 'cf-connecting-ip': ip }
				)
			);
			statuses.push(res.status);
		}
		// 5回までは Turnstile ゲートで 400、6回目はレート制限で 429
		expect(statuses.slice(0, 5)).toEqual([400, 400, 400, 400, 400]);
		expect(statuses[5]).toBe(429);
	}, 30_000);
});

describe('POST /api/verify/turnstile', () => {
	function createEvent(body: unknown, opts: { platformEnv?: Record<string, string> } = {}) {
		const request = new Request(`${AUTH_URL}/api/verify/turnstile`, {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				'cf-connecting-ip': '203.0.113.50'
			},
			body: typeof body === 'string' ? body : JSON.stringify(body)
		});
		const cookies = { set: vi.fn(), get: vi.fn(), delete: vi.fn() };
		return {
			event: {
				request,
				url: new URL(request.url),
				params: {},
				cookies,
				fetch: vi.fn(),
				getClientAddress: () => '203.0.113.50',
				locals: {},
				platform: { env: opts.platformEnv ?? {} },
				route: { id: '/api/verify/turnstile' },
				setHeaders: vi.fn(),
				isDataRequest: false,
				isSubRequest: false
			} as unknown as RequestEvent,
			cookies
		};
	}

	beforeEach(() => {
		process.env.BETTER_AUTH_URL = AUTH_URL;
		process.env.BETTER_AUTH_SECRET = AUTH_SECRET;
		delete process.env.TURNSTILE_SITE_KEY;
		delete process.env.TURNSTILE_SECRET_KEY;
	});

	afterEach(() => {
		restoreEnv();
		vi.unstubAllGlobals();
	});

	it('Turnstile 未設定なら 404（no-op）で Cookie も発行しない', async () => {
		const { event, cookies } = createEvent({ token: 'dummy' });
		const res = await verifyTurnstileRoute(event);
		expect(res.status).toBe(404);
		expect(cookies.set).not.toHaveBeenCalled();
	});

	it('トークンが空・JSON不正は 400', async () => {
		process.env.TURNSTILE_SITE_KEY = 'test-site-key';
		process.env.TURNSTILE_SECRET_KEY = 'test-secret-key';
		const empty = createEvent({ token: '' });
		expect((await verifyTurnstileRoute(empty.event)).status).toBe(400);
		expect(empty.cookies.set).not.toHaveBeenCalled();

		const broken = createEvent('{not json');
		expect((await verifyTurnstileRoute(broken.event)).status).toBe(400);
	});

	it('siteverify が失敗したら 400 で Cookie を発行しない', async () => {
		process.env.TURNSTILE_SITE_KEY = 'test-site-key';
		process.env.TURNSTILE_SECRET_KEY = 'test-secret-key';
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(JSON.stringify({ success: false }), { status: 200 }))
		);
		const { event, cookies } = createEvent({ token: 'bad-token' });
		const res = await verifyTurnstileRoute(event);
		expect(res.status).toBe(400);
		expect(cookies.set).not.toHaveBeenCalled();
	});

	it('siteverify が成功したら署名付きCookie（httpOnly・10分）を発行する', async () => {
		process.env.TURNSTILE_SITE_KEY = 'test-site-key';
		process.env.TURNSTILE_SECRET_KEY = 'test-secret-key';
		const fetchMock = vi.fn(async () => new Response(JSON.stringify({ success: true })));
		vi.stubGlobal('fetch', fetchMock);

		const { event, cookies } = createEvent({ token: 'good-token' });
		const res = await verifyTurnstileRoute(event);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true });
		expect(fetchMock).toHaveBeenCalledTimes(1);
		const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
		const sent = new URLSearchParams(String(init.body));
		expect(sent.get('secret')).toBe('test-secret-key');
		expect(sent.get('response')).toBe('good-token');
		expect(sent.get('remoteip')).toBe('203.0.113.50');

		expect(cookies.set).toHaveBeenCalledTimes(1);
		const [name, value, options] = cookies.set.mock.calls[0] as [
			string,
			string,
			Record<string, unknown>
		];
		expect(name).toBe(HUMAN_COOKIE_NAME);
		expect(options).toMatchObject({
			path: '/',
			httpOnly: true,
			sameSite: 'lax',
			maxAge: 600
		});
		expect(await verifyHumanCookie(value, HUMAN_SECRET, Date.now())).toBe(true);
	});
});
