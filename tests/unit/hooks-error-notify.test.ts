import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { handle, handleError } from '../../src/hooks.server';
import { resetErrorNotificationRateLimit } from '$lib/server/error-notify';

const WEBHOOK_URL = 'https://discord.com/api/webhooks/1234567890/abcdef';
const ORIGINAL_ERROR_WEBHOOK_URL = process.env.ERROR_WEBHOOK_URL;

function makeEvent(url: string, method = 'GET', env: Record<string, string> = {}) {
	const tasks: Promise<unknown>[] = [];
	const event = {
		url: new URL(url),
		request: new Request(url, { method }),
		platform: {
			env,
			context: { waitUntil: (p: Promise<unknown>) => tasks.push(p) }
		},
		locals: {},
		cookies: { get: vi.fn(), set: vi.fn(), delete: vi.fn() }
	};
	return { event: event as never, tasks };
}

function stubFetch() {
	const fetchMock = vi.fn(async () => ({ ok: true, status: 204 }) as unknown as Response);
	vi.stubGlobal('fetch', fetchMock);
	return fetchMock;
}

beforeEach(() => {
	delete process.env.ERROR_WEBHOOK_URL;
	resetErrorNotificationRateLimit();
});

afterEach(() => {
	if (ORIGINAL_ERROR_WEBHOOK_URL === undefined) {
		delete process.env.ERROR_WEBHOOK_URL;
	} else {
		process.env.ERROR_WEBHOOK_URL = ORIGINAL_ERROR_WEBHOOK_URL;
	}
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('handleError', () => {
	it('500 は既定と同じ { message } を返し、Webhook に1回通知する', async () => {
		const fetchMock = stubFetch();
		const { event, tasks } = makeEvent(
			'https://sazanami-dev.kaedesato.work/api/notes?x=1',
			'POST',
			{
				ERROR_WEBHOOK_URL: WEBHOOK_URL,
				BETTER_AUTH_URL: 'https://sazanami-dev.kaedesato.work'
			}
		);

		const result = handleError({
			error: new Error('db exploded'),
			event,
			status: 500,
			message: 'Internal Error'
		});

		expect(result).toEqual({ message: 'Internal Error' });
		expect(tasks).toHaveLength(1);
		await Promise.all(tasks);
		expect(fetchMock).toHaveBeenCalledTimes(1);
		const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
		const body = JSON.parse(String(init.body)) as { content: string };
		expect(body.content).toContain('db exploded');
		expect(body.content).toContain('request: POST https://sazanami-dev.kaedesato.work/api/notes');
		expect(body.content).toContain('env: sazanami-dev.kaedesato.work');
	});

	it('404 など 5xx 未満は通知しない', async () => {
		const fetchMock = stubFetch();
		const { event, tasks } = makeEvent('https://sazanami-dev.kaedesato.work/missing', 'GET', {
			ERROR_WEBHOOK_URL: WEBHOOK_URL
		});

		const result = handleError({
			error: new Error('not found'),
			event,
			status: 404,
			message: 'Not Found'
		});

		expect(result).toEqual({ message: 'Not Found' });
		expect(tasks).toHaveLength(0);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('ERROR_WEBHOOK_URL 未設定なら no-op で例外も投げない', async () => {
		const fetchMock = stubFetch();
		const { event, tasks } = makeEvent('https://sazanami-dev.kaedesato.work/api/notes', 'GET');

		expect(() =>
			handleError({
				error: new Error('boom'),
				event,
				status: 500,
				message: 'Internal Error'
			})
		).not.toThrow();
		expect(tasks).toHaveLength(0);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('イベント情報が欠けていても例外を投げない', () => {
		const fetchMock = stubFetch();

		expect(() =>
			handleError({
				error: new Error('boom'),
				event: {} as never,
				status: 500,
				message: 'Internal Error'
			})
		).not.toThrow();
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('通知側が失敗しても handleError は例外を投げない', async () => {
		const fetchMock = vi.fn(async () => {
			throw new Error('webhook down');
		});
		vi.stubGlobal('fetch', fetchMock);
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { event, tasks } = makeEvent('https://sazanami-dev.kaedesato.work/api/notes', 'POST', {
			ERROR_WEBHOOK_URL: WEBHOOK_URL
		});

		const result = handleError({
			error: new Error('boom'),
			event,
			status: 500,
			message: 'Internal Error'
		});
		expect(result).toEqual({ message: 'Internal Error' });
		await expect(Promise.all(tasks)).resolves.toBeDefined();
		expect(errorSpy).toHaveBeenCalled();
	});
});

describe('handle（try/catch の通知）', () => {
	it('resolve が想定外エラーを投げたら通知して同じ例外を投げ直す', async () => {
		const fetchMock = stubFetch();
		const { event, tasks } = makeEvent('https://sazanami-dev.kaedesato.work/favicon.ico', 'GET', {
			ERROR_WEBHOOK_URL: WEBHOOK_URL,
			BETTER_AUTH_URL: 'https://sazanami-dev.kaedesato.work'
		});
		const boom = new Error('resolve exploded');
		const resolve = vi.fn(async () => {
			throw boom;
		});

		await expect(handle({ event, resolve } as never)).rejects.toBe(boom);
		expect(tasks).toHaveLength(1);
		await Promise.all(tasks);
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it('redirect は通知せずそのまま投げる', async () => {
		const fetchMock = stubFetch();
		const { event, tasks } = makeEvent('https://dev.sznm.f5.si/home', 'GET', {
			ERROR_WEBHOOK_URL: WEBHOOK_URL,
			BETTER_AUTH_URL: 'https://sazanami-dev.kaedesato.work'
		});
		const resolve = vi.fn(async () => new Response('ok'));

		await expect(handle({ event, resolve } as never)).rejects.toMatchObject({ status: 308 });
		expect(tasks).toHaveLength(0);
		expect(fetchMock).not.toHaveBeenCalled();
	});
});
