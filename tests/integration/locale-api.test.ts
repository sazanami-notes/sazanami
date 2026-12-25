import { describe, it, expect, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';
import { POST as postLocale } from '../../src/routes/api/locale/+server';
import { localeFromRequest } from '$lib/server/locale';
import { LOCALE_COOKIE } from '$lib/i18n';

type CookieStore = {
	get: ReturnType<typeof vi.fn>;
	set: ReturnType<typeof vi.fn>;
	delete: ReturnType<typeof vi.fn>;
	serialize: ReturnType<typeof vi.fn>;
	getAll: ReturnType<typeof vi.fn>;
};

const createEvent = (body: unknown, cookies: CookieStore = makeCookies()): RequestEvent => {
	const request = new Request('https://sazanami.kaedesato.work/api/locale', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: typeof body === 'string' ? body : JSON.stringify(body)
	});
	return {
		request,
		url: new URL(request.url),
		params: {},
		cookies,
		fetch: vi.fn(),
		getClientAddress: vi.fn(() => '127.0.0.1'),
		locals: { user: null, session: null },
		platform: { env: {} },
		route: { id: '/api/locale' },
		setHeaders: vi.fn(),
		isDataRequest: false,
		isSubRequest: false
	} as unknown as RequestEvent;
};

function makeCookies(): CookieStore {
	return {
		get: vi.fn(),
		set: vi.fn(),
		delete: vi.fn(),
		serialize: vi.fn(),
		getAll: vi.fn()
	};
}

describe('POST /api/locale', () => {
	it('en を保存して Cookie を設定する（httpOnly・path=/・1年）', async () => {
		const cookies = makeCookies();
		const res = await postLocale(
			createEvent({ locale: 'en' }, cookies) as unknown as Parameters<typeof postLocale>[0]
		);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true, locale: 'en' });

		expect(cookies.set).toHaveBeenCalledTimes(1);
		const [name, value, opts] = cookies.set.mock.calls[0];
		expect(name).toBe(LOCALE_COOKIE);
		expect(value).toBe('en');
		expect(opts).toMatchObject({
			path: '/',
			httpOnly: true,
			sameSite: 'lax',
			maxAge: 60 * 60 * 24 * 365
		});
	});

	it('ja へ戻せる', async () => {
		const cookies = makeCookies();
		const res = await postLocale(
			createEvent({ locale: 'ja' }, cookies) as unknown as Parameters<typeof postLocale>[0]
		);
		expect(res.status).toBe(200);
		expect(cookies.set.mock.calls[0][1]).toBe('ja');
	});

	it('追加した4言語（ko / zh-TW / zh-CN / es）を保存できる', async () => {
		for (const locale of ['ko', 'zh-TW', 'zh-CN', 'es']) {
			const cookies = makeCookies();
			const res = await postLocale(
				createEvent({ locale }, cookies) as unknown as Parameters<typeof postLocale>[0]
			);
			expect(res.status, locale).toBe(200);
			expect(await res.json()).toEqual({ ok: true, locale });
			expect(cookies.set.mock.calls[0][1], locale).toBe(locale);
		}
	});

	it('地域付きのタグ（ko-KR / zh-Hant / es-MX）も正規化して保存する', async () => {
		const cases: [string, string][] = [
			['ko-KR', 'ko'],
			['zh-Hant-TW', 'zh-TW'],
			['zh-Hans', 'zh-CN'],
			['es-MX', 'es']
		];
		for (const [input, expected] of cases) {
			const cookies = makeCookies();
			const res = await postLocale(
				createEvent({ locale: input }, cookies) as unknown as Parameters<typeof postLocale>[0]
			);
			expect(res.status, input).toBe(200);
			expect(await res.json()).toEqual({ ok: true, locale: expected });
			expect(cookies.set.mock.calls[0][1], input).toBe(expected);
		}
	});

	it('未対応のロケールは 400 で Cookie を触らない', async () => {
		for (const locale of ['fr', 'de', 'xx']) {
			const cookies = makeCookies();
			const res = await postLocale(
				createEvent({ locale }, cookies) as unknown as Parameters<typeof postLocale>[0]
			);
			expect(res.status, locale).toBe(400);
			expect(cookies.set, locale).not.toHaveBeenCalled();
		}
	});

	it('壊れた JSON は 400', async () => {
		const cookies = makeCookies();
		const res = await postLocale(
			createEvent('{not json', cookies) as unknown as Parameters<typeof postLocale>[0]
		);
		expect(res.status).toBe(400);
		expect(cookies.set).not.toHaveBeenCalled();
	});
});

describe('localeFromRequest', () => {
	it('Cookie を最優先する', () => {
		const cookies = { get: vi.fn(() => 'en') } as unknown as Parameters<
			typeof localeFromRequest
		>[0];
		expect(localeFromRequest(cookies, 'ja-JP,ja;q=0.9')).toBe('en');
	});

	it('Cookie が無ければ Accept-Language から推定し、無ければ ja', () => {
		const empty = { get: vi.fn(() => undefined) } as unknown as Parameters<
			typeof localeFromRequest
		>[0];
		expect(localeFromRequest(empty, 'en-US,en;q=0.9')).toBe('en');
		expect(localeFromRequest(empty, 'fr-FR,fr;q=0.9')).toBe('ja');
		expect(localeFromRequest(empty, null)).toBe('ja');
	});

	it('新4言語の Cookie / Accept-Language も解決する', () => {
		const cookie = (value: string) =>
			({ get: vi.fn(() => value) }) as unknown as Parameters<typeof localeFromRequest>[0];
		const empty = { get: vi.fn(() => undefined) } as unknown as Parameters<
			typeof localeFromRequest
		>[0];

		expect(localeFromRequest(cookie('ko'), 'en-US')).toBe('ko');
		expect(localeFromRequest(cookie('zh-TW'), 'ja-JP')).toBe('zh-TW');
		expect(localeFromRequest(cookie('zh-CN'), 'ja-JP')).toBe('zh-CN');
		expect(localeFromRequest(cookie('es'), 'ja-JP')).toBe('es');

		expect(localeFromRequest(empty, 'ko-KR,ko;q=0.9,en;q=0.8')).toBe('ko');
		expect(localeFromRequest(empty, 'zh-TW,zh;q=0.9,en;q=0.8')).toBe('zh-TW');
		expect(localeFromRequest(empty, 'zh-CN,zh;q=0.9,en;q=0.8')).toBe('zh-CN');
		expect(localeFromRequest(empty, 'es-ES,es;q=0.9,en;q=0.8')).toBe('es');
	});
});
