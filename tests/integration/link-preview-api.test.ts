import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';
import { ulid } from 'ulid';
import { eq } from 'drizzle-orm';

import { GET as getLinkPreview } from '../../src/routes/api/link-preview/+server';
import { db } from '$lib/server/db';
import { linkPreviews, user as userSchema } from '$lib/server/db/schema';

// 名前解決のプリフライトはDoHを叩くため、テストではモックする（既定は公開アドレス）
const { resolveHostAddresses } = vi.hoisted(() => ({
	resolveHostAddresses: vi.fn()
}));

vi.mock('$lib/server/dns-check', () => ({ resolveHostAddresses }));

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

const USER_ID = 'linkPreviewTestUser';

const mockSession = {
	user: {
		id: USER_ID,
		email: 'link-preview-test@example.com',
		name: 'Link Preview Test',
		emailVerified: false,
		twoFactorEnabled: false,
		createdAt: new Date(),
		updatedAt: new Date()
	},
	session: {
		id: ulid(),
		userId: USER_ID,
		expiresAt: new Date(Date.now() + 60 * 60 * 1000),
		createdAt: new Date(),
		updatedAt: new Date(),
		token: 'dummy-token'
	}
};

type LinkPreviewBody = {
	ok: boolean;
	cached?: boolean;
	error?: string;
	preview?: {
		url: string;
		title: string | null;
		description: string | null;
		imageUrl: string | null;
		siteName: string | null;
		fetchedAt: number;
	};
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
		route: { id: '/api/link-preview' },
		setHeaders: vi.fn(),
		isDataRequest: false,
		isSubRequest: false
	} as unknown as RequestEvent;
};

const apiPath = (url: string): string => `/api/link-preview?url=${encodeURIComponent(url)}`;

const callApi = async (
	path: string,
	session: typeof mockSession | null = mockSession
): Promise<{ status: number; body: LinkPreviewBody }> => {
	mockAuth.api.getSession.mockResolvedValueOnce(session);
	const event = createMockRequestHandlerParams(path);
	const response = await getLinkPreview(event as Parameters<typeof getLinkPreview>[0]);
	return { status: response.status, body: (await response.json()) as LinkPreviewBody };
};

const htmlResponse = (html: string, finalUrl: string, contentType = 'text/html; charset=utf-8') => {
	const response = new Response(html, { status: 200, headers: { 'content-type': contentType } });
	Object.defineProperty(response, 'url', { value: finalUrl });
	return response;
};

const stubFetch = (response: Response | Error) => {
	const fetchMock = vi.fn(() =>
		response instanceof Error ? Promise.reject(response) : Promise.resolve(response)
	);
	vi.stubGlobal('fetch', fetchMock);
	return fetchMock;
};

const OGP_HTML = `<!doctype html>
	<html><head>
		<title>HTMLのタイトル</title>
		<meta property="og:title" content="OGのタイトル">
		<meta property="og:description" content="OGの説明">
		<meta property="og:site_name" content="Example Site">
		<meta property="og:image" content="https://cdn.example.com/og.png">
	</head><body></body></html>`;

beforeAll(async () => {
	await db.insert(userSchema).values({
		id: USER_ID,
		name: 'link-preview-test',
		email: 'link-preview-test@example.com',
		emailVerified: true
	});
});

afterAll(async () => {
	await db.delete(linkPreviews).where(eq(linkPreviews.userId, USER_ID));
	await db.delete(userSchema).where(eq(userSchema.id, USER_ID));
});

