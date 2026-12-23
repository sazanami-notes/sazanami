import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
	ERROR_CONTENT_MAX_LENGTH,
	ERROR_RATE_LIMIT_WINDOW_MS,
	ERROR_STACK_MAX_LINES,
	buildErrorPayload,
	computeErrorFingerprint,
	extractErrorDetails,
	isAllowedErrorWebhookUrl,
	maskSecrets,
	notifyServerError,
	resetErrorNotificationRateLimit,
	sanitizePath,
	shouldNotifyError
} from '$lib/server/error-notify';

const WEBHOOK_URL = 'https://discord.com/api/webhooks/1234567890/abcdef';
const ORIGINAL_ERROR_WEBHOOK_URL = process.env.ERROR_WEBHOOK_URL;

function platformWith(env: Record<string, string> = {}) {
	const tasks: Promise<unknown>[] = [];
	const platform = {
		env,
		context: { waitUntil: (p: Promise<unknown>) => tasks.push(p) }
	} as unknown as App.Platform;
	return { platform, tasks };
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

describe('buildErrorPayload（純粋関数）', () => {
	it('エラー名・メッセージ・method・path・env を content に載せる', () => {
		const payload = buildErrorPayload({
			name: 'TypeError',
			message: 'Cannot read properties of undefined',
			stack:
				'TypeError: Cannot read properties of undefined\n    at handler (/src/routes/api/notes/+server.ts:10:5)',
			path: '/api/notes',
			method: 'post',
			env: 'sazanami-dev.kaedesato.work'
		});

		expect(payload.content).toContain('Sazanami サーバーエラー');
		expect(payload.content).toContain('env: sazanami-dev.kaedesato.work');
		expect(payload.content).toContain('request: POST /api/notes');
		expect(payload.content).toContain('error: TypeError: Cannot read properties of undefined');
		expect(payload.content).toContain('at handler (/src/routes/api/notes/+server.ts:10:5)');
		expect(payload.content.length).toBeLessThanOrEqual(ERROR_CONTENT_MAX_LENGTH);
	});

	it('スタックは先頭数行だけにして省略行数を示す', () => {
		const stack = Array.from({ length: 20 }, (_, i) => `    at frame${i} (/src/x.ts:${i}:1)`).join(
			'\n'
		);
		const payload = buildErrorPayload({ name: 'Error', message: 'boom', stack, path: '/x' });

		expect(payload.content).toContain('at frame0');
		expect(payload.content).toContain(`at frame${ERROR_STACK_MAX_LINES - 1}`);
		expect(payload.content).not.toContain(`at frame${ERROR_STACK_MAX_LINES}`);
		expect(payload.content).toContain(`以下 ${20 - ERROR_STACK_MAX_LINES} 行省略`);
	});

	it('極端に長い入力でも content は 2000 字以内に収まる', () => {
		const payload = buildErrorPayload({
			name: 'E'.repeat(1000),
			message: 'M'.repeat(5000),
			stack: Array.from({ length: 100 }, (_, i) => `    at f${i} ${'x'.repeat(200)}`).join('\n'),
			path: `/api/${'p'.repeat(5000)}?secret=1`,
			method: 'DELETE',
			env: 'e'.repeat(1000)
		});

		expect(payload.content.length).toBeLessThanOrEqual(ERROR_CONTENT_MAX_LENGTH);
		expect(payload.content).toContain('…');
	});

	it('スタックが無ければコードブロックを付けない', () => {
		const payload = buildErrorPayload({ name: 'Error', message: 'boom', path: '/x' });
		expect(payload.content).not.toContain('```');
	});

	it('path は origin + pathname のみでクエリを落とす', () => {
		const payload = buildErrorPayload({
			name: 'Error',
			message: 'boom',
			path: 'https://sazanami.test/api/notes?token=abc123'
		});
		expect(payload.content).toContain('request: GET https://sazanami.test/api/notes');
		expect(payload.content).not.toContain('token=abc123');
	});

	it('@everyone / @here はメンションとして効かないよう無効化する', () => {
		const payload = buildErrorPayload({
			name: 'Error',
			message: '@everyone と @here が本文にある'
		});
		expect(payload.content).not.toMatch(/@everyone\b/);
		expect(payload.content).not.toMatch(/@here\b/);
		expect(payload.content).toContain('@\u200beveryone');
	});
});

describe('maskSecrets（秘匿情報の除去）', () => {
	it('Cookie / Set-Cookie / Authorization ヘッダー行をマスクする', () => {
		const input =
			'headers: {\nCookie: sznm_session=abc123; other=xyz\nAuthorization: Token secret-value\nSet-Cookie: sid=999\n}';
		const masked = maskSecrets(input);
		expect(masked).not.toContain('abc123');
		expect(masked).not.toContain('secret-value');
		expect(masked).not.toContain('sid=999');
		expect(masked).toContain('Cookie: ***');
		expect(masked).toContain('Authorization: ***');
		expect(masked).toContain('Set-Cookie: ***');
	});

	it('Bearer トークンをマスクする', () => {
		const masked = maskSecrets('failed with Bearer eyJhbGciOiJIUzI1NiJ9.abc.def-123');
		expect(masked).not.toContain('eyJhbGciOiJIUzI1NiJ9');
		expect(masked).toContain('Bearer ***');
	});

	it('sk_ / sznm_ トークンをマスクする', () => {
		const masked = maskSecrets('key=sk_live_ABCdef123 call with sznm_0123456789ABCDEF');
		expect(masked).not.toContain('sk_live_ABCdef123');
		expect(masked).not.toContain('sznm_0123456789ABCDEF');
		expect(masked).toContain('sk_***');
		expect(masked).toContain('sznm_***');
	});

	it('メールアドレスをマスクする', () => {
		const masked = maskSecrets('user alice.sato+test@example.co.jp failed');
		expect(masked).not.toContain('alice.sato');
		expect(masked).not.toContain('example.co.jp');
		expect(masked).toContain('***@***');
	});

	it('URL のクエリ文字列を落とす', () => {
		const masked = maskSecrets('GET https://sazanami.test/api/notes?token=secret123&x=1 failed');
		expect(masked).not.toContain('token=secret123');
		expect(masked).not.toContain('?');
		expect(masked).toContain('https://sazanami.test/api/notes');
	});

	it('クエリ風の token= / access_token= パラメータもマスクする', () => {
		const masked = maskSecrets('path?access_token=abc&x=1 token=mytoken');
		expect(masked).not.toContain('abc');
		expect(masked).not.toContain('mytoken');
		expect(masked).toContain('access_token=***');
		expect(masked).toContain('token=***');
	});

	it('通常の英語テキストは壊さない', () => {
		const masked = maskSecrets('Cannot read properties of undefined (reading id)');
		expect(masked).toBe('Cannot read properties of undefined (reading id)');
	});
});

describe('sanitizePath', () => {
	it('絶対URLは origin + pathname だけにする', () => {
		expect(sanitizePath('https://sazanami.test/api/notes?id=1#top')).toBe(
			'https://sazanami.test/api/notes'
		);
		expect(sanitizePath('https://user:pass@discord.com/hook?x=1')).toBe('https://discord.com/hook');
	});

	it('相対パスはクエリ・ハッシュを落とす', () => {
		expect(sanitizePath('/home/note/abc?x=1#frag')).toBe('/home/note/abc');
		expect(sanitizePath('/login')).toBe('/login');
	});

	it('空・未指定は null', () => {
		expect(sanitizePath(null)).toBeNull();
		expect(sanitizePath(undefined)).toBeNull();
		expect(sanitizePath('')).toBeNull();
		expect(sanitizePath('   ')).toBeNull();
	});
});

describe('computeErrorFingerprint', () => {
	it('同じ name+message+path は同じハッシュ', () => {
		const a = computeErrorFingerprint({ name: 'Error', message: 'boom', path: '/api/notes' });
		const b = computeErrorFingerprint({
			name: 'Error',
			message: 'boom',
			path: '/api/notes?token=abc'
		});
		expect(a).toBe(b);
	});

	it('message や path が違えば別ハッシュ', () => {
		const base = computeErrorFingerprint({ name: 'Error', message: 'boom', path: '/api/notes' });
		expect(
			computeErrorFingerprint({ name: 'Error', message: 'other', path: '/api/notes' })
		).not.toBe(base);
		expect(
			computeErrorFingerprint({ name: 'Error', message: 'boom', path: '/api/other' })
		).not.toBe(base);
	});
});

describe('shouldNotifyError（レート制限）', () => {
	it('同一エラーは 10 分に 1 回だけ通す', () => {
		const t0 = 1_000_000;
		expect(shouldNotifyError('fp1', t0)).toBe(true);
		expect(shouldNotifyError('fp1', t0 + 1)).toBe(false);
		expect(shouldNotifyError('fp1', t0 + ERROR_RATE_LIMIT_WINDOW_MS - 1)).toBe(false);
		expect(shouldNotifyError('fp1', t0 + ERROR_RATE_LIMIT_WINDOW_MS)).toBe(true);
	});

	it('別のエラーは同じ時刻でも通す', () => {
		const t0 = 2_000_000;
		expect(shouldNotifyError('fp1', t0)).toBe(true);
		expect(shouldNotifyError('fp2', t0)).toBe(true);
	});

	it('reset で状態を消せる', () => {
		expect(shouldNotifyError('fp1')).toBe(true);
		expect(shouldNotifyError('fp1')).toBe(false);
		resetErrorNotificationRateLimit();
		expect(shouldNotifyError('fp1')).toBe(true);
	});
});

describe('isAllowedErrorWebhookUrl（SSRF対策）', () => {
	it('https の Discord ホストは許可する', () => {
		for (const host of ['discord.com', 'discordapp.com', 'ptb.discord.com', 'canary.discord.com']) {
			expect(isAllowedErrorWebhookUrl(`https://${host}/api/webhooks/1/x`)).toBe(true);
		}
	});

	it('http・別ホスト・偽ホスト・認証情報付きは拒否する', () => {
		expect(isAllowedErrorWebhookUrl('http://discord.com/api/webhooks/1/x')).toBe(false);
		expect(isAllowedErrorWebhookUrl('https://evil.example.com/api/webhooks/1/x')).toBe(false);
		expect(isAllowedErrorWebhookUrl('https://discord.com.evil.example/api/webhooks/1/x')).toBe(
			false
		);
		expect(isAllowedErrorWebhookUrl('https://user:pass@discord.com/api/webhooks/1/x')).toBe(false);
		expect(isAllowedErrorWebhookUrl('https://127.0.0.1/api/webhooks/1/x')).toBe(false);
		expect(isAllowedErrorWebhookUrl('not a url')).toBe(false);
		expect(isAllowedErrorWebhookUrl('')).toBe(false);
		expect(isAllowedErrorWebhookUrl(null)).toBe(false);
	});
});

describe('extractErrorDetails', () => {
	it('Error インスタンスから name / message / stack を取り出す', () => {
		const error = new TypeError('boom');
		const details = extractErrorDetails(error);
		expect(details.name).toBe('TypeError');
		expect(details.message).toBe('boom');
		expect(details.stack).toContain('boom');
	});

	it('文字列・オブジェクト・null でも例外を投げない', () => {
		expect(extractErrorDetails('plain')).toEqual({ name: 'Error', message: 'plain', stack: null });
		expect(extractErrorDetails({ message: 'obj' })).toEqual({
			name: 'UnknownError',
			message: 'obj',
			stack: null
		});
		expect(extractErrorDetails(null).name).toBe('UnknownError');
		expect(extractErrorDetails(undefined).message).toBe('undefined');
	});
});

describe('notifyServerError', () => {
	it('ERROR_WEBHOOK_URL 未設定なら完全な no-op（fetch も waitUntil も呼ばない）', () => {
		const fetchMock = vi.fn();
		vi.stubGlobal('fetch', fetchMock);
		const { platform, tasks } = platformWith();

		notifyServerError(platform, new Error('boom'), { path: '/api/notes', method: 'POST' });

		expect(tasks).toHaveLength(0);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('許可外の URL が設定されていたら送信せず console.error のみ', () => {
		const fetchMock = vi.fn();
		vi.stubGlobal('fetch', fetchMock);
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { platform, tasks } = platformWith({
			ERROR_WEBHOOK_URL: 'https://evil.example.com/hook'
		});

		notifyServerError(platform, new Error('boom'), { path: '/api/notes' });

		expect(tasks).toHaveLength(0);
		expect(fetchMock).not.toHaveBeenCalled();
		expect(errorSpy).toHaveBeenCalled();
	});

	it('waitUntil に載せて送信し、秘匿情報を除いた本文を送る', async () => {
		const fetchMock = vi.fn(async () => ({ ok: true, status: 204 }) as unknown as Response);
		vi.stubGlobal('fetch', fetchMock);
		const { platform, tasks } = platformWith({ ERROR_WEBHOOK_URL: WEBHOOK_URL });

		const error = new Error('failed for alice@example.com with sk_SECRET123');
		notifyServerError(platform, error, {
			path: 'https://sazanami.test/api/notes?token=abc123',
			method: 'post',
			env: 'sazanami-dev.kaedesato.work'
		});

		expect(tasks).toHaveLength(1);
		await Promise.all(tasks);
		expect(fetchMock).toHaveBeenCalledTimes(1);

		const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe(WEBHOOK_URL);
		expect(init.method).toBe('POST');
		const body = JSON.parse(String(init.body)) as { content: string };
		expect(body.content.length).toBeLessThanOrEqual(ERROR_CONTENT_MAX_LENGTH);
		expect(body.content).toContain('request: POST https://sazanami.test/api/notes');
		expect(body.content).toContain('env: sazanami-dev.kaedesato.work');
		expect(body.content).not.toContain('alice@example.com');
		expect(body.content).not.toContain('sk_SECRET123');
		expect(body.content).not.toContain('token=abc123');
		expect(body.content).toContain('***@***');
		expect(body.content).toContain('sk_***');
	});

	it('同一エラーは 10 分に 1 回しか送らない・別エラーは送る', async () => {
		const fetchMock = vi.fn(async () => ({ ok: true, status: 204 }) as unknown as Response);
		vi.stubGlobal('fetch', fetchMock);
		const { platform, tasks } = platformWith({ ERROR_WEBHOOK_URL: WEBHOOK_URL });

		const context = { path: '/api/notes', method: 'GET', env: 'dev' };
		notifyServerError(platform, new Error('same failure'), context);
		notifyServerError(platform, new Error('same failure'), context);
		notifyServerError(platform, new Error('different failure'), context);

		expect(tasks).toHaveLength(2);
		await Promise.all(tasks);
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});

	it('fetch が失敗しても例外を投げない（console.error のみ）', async () => {
		const fetchMock = vi.fn(async () => {
			throw new Error('network down');
		});
		vi.stubGlobal('fetch', fetchMock);
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { platform, tasks } = platformWith({ ERROR_WEBHOOK_URL: WEBHOOK_URL });

		expect(() =>
			notifyServerError(platform, new Error('boom'), { path: '/api/notes' })
		).not.toThrow();
		await expect(Promise.all(tasks)).resolves.toBeDefined();
		expect(errorSpy).toHaveBeenCalled();
	});

	it('waitUntil が無い環境でも投げっぱなしで送る（fetch 自体は実行される）', async () => {
		const fetchMock = vi.fn(async () => ({ ok: true, status: 204 }) as unknown as Response);
		vi.stubGlobal('fetch', fetchMock);
		const platform = { env: { ERROR_WEBHOOK_URL: WEBHOOK_URL } } as unknown as App.Platform;

		expect(() => notifyServerError(platform, new Error('boom'))).not.toThrow();
		await Promise.resolve();
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});
});
