import { describe, expect, it, vi } from 'vitest';
import {
	HUMAN_COOKIE_NAME,
	TURNSTILE_VERIFY_URL,
	clientIpFromHeaders,
	createHumanCookieValue,
	getTurnstileSiteKey,
	humanCookieSecretFrom,
	isTurnstileConfigured,
	readCookie,
	verifyHumanCookie,
	verifyTurnstileGate,
	verifyTurnstileToken
} from '$lib/server/turnstile';

const SECRET = 'test-cookie-secret';
const NOW_MS = 1_700_000_000_000;

describe('isTurnstileConfigured / getTurnstileSiteKey', () => {
	it('SITE_KEY と SECRET_KEY の両方がある時だけ有効', () => {
		expect(
			isTurnstileConfigured({ TURNSTILE_SITE_KEY: 'site', TURNSTILE_SECRET_KEY: 'secret' })
		).toBe(true);
		expect(
			getTurnstileSiteKey({ TURNSTILE_SITE_KEY: 'site', TURNSTILE_SECRET_KEY: 'secret' })
		).toBe('site');
	});

	it('片方だけ・未設定・空文字は無効（no-op）', () => {
		expect(isTurnstileConfigured({})).toBe(false);
		expect(isTurnstileConfigured(undefined)).toBe(false);
		expect(isTurnstileConfigured({ TURNSTILE_SITE_KEY: 'site' })).toBe(false);
		expect(isTurnstileConfigured({ TURNSTILE_SECRET_KEY: 'secret' })).toBe(false);
		expect(
			isTurnstileConfigured({ TURNSTILE_SITE_KEY: '  ', TURNSTILE_SECRET_KEY: 'secret' })
		).toBe(false);
		expect(getTurnstileSiteKey({ TURNSTILE_SITE_KEY: 'site' })).toBeNull();
	});
});

describe('humanCookieSecretFrom', () => {
	it('BETTER_AUTH_SECRET から用途分離した署名鍵を導出する', () => {
		const derived = humanCookieSecretFrom('auth-secret');
		expect(derived).toBe('sazanami-human-verification:auth-secret');
		expect(humanCookieSecretFrom('')).toBeNull();
		expect(humanCookieSecretFrom('   ')).toBeNull();
		expect(humanCookieSecretFrom(undefined)).toBeNull();
	});
});

describe('HMAC 署名付き人間確認Cookie', () => {
	it('発行した Cookie は同じ鍵・期限内で有効', async () => {
		const value = await createHumanCookieValue(SECRET, NOW_MS, 600);
		expect(value.startsWith('v1.')).toBe(true);
		expect(await verifyHumanCookie(value, SECRET, NOW_MS)).toBe(true);
		expect(await verifyHumanCookie(value, SECRET, NOW_MS + 599_000)).toBe(true);
	});

	it('有効期限ちょうど・超過で無効', async () => {
		const value = await createHumanCookieValue(SECRET, NOW_MS, 600);
		expect(await verifyHumanCookie(value, SECRET, NOW_MS + 600_000)).toBe(false);
		expect(await verifyHumanCookie(value, SECRET, NOW_MS + 600_001)).toBe(false);
	});

	it('鍵が違う・署名が改ざんされている場合は無効', async () => {
		const value = await createHumanCookieValue(SECRET, NOW_MS, 600);
		expect(await verifyHumanCookie(value, 'other-secret', NOW_MS)).toBe(false);
		const parts = value.split('.');
		const tamperedExp = `${parts[0]}.${Number(parts[1]) + 3600}.${parts[2]}`;
		expect(await verifyHumanCookie(tamperedExp, SECRET, NOW_MS)).toBe(false);
		const tamperedSig = `${parts[0]}.${parts[1]}.${parts[2].slice(0, -1)}A`;
		expect(await verifyHumanCookie(tamperedSig, SECRET, NOW_MS)).toBe(false);
	});

	it('形式不正・空・鍵未設定は無効', async () => {
		for (const value of [
			null,
			undefined,
			'',
			'garbage',
			'v1.123',
			'v1.abc.signature',
			'v2.1700000600.signature',
			'v1.1700000600.'
		]) {
			expect(await verifyHumanCookie(value, SECRET, NOW_MS)).toBe(false);
		}
		const value = await createHumanCookieValue(SECRET, NOW_MS, 600);
		expect(await verifyHumanCookie(value, '', NOW_MS)).toBe(false);
		expect(await verifyHumanCookie(value, null, NOW_MS)).toBe(false);
	});

	it('鍵が空文字なら発行しない', async () => {
		await expect(createHumanCookieValue('', NOW_MS)).rejects.toThrow();
	});
});

describe('readCookie', () => {
	it('複数 Cookie から指定名の値を取り出す', () => {
		const headers = new Headers({
			cookie: 'a=1; sznm_human=v1.123.sig; other=hello%20world'
		});
		expect(readCookie(headers, HUMAN_COOKIE_NAME)).toBe('v1.123.sig');
		expect(readCookie(headers, 'other')).toBe('hello world');
		expect(readCookie(headers, 'missing')).toBeNull();
		expect(readCookie(null, HUMAN_COOKIE_NAME)).toBeNull();
		expect(readCookie(new Headers(), HUMAN_COOKIE_NAME)).toBeNull();
	});
});