beforeEach(async () => {
	await db.delete(linkPreviews).where(eq(linkPreviews.userId, USER_ID));
	mockAuth.api.getSession.mockReset();
	resolveHostAddresses.mockReset();
	resolveHostAddresses.mockResolvedValue({ ok: true, addresses: ['93.184.216.34'] });
});

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('GET /api/link-preview 認証とURL検証', () => {
	it('セッションが無ければ401', async () => {
		const { status, body } = await callApi(apiPath('https://example.com/'), null);
		expect(status).toBe(401);
		expect(body.ok).toBe(false);
	});

	it('urlパラメータが無ければ400 invalid_url', async () => {
		const { status, body } = await callApi('/api/link-preview');
		expect(status).toBe(400);
		expect(body.error).toBe('invalid_url');
	});

	it.each([
		'file:///etc/passwd',
		'javascript:alert(1)',
		'data:text/html,<title>x</title>',
		'ftp://example.com/',
		'not a url'
	])('http/https以外のURL %s は400 invalid_url（取得しない）', async (url) => {
		const fetchMock = stubFetch(htmlResponse(OGP_HTML, 'https://example.com/'));

		const { status, body } = await callApi(apiPath(url));

		expect(status).toBe(400);
		expect(body.ok).toBe(false);
		expect(body.error).toBe('invalid_url');
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it.each([
		'http://localhost/',
		'http://127.0.0.1/',
		'http://10.0.0.5/',
		'http://192.168.1.1/',
		'http://169.254.169.254/latest/meta-data/',
		'http://[::1]/',
		'http://router.local/'
	])('内部ネットワーク %s は400 blocked_host（取得しない）', async (url) => {
		const fetchMock = stubFetch(htmlResponse(OGP_HTML, 'https://example.com/'));

		const { status, body } = await callApi(apiPath(url));

		expect(status).toBe(400);
		expect(body.error).toBe('blocked_host');
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('内部アドレスに解決されるホストは取得しない（DNSリバインディング対策）', async () => {
		resolveHostAddresses.mockResolvedValueOnce({ ok: false, reason: 'blocked_host' });
		const fetchMock = stubFetch(htmlResponse(OGP_HTML, 'https://rebind.example.com/'));

		const { status, body } = await callApi(apiPath('https://rebind.example.com/'));

		expect(status).toBe(400);
		expect(body.error).toBe('blocked_host');
		expect(fetchMock).not.toHaveBeenCalled();
	});
});

describe('GET /api/link-preview OGP取得とキャッシュ', () => {
	it('OGPを優先して返し、link_previews に保存する', async () => {
		stubFetch(htmlResponse(OGP_HTML, 'https://example.com/article'));

		const { status, body } = await callApi(apiPath('https://example.com/article'));

		expect(status).toBe(200);
		expect(body.ok).toBe(true);
		expect(body.cached).toBe(false);
		expect(body.preview).toMatchObject({
			url: 'https://example.com/article',
			title: 'OGのタイトル',
			description: 'OGの説明',
			imageUrl: 'https://cdn.example.com/og.png',
			siteName: 'Example Site'
		});

		const rows = await db.select().from(linkPreviews).where(eq(linkPreviews.userId, USER_ID));
		expect(rows).toHaveLength(1);
		expect(rows[0].title).toBe('OGのタイトル');
		expect(rows[0].url).toBe('https://example.com/article');
	});

	it('24時間以内の同じURLは再取得せずキャッシュを返す', async () => {
		const fetchMock = stubFetch(htmlResponse(OGP_HTML, 'https://example.com/article'));

		const first = await callApi(apiPath('https://example.com/article'));
		const second = await callApi(apiPath('https://example.com/article'));

		expect(first.body.cached).toBe(false);
		expect(second.status).toBe(200);
		expect(second.body.cached).toBe(true);
		expect(second.body.preview?.title).toBe('OGのタイトル');
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it('24時間を過ぎたキャッシュは取り直す', async () => {
		await db.insert(linkPreviews).values({
			userId: USER_ID,
			url: 'https://example.com/old',
			title: '古いタイトル',
			description: null,
			imageUrl: null,
			siteName: 'example.com',
			fetchedAt: new Date(Date.now() - 25 * 60 * 60 * 1000)
		});
		const fetchMock = stubFetch(htmlResponse(OGP_HTML, 'https://example.com/old'));

		const { body } = await callApi(apiPath('https://example.com/old'));

		expect(body.cached).toBe(false);
		expect(body.preview?.title).toBe('OGのタイトル');
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it('HTML以外は415 not_html（キャッシュしない）', async () => {
		stubFetch(htmlResponse('%PDF-1.7', 'https://example.com/doc.pdf', 'application/pdf'));

		const { status, body } = await callApi(apiPath('https://example.com/doc.pdf'));

		expect(status).toBe(415);
		expect(body.error).toBe('not_html');
		const rows = await db.select().from(linkPreviews).where(eq(linkPreviews.userId, USER_ID));
		expect(rows).toHaveLength(0);
	});

	it('取得に失敗したら502（キャッシュしない）', async () => {
		stubFetch(new Error('network error'));

		const { status, body } = await callApi(apiPath('https://example.com/down'));

		expect(status).toBe(502);
		expect(body.ok).toBe(false);
		expect(body.error).toBe('fetch_failed');
		const rows = await db.select().from(linkPreviews).where(eq(linkPreviews.userId, USER_ID));
		expect(rows).toHaveLength(0);
	});

	it('タイトルが取れないページでも 200 で返す（クライアントはコンパクトカードにする）', async () => {
		stubFetch(htmlResponse('<html><body>本文だけ</body></html>', 'https://example.com/plain'));

		const { status, body } = await callApi(apiPath('https://example.com/plain'));

		expect(status).toBe(200);
		expect(body.ok).toBe(true);
		expect(body.preview?.title).toBeNull();
		expect(body.preview?.siteName).toBe('example.com');
	});

	it('リダイレクト先を最終URLとしてOGPを解決する', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: '/final' } }))
			.mockResolvedValueOnce(
				htmlResponse(
					'<html><head><meta property="og:image" content="/og.png"></head></html>',
					'https://example.com/final'
				)
			);
		vi.stubGlobal('fetch', fetchMock);

		const { body } = await callApi(apiPath('https://example.com/start'));

		expect(body.preview?.imageUrl).toBe('https://example.com/og.png');
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});
});
