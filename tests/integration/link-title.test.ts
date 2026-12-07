import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';
import { ulid } from 'ulid';
import { GET as getLinkTitle } from '../../src/routes/api/link-title/+server';

// 名前解決のプリフライトはDoHを叩くため、テストではモックする（既定は公開アドレス）
const { resolveHostAddresses } = vi.hoisted(() => ({
	resolveHostAddresses: vi.fn()
}));

vi.mock('$lib/server/dns-check', () => ({ resolveHostAddresses }));

// authモック（既存のintegrationテストと同じ方式。ルートはcreateAuth()ファクトリを呼ぶ）
const { mockAuth } = vi.hoisted(() => ({
	mockAuth: {
		api: {
			getSession: vi.fn()
		}
	}
}));

vi.mock('$lib/server/auth', () => ({
	createAuth: vi.fn(() => mockAuth)
}));

const mockSession = {
	user: {
		id: 'linkTitleTestUser',
		email: 'link-title-test@example.com',
		name: 'Link Title Test',
		emailVerified: false,
		twoFactorEnabled: false,
		createdAt: new Date(),
		updatedAt: new Date()
	},
	session: {
		id: ulid(),
		userId: 'linkTitleTestUser',
		expiresAt: new Date(Date.now() + 60 * 60 * 1000),
		createdAt: new Date(),
		updatedAt: new Date(),
		token: 'dummy-token'
	}
};

type SessionLike = typeof mockSession;

type LinkTitleBody = {
	ok: boolean;
	url?: string;
	title?: string | null;
	error?: string;
};

const createMockRequestHandlerParams = (path: string): RequestEvent => {
	const request = new Request(`http://localhost${path}`, {
		method: 'GET',
		headers: { cookie: 'better-auth.session_token=dummy' }
	});

	return {
		request,
		url: new URL(request.url),
		params: {},
		cookies: {
			get: vi.fn(),
			set: vi.fn(),
			delete: vi.fn(),
			serialize: vi.fn(),
			getAll: vi.fn()
		},
		fetch: vi.fn(),
		getClientAddress: vi.fn(() => '127.0.0.1'),
		locals: { user: null, session: null, auth: mockAuth.api },
		platform: { env: {} },
		route: { id: '/api/link-title' },
		setHeaders: vi.fn(),
		isDataRequest: false,
		isSubRequest: false
	} as unknown as RequestEvent;
};

const apiPath = (url: string): string => `/api/link-title?url=${encodeURIComponent(url)}`;

const callApi = async (
	path: string,
	session: SessionLike | null = mockSession
): Promise<{ status: number; body: LinkTitleBody }> => {
	mockAuth.api.getSession.mockResolvedValueOnce(session);
	const event = createMockRequestHandlerParams(path);
	const response = await getLinkTitle(event as Parameters<typeof getLinkTitle>[0]);
	return { status: response.status, body: (await response.json()) as LinkTitleBody };
};

/** fetchのモック用レスポンス。res.urlはリダイレクト後の最終URLとして扱われる */
const htmlResponse = (
	html: string,
	finalUrl: string,
	contentType = 'text/html; charset=utf-8'
): Response => {
	const response = new Response(html, { status: 200, headers: { 'content-type': contentType } });
	// 実環境のResponse.urlは読み取り専用だが、モックでは最終URLを明示する必要がある
	Object.defineProperty(response, 'url', { value: finalUrl });
	return response;
};

const stubFetch = (response: Response): ReturnType<typeof vi.fn> => {
	const fetchMock = vi.fn(() => Promise.resolve(response));
	vi.stubGlobal('fetch', fetchMock);
	return fetchMock;
};