describe('verifyTurnstileGate', () => {
	const configuredEnv = { TURNSTILE_SITE_KEY: 'site', TURNSTILE_SECRET_KEY: 'secret' };

	it('Turnstile 未設定なら Cookie 無しでも素通り（no-op）', async () => {
		expect(
			await verifyTurnstileGate({ env: {}, headers: new Headers(), secret: SECRET, nowMs: NOW_MS })
		).toBe(true);
		expect(
			await verifyTurnstileGate({
				env: undefined,
				headers: null,
				secret: undefined,
				nowMs: NOW_MS
			})
		).toBe(true);
	});

	it('設定時は有効な Cookie が必要（無し・不正は拒否）', async () => {
		expect(
			await verifyTurnstileGate({
				env: configuredEnv,
				headers: new Headers(),
				secret: SECRET,
				nowMs: NOW_MS
			})
		).toBe(false);
		expect(
			await verifyTurnstileGate({
				env: configuredEnv,
				headers: new Headers({ cookie: `${HUMAN_COOKIE_NAME}=v1.1.bad` }),
				secret: SECRET,
				nowMs: NOW_MS
			})
		).toBe(false);
	});

	it('設定時でも有効な Cookie なら通す', async () => {
		const value = await createHumanCookieValue(SECRET, NOW_MS, 600);
		const headers = new Headers({ cookie: `${HUMAN_COOKIE_NAME}=${value}` });
		expect(
			await verifyTurnstileGate({
				env: configuredEnv,
				headers,
				secret: SECRET,
				nowMs: NOW_MS
			})
		).toBe(true);
		// 秘密鍵が無いと Cookie を検証できないため拒否（fail-closed）
		expect(
			await verifyTurnstileGate({
				env: configuredEnv,
				headers,
				secret: undefined,
				nowMs: NOW_MS
			})
		).toBe(false);
	});
});

describe('verifyTurnstileToken', () => {
	it('siteverify に secret / response / remoteip を POST し、success=true で true', async () => {
		const fetchImpl = vi.fn(async () => {
			return new Response(JSON.stringify({ success: true }), { status: 200 });
		});
		const ok = await verifyTurnstileToken('token-123', 'secret-key', '203.0.113.5', {
			fetchImpl: fetchImpl as unknown as typeof fetch
		});
		expect(ok).toBe(true);
		expect(fetchImpl).toHaveBeenCalledTimes(1);
		const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe(TURNSTILE_VERIFY_URL);
		expect(init.method).toBe('POST');
		expect((init.headers as Record<string, string>)['content-type']).toBe(
			'application/x-www-form-urlencoded'
		);
		const body = new URLSearchParams(String(init.body));
		expect(body.get('secret')).toBe('secret-key');
		expect(body.get('response')).toBe('token-123');
		expect(body.get('remoteip')).toBe('203.0.113.5');
		expect(init.signal).toBeInstanceOf(AbortSignal);
	});

	it('remoteip が無ければ送らない', async () => {
		const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ success: true })));
		await verifyTurnstileToken('token-123', 'secret-key', null, {
			fetchImpl: fetchImpl as unknown as typeof fetch
		});
		const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
		expect(new URLSearchParams(String(init.body)).has('remoteip')).toBe(false);
	});

	it('success=false・非2xx・ネットワーク例外は false', async () => {
		const falseFetch = vi.fn(async () => new Response(JSON.stringify({ success: false })));
		expect(
			await verifyTurnstileToken('t', 's', undefined, {
				fetchImpl: falseFetch as unknown as typeof fetch
			})
		).toBe(false);

		const errorStatus = vi.fn(async () => new Response('error', { status: 500 }));
		expect(
			await verifyTurnstileToken('t', 's', undefined, {
				fetchImpl: errorStatus as unknown as typeof fetch
			})
		).toBe(false);

		const throws = vi.fn(async () => {
			throw new Error('network down');
		});
		expect(
			await verifyTurnstileToken('t', 's', undefined, {
				fetchImpl: throws as unknown as typeof fetch
			})
		).toBe(false);

		const badJson = vi.fn(async () => new Response('not json', { status: 200 }));
		expect(
			await verifyTurnstileToken('t', 's', undefined, {
				fetchImpl: badJson as unknown as typeof fetch
			})
		).toBe(false);
	});

	it('5秒タイムアウト相当（abort）で false', async () => {
		const hangingFetch = vi.fn(
			(_url: string, init?: RequestInit) =>
				new Promise<Response>((_resolve, reject) => {
					init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
				})
		);
		const ok = await verifyTurnstileToken('t', 's', undefined, {
			fetchImpl: hangingFetch as unknown as typeof fetch,
			timeoutMs: 10
		});
		expect(ok).toBe(false);
	});

	it('トークン・シークレットが空、またはトークンが長すぎる場合は fetch せず false', async () => {
		const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ success: true })));
		const f = fetchImpl as unknown as typeof fetch;
		expect(await verifyTurnstileToken('', 's', undefined, { fetchImpl: f })).toBe(false);
		expect(await verifyTurnstileToken('t', '', undefined, { fetchImpl: f })).toBe(false);
		expect(await verifyTurnstileToken('x'.repeat(5000), 's', undefined, { fetchImpl: f })).toBe(
			false
		);
		expect(fetchImpl).not.toHaveBeenCalled();
	});
});

describe('clientIpFromHeaders', () => {
	it('cf-connecting-ip を優先し、無ければ x-forwarded-for の先頭', () => {
		expect(
			clientIpFromHeaders(
				new Headers({ 'cf-connecting-ip': '198.51.100.7', 'x-forwarded-for': '10.0.0.1' })
			)
		).toBe('198.51.100.7');
		expect(clientIpFromHeaders(new Headers({ 'x-forwarded-for': '10.0.0.1, 10.0.0.2' }))).toBe(
			'10.0.0.1'
		);
		expect(clientIpFromHeaders(new Headers())).toBeNull();
	});
});
