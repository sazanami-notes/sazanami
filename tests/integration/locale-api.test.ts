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

	it('未対応のロケールは 400 で Cookie を触らない', async () => {
		const cookies = makeCookies();
		const res = await postLocale(
			createEvent({ locale: 'fr' }, cookies) as unknown as Parameters<typeof postLocale>[0]
		);
		expect(res.status).toBe(400);
		expect(cookies.set).not.toHaveBeenCalled();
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
});