beforeEach(() => {
	mockAuth.api.getSession.mockReset();
	resolveHostAddresses.mockReset();
	// 既定は公開アドレスに解決されるホスト（名前解決の検証を通す）
	resolveHostAddresses.mockResolvedValue({ ok: true, addresses: ['93.184.216.34'] });
});

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('GET /api/link-title 認証とURLバリデーション', () => {
	it('セッションが無ければ401', async () => {
		const { status, body } = await callApi(apiPath('https://example.com/'), null);
		expect(status).toBe(401);
		expect(body.ok).toBe(false);
	});

	it('urlパラメータが無ければ400 invalid_url', async () => {
		const { status, body } = await callApi('/api/link-title');
		expect(status).toBe(400);
		expect(body.ok).toBe(false);
		expect(body.error).toBe('invalid_url');
	});

	it('urlパラメータが空文字なら400 invalid_url', async () => {
		const { status, body } = await callApi('/api/link-title?url=');
		expect(status).toBe(400);
		expect(body.error).toBe('invalid_url');
	});

	it.each([
		'file:///etc/passwd',
		'javascript:alert(1)',
		'data:text/html,<title>x</title>',
		'ftp://example.com/'
	])('http/https以外のスキーム %s は400 invalid_url', async (url) => {
		const { status, body } = await callApi(apiPath(url));
		expect(status).toBe(400);
		expect(body.ok).toBe(false);
		expect(body.error).toBe('invalid_url');
	});

	it('URLとして解釈できない文字列は400 invalid_url', async () => {
		const { status, body } = await callApi(apiPath('not a url'));
		expect(status).toBe(400);
		expect(body.error).toBe('invalid_url');
	});

	it.each([
		'http://localhost/',
		'http://localhost./',
		'http://LOCALHOST/admin',
		'http://127.0.0.1/',
		'http://127.1.2.3:8080/',
		'http://10.0.0.5/',
		'http://172.16.0.1/',
		'http://172.31.255.254/',
		'http://192.168.1.1/',
		'http://169.254.169.254/latest/meta-data/',
		'http://0.0.0.0/',
		'http://[::1]/',
		'http://[::ffff:127.0.0.1]/',
		'http://[fc00::1]/',
		'http://[fd12:3456:789a::1]/',
		'http://[fe80::1]/',
		'http://router.local/',
		'http://metadata.internal/',
		'http://foo.localhost/',
		'http://224.0.0.1/',
		'http://255.255.255.255/'
	])('内部ネットワークを指すホスト %s は400 blocked_host', async (url) => {
		const { status, body } = await callApi(apiPath(url));
		expect(status).toBe(400);
		expect(body.ok).toBe(false);
		expect(body.error).toBe('blocked_host');
	});

	it('8進/16進/10進のIPv4表記でもループバックとして拒否する', async () => {
		// URL APIが 127.0.0.1 に正規化するため、文字列表記の抜け道は塞がれる
		const { status, body } = await callApi(apiPath('http://0x7f000001/'));
		expect(status).toBe(400);
		expect(body.error).toBe('blocked_host');
	});

	it.each(['http://example.com:3000/', 'https://example.com:22/', 'http://example.com:6379/'])(
		'許可外ポート %s は400 blocked_port',
		async (url) => {
			const { status, body } = await callApi(apiPath(url));
			expect(status).toBe(400);
			expect(body.ok).toBe(false);
			expect(body.error).toBe('blocked_port');
		}
	);

	it.each(['http://example.com:8080/page', 'https://example.com:8443/page'])(
		'許可ポート %s は取得できる',
		async (url) => {
			stubFetch(htmlResponse('<html><head><title>許可ポート</title></head></html>', url));
			const { status, body } = await callApi(apiPath(url));
			expect(status).toBe(200);
			expect(body.ok).toBe(true);
			expect(body.title).toBe('許可ポート');
		}
	);
});

describe('GET /api/link-title タイトル抽出', () => {
	it('og:title を <title> より優先する', async () => {
		const html = `<!doctype html>
			<html><head>
				<title>HTMLのタイトル</title>
				<meta property="og:title" content="OGのタイトル">
			</head><body></body></html>`;
		const fetchMock = stubFetch(htmlResponse(html, 'https://example.com/article'));

		const { status, body } = await callApi(apiPath('https://example.com/article'));

		expect(status).toBe(200);
		expect(body).toEqual({
			ok: true,
			url: 'https://example.com/article',
			title: 'OGのタイトル'
		});
		expect(fetchMock).toHaveBeenCalledWith(
			'https://example.com/article',
			expect.objectContaining({ redirect: 'manual' })
		);
	});

	it('og:title が content 属性より後ろにあっても取得する', async () => {
		const html = '<html><head><meta content="順序が逆のOG" property="og:title"></head></html>';
		stubFetch(htmlResponse(html, 'https://example.com/'));
		const { body } = await callApi(apiPath('https://example.com/'));
		expect(body.title).toBe('順序が逆のOG');
	});

	it('og:title が無ければ <title> を使う', async () => {
		const html = '<html><head><title>ページタイトル</title></head><body>本文</body></html>';
		stubFetch(htmlResponse(html, 'https://example.com/'));
		const { status, body } = await callApi(apiPath('https://example.com/'));
		expect(status).toBe(200);
		expect(body).toEqual({ ok: true, url: 'https://example.com/', title: 'ページタイトル' });
	});

	it('タイトルが無ければ ok:false / title:null', async () => {
		const html = '<html><head></head><body>タイトルなし</body></html>';
		stubFetch(htmlResponse(html, 'https://example.com/'));
		const { status, body } = await callApi(apiPath('https://example.com/'));
		expect(status).toBe(200);
		expect(body.ok).toBe(false);
		expect(body.url).toBe('https://example.com/');
		expect(body.title).toBeNull();
	});

	it('HTMLエンティティをデコードし空白を正規化する', async () => {
		const html =
			'<html><head><title>  A &amp; B&nbsp;&#39;s&#x27; &quot;quoted&quot; &lt;tag&gt;  </title></head></html>';
		stubFetch(htmlResponse(html, 'https://example.com/'));
		const { body } = await callApi(apiPath('https://example.com/'));
		expect(body.title).toBe('A & B \'s\' "quoted" <tag>');
	});

	it('タイトルは200文字に切り詰める', async () => {
		const longTitle = 'あ'.repeat(250);
		stubFetch(
			htmlResponse(`<html><head><title>${longTitle}</title></head></html>`, 'https://example.com/')
		);
		const { body } = await callApi(apiPath('https://example.com/'));
		expect(Array.from(body.title ?? '')).toHaveLength(200);
	});

	it('64KBを超えた部分は読み込まない', async () => {
		// タイトルタグを上限より後ろに置く（打ち切りが効いていれば見つからない）
		const padding = 'x'.repeat(70 * 1024);
		const html = `<html><head>${padding}<title>遅いタイトル</title></head></html>`;
		stubFetch(htmlResponse(html, 'https://example.com/'));
		const { status, body } = await callApi(apiPath('https://example.com/'));
		expect(status).toBe(200);
		expect(body.ok).toBe(false);
		expect(body.title).toBeNull();
	});

	it('HTML以外のContent-Typeはタイトルを取らない', async () => {
		stubFetch(htmlResponse('%PDF-1.7', 'https://example.com/doc.pdf', 'application/pdf'));
		const { status, body } = await callApi(apiPath('https://example.com/doc.pdf'));
		expect(status).toBe(200);
		expect(body.ok).toBe(false);
		expect(body.title).toBeNull();
	});
});

/** リダイレクトレスポンス（Location ヘッダー付き） */
const redirectResponse = (location: string, status = 302): Response =>
	new Response(null, { status, headers: { location } });

describe('GET /api/link-title リダイレクト', () => {
	it('302を手動で追従し、最終URLとタイトルを返す', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(redirectResponse('https://example.com/final'))
			.mockResolvedValueOnce(
				htmlResponse(
					'<html><head><title>最終ページ</title></head></html>',
					'https://example.com/final'
				)
			);
		vi.stubGlobal('fetch', fetchMock);

		const { status, body } = await callApi(apiPath('https://example.com/start'));

		expect(status).toBe(200);
		expect(body).toEqual({
			ok: true,
			url: 'https://example.com/final',
			title: '最終ページ'
		});
		expect(fetchMock).toHaveBeenCalledTimes(2);
		expect(fetchMock.mock.calls[0][0]).toBe('https://example.com/start');
		expect(fetchMock.mock.calls[1][0]).toBe('https://example.com/final');
		expect(fetchMock.mock.calls[1][1]).toEqual(expect.objectContaining({ redirect: 'manual' }));
	});

	it('相対Locationをリクエスト元URL基準で解決する', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(redirectResponse('/article/2'))
			.mockResolvedValueOnce(
				htmlResponse(
					'<html><head><title>記事2</title></head></html>',
					'https://example.com/article/2'
				)
			);
		vi.stubGlobal('fetch', fetchMock);

		const { body } = await callApi(apiPath('https://example.com/article/1'));

		expect(fetchMock.mock.calls[1][0]).toBe('https://example.com/article/2');
		expect(body.url).toBe('https://example.com/article/2');
		expect(body.title).toBe('記事2');
	});

	it.each([
		'http://192.168.1.1/admin',
		'http://localhost:8080/',
		'http://169.254.169.254/latest/meta-data/',
		'http://metadata.internal/'
	])('リダイレクト先が内部ホスト %s なら400 blocked_host（内部へは送らない）', async (location) => {
		const fetchMock = vi.fn().mockResolvedValueOnce(redirectResponse(location));
		vi.stubGlobal('fetch', fetchMock);

		const { status, body } = await callApi(apiPath('https://example.com/redirect'));

		expect(status).toBe(400);
		expect(body.ok).toBe(false);
		expect(body.error).toBe('blocked_host');
		// 初回リクエストだけ。リダイレクト先へはリクエストを送っていない
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it('リダイレクト先が許可外ポートなら400 blocked_port', async () => {
		const fetchMock = vi.fn().mockResolvedValueOnce(redirectResponse('http://example.com:3000/'));
		vi.stubGlobal('fetch', fetchMock);

		const { status, body } = await callApi(apiPath('https://example.com/redirect'));

		expect(status).toBe(400);
		expect(body.error).toBe('blocked_port');
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it('file: へのリダイレクトは400 invalid_url', async () => {
		const fetchMock = vi.fn().mockResolvedValueOnce(redirectResponse('file:///etc/passwd'));
		vi.stubGlobal('fetch', fetchMock);

		const { status, body } = await callApi(apiPath('https://example.com/redirect'));

		expect(status).toBe(400);
		expect(body.error).toBe('invalid_url');
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it('リダイレクトが上限（5回）を超えたら400 too_many_redirects', async () => {
		const fetchMock = vi.fn().mockResolvedValue(redirectResponse('https://example.com/loop'));
		vi.stubGlobal('fetch', fetchMock);

		const { status, body } = await callApi(apiPath('https://example.com/loop'));

		expect(status).toBe(400);
		expect(body.ok).toBe(false);
		expect(body.error).toBe('too_many_redirects');
		// 初回 + 5回追従 = 6リクエストで打ち切る（無限ループしない）
		expect(fetchMock).toHaveBeenCalledTimes(6);
	});

	it('取得が失敗したら502 fetch_failed', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(() => Promise.reject(new Error('network error')))
		);
		const { status, body } = await callApi(apiPath('https://example.com/'));
		expect(status).toBe(502);
		expect(body.ok).toBe(false);
		expect(body.error).toBe('fetch_failed');
	});
});

describe('GET /api/link-title 名前解決の検証（DNSリバインディング対策）', () => {
	it('内部アドレスに解決されるホストは400 blocked_hostで取得しない', async () => {
		resolveHostAddresses.mockResolvedValueOnce({ ok: false, reason: 'blocked_host' });
		const fetchMock = vi.fn();
		vi.stubGlobal('fetch', fetchMock);

		const { status, body } = await callApi(apiPath('https://rebind.example.com/'));

		expect(status).toBe(400);
		expect(body.ok).toBe(false);
		expect(body.error).toBe('blocked_host');
		// 名前解決の検証で止まるので、対象ホストへはリクエストを送らない
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('名前解決できないホストは502 resolve_failedで取得しない', async () => {
		resolveHostAddresses.mockResolvedValueOnce({ ok: false, reason: 'resolve_failed' });
		const fetchMock = vi.fn();
		vi.stubGlobal('fetch', fetchMock);

		const { status, body } = await callApi(apiPath('https://nxdomain.example.com/'));

		expect(status).toBe(502);
		expect(body.ok).toBe(false);
		expect(body.error).toBe('resolve_failed');
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('URLのホスト名で名前解決を問い合わせる（IPリテラルでも同じ）', async () => {
		stubFetch(
			htmlResponse('<html><head><title>リテラル</title></head></html>', 'https://93.184.216.34/')
		);

		await callApi(apiPath('https://93.184.216.34/'));

		expect(resolveHostAddresses).toHaveBeenCalledWith(
			'93.184.216.34',
			expect.objectContaining({ signal: expect.anything() })
		);
	});

	it('リダイレクト先のホストも検証し、内部に解決されたら取得しない', async () => {
		resolveHostAddresses
			.mockResolvedValueOnce({ ok: true, addresses: ['93.184.216.34'] })
			.mockResolvedValueOnce({ ok: false, reason: 'blocked_host' });
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(redirectResponse('https://internal.example.com/'));
		vi.stubGlobal('fetch', fetchMock);

		const { status, body } = await callApi(apiPath('https://example.com/redirect'));

		expect(status).toBe(400);
		expect(body.error).toBe('blocked_host');
		// 初回リクエストだけ。リダイレクト先へは送らない
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(resolveHostAddresses).toHaveBeenNthCalledWith(
			2,
			'internal.example.com',
			expect.objectContaining({ signal: expect.anything() })
		);
	});
});
