import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { ulid } from 'ulid';
import { db } from '$lib/server/db';
import { notes, user } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import type { RequestEvent } from '@sveltejs/kit';

import { load as loadSearch } from '../../src/routes/(app)/home/search/+page.server';
import { GET as searchApi } from '../../src/routes/api/search/+server';

// auth モック（load / API は getSessionCached 経由で createAuth() をロード時に呼ぶ）
const { mockAuth, mockEmbeddings } = vi.hoisted(() => ({
	mockAuth: { api: { getSession: vi.fn() } },
	mockEmbeddings: { semanticSearch: vi.fn() }
}));

vi.mock('$lib/server/auth', () => ({
	createAuth: vi.fn(() => mockAuth)
}));

// 意味検索は埋め込み API が要るので差し替える（順位統合だけを実DBで検証する）
vi.mock('$lib/server/embeddings', async (importOriginal) => {
	const actual = await importOriginal<typeof import('$lib/server/embeddings')>();
	return { ...actual, semanticSearch: mockEmbeddings.semanticSearch };
});

const userId = 'testUserHybridSearch';

const mockSession = {
	user: {
		id: userId,
		email: 'hybrid@example.com',
		name: 'Hybrid User',
		emailVerified: false,
		twoFactorEnabled: false,
		createdAt: new Date(),
		updatedAt: new Date()
	},
	session: {
		id: ulid(),
		userId,
		expiresAt: new Date(Date.now() + 1000 * 60 * 60),
		createdAt: new Date(),
		updatedAt: new Date(),
		token: 'dummy-token'
	}
};

/** 埋め込みが使える環境かの切り替え（OpenRouter キーの有無） */
const setEmbeddings = (withEmbeddings: boolean) => {
	if (withEmbeddings) process.env.OPENROUTER_API_KEY = 'test-key';
	else delete process.env.OPENROUTER_API_KEY;
};

/** 検索ページの load を呼ぶ。withEmbeddings=false は「埋め込みが無い環境」 */
const callLoad = async (query: string, withEmbeddings: boolean) => {
	setEmbeddings(withEmbeddings);
	const url = `http://localhost/home/search?${query}`;
	const request = new Request(url, { method: 'GET' });
	const event = {
		request,
		url: new URL(request.url),
		params: {},
		cookies: { get: vi.fn(), set: vi.fn(), delete: vi.fn(), serialize: vi.fn(), getAll: vi.fn() },
		fetch: vi.fn(),
		getClientAddress: vi.fn(() => '127.0.0.1'),
		locals: { user: mockSession.user, session: mockSession.session, auth: mockAuth.api },
		platform: { env: { DB: {} } },
		route: { id: '/home/search' },
		setHeaders: vi.fn(),
		isDataRequest: false,
		isSubRequest: false
	} as unknown as RequestEvent;

	return (await loadSearch(event as never)) as {
		mode: string;
		notes: Array<{ id: string; title: string; score?: number }>;
		semanticAvailable: boolean;
		pagination: { page: number; total: number; totalPages: number };
	};
};

/** 非同期ハイブリッド／ベクトル検索 API を呼ぶ */
const callApi = async (query: string, withEmbeddings: boolean) => {
	setEmbeddings(withEmbeddings);
	const url = `http://localhost/api/search?${query}`;
	const request = new Request(url, { method: 'GET' });
	const event = {
		request,
		url: new URL(request.url),
		params: {},
		cookies: { get: vi.fn(), set: vi.fn(), delete: vi.fn(), serialize: vi.fn(), getAll: vi.fn() },
		fetch: vi.fn(),
		getClientAddress: vi.fn(() => '127.0.0.1'),
		locals: { user: mockSession.user, session: mockSession.session, auth: mockAuth.api },
		platform: { env: { DB: {} } },
		route: { id: '/api/search' },
		setHeaders: vi.fn(),
		isDataRequest: false,
		isSubRequest: false
	} as unknown as RequestEvent;

	const response = (await searchApi(event as never)) as Response;
	return {
		status: response.status,
		body: (await response.json()) as {
			mode: string;
			notes: Array<{ id: string; title: string; score?: number }>;
			semanticAvailable: boolean;
			pagination: { page: number; total: number; totalPages: number };
		}
	};
};

const QUERY = '検索';

describe('検索ページの非同期ハイブリッド／ベクトル検索', () => {
	let titleMatchId: string; // タイトルに "検索" を含む（最も古い）
	let bodyMatchId: string; // 本文にだけ含む（最も新しい）
	let semanticOnlyId: string; // LIKE では拾えず意味検索だけが返す

	beforeAll(async () => {
		await db.insert(user).values({
			id: userId,
			email: 'hybrid@example.com',
			name: 'Hybrid User',
			emailVerified: false,
			createdAt: new Date(),
			updatedAt: new Date()
		});

		const insertNote = async (title: string, content: string, updatedAt: Date) => {
			const id = ulid();
			await db.insert(notes).values({
				id,
				userId,
				title,
				slug: `hybrid-${id}`,
				content,
				status: 'inbox',
				isPublic: false,
				createdAt: updatedAt,
				updatedAt
			});
			return id;
		};

		titleMatchId = await insertNote('検索のメモ', '本文は関係ない話', new Date('2026-01-01'));
		bodyMatchId = await insertNote('その他のメモ', 'ハイブリッド検索の話', new Date('2026-03-01'));
		semanticOnlyId = await insertNote('無関係なメモ', '関係のない内容', new Date('2026-02-01'));

		mockAuth.api.getSession.mockResolvedValue(mockSession);
		mockEmbeddings.semanticSearch.mockResolvedValue([
			{ id: semanticOnlyId, distance: 0.1 },
			{ id: bodyMatchId, distance: 0.2 }
		]);
	});

	afterAll(async () => {
		delete process.env.OPENROUTER_API_KEY;
		await db.delete(notes).where(eq(notes.userId, userId));
		await db.delete(user).where(eq(user.id, userId));
	});

	beforeEach(() => {
		mockAuth.api.getSession.mockResolvedValue(mockSession);
		mockEmbeddings.semanticSearch.mockClear();
		mockEmbeddings.semanticSearch.mockResolvedValue([
			{ id: semanticOnlyId, distance: 0.1 },
			{ id: bodyMatchId, distance: 0.2 }
		]);
	});

	describe('ページ load（初期表示はキーワード検索のみで即返す）', () => {
		it('mode 未指定でも意味検索を呼ばず、キーワード検索の結果を返す', async () => {
			const data = await callLoad(`q=${encodeURIComponent(QUERY)}`, true);

			expect(data.mode).toBe('keyword');
			expect(data.semanticAvailable).toBe(true);
			expect(mockEmbeddings.semanticSearch).not.toHaveBeenCalled();

			// キーワード検索は更新日時の降順
			expect(data.notes.map((note) => note.id)).toEqual([bodyMatchId, titleMatchId]);
		});

		it('埋め込みが使えない環境でもキーワード検索のみで返す（意味検索は呼ばない）', async () => {
			const data = await callLoad(`q=${encodeURIComponent(QUERY)}`, false);

			expect(data.semanticAvailable).toBe(false);
			expect(mockEmbeddings.semanticSearch).not.toHaveBeenCalled();
			expect(data.notes.map((note) => note.id)).toEqual([bodyMatchId, titleMatchId]);
		});

		it('mode=semantic でも SSR ではキーワード検索のみ（非同期取得を待たない）', async () => {
			const data = await callLoad(`q=${encodeURIComponent(QUERY)}&mode=semantic`, true);

			expect(data.mode).toBe('semantic');
			expect(mockEmbeddings.semanticSearch).not.toHaveBeenCalled();
			expect(data.notes.map((note) => note.id)).toEqual([bodyMatchId, titleMatchId]);
		});
	});

	describe('GET /api/search（クライアントから非同期に取得する）', () => {
		it('未ログインは 401', async () => {
			mockAuth.api.getSession.mockResolvedValueOnce(null);
			const { status } = await callApi(`q=${encodeURIComponent(QUERY)}&mode=hybrid`, true);
			expect(status).toBe(401);
		});

		it('q が空なら 400', async () => {
			const { status } = await callApi('mode=hybrid', true);
			expect(status).toBe(400);
		});

		it('mode 未指定はキーワード検索（意味検索を呼ばない）', async () => {
			const { status, body } = await callApi(`q=${encodeURIComponent(QUERY)}`, true);

			expect(status).toBe(200);
			expect(body.mode).toBe('keyword');
			expect(mockEmbeddings.semanticSearch).not.toHaveBeenCalled();
		});

		it('mode=hybrid はタイトル一致が先頭・意味検索の結果も残る', async () => {
			const { status, body } = await callApi(`q=${encodeURIComponent(QUERY)}&mode=hybrid`, true);

			expect(status).toBe(200);
			expect(body.mode).toBe('hybrid');
			expect(body.semanticAvailable).toBe(true);
			expect(mockEmbeddings.semanticSearch).toHaveBeenCalledOnce();

			const ids = body.notes.map((note) => note.id);
			expect(ids[0]).toBe(titleMatchId);
			// LIKE で拾えないノートも意味検索から入る
			expect(ids).toContain(semanticOnlyId);
			expect(ids).toContain(bodyMatchId);
			expect(ids).toEqual([titleMatchId, bodyMatchId, semanticOnlyId]);
		});

		it('mode=semantic は意味検索の順位をそのまま使う', async () => {
			const { status, body } = await callApi(`q=${encodeURIComponent(QUERY)}&mode=semantic`, true);

			expect(status).toBe(200);
			expect(body.mode).toBe('semantic');
			expect(body.notes.map((note) => note.id)).toEqual([semanticOnlyId, bodyMatchId]);
		});

		it('mode=keyword は従来どおり更新日時の降順（意味検索は呼ばない）', async () => {
			const { status, body } = await callApi(`q=${encodeURIComponent(QUERY)}&mode=keyword`, true);

			expect(status).toBe(200);
			expect(body.mode).toBe('keyword');
			expect(mockEmbeddings.semanticSearch).not.toHaveBeenCalled();
			expect(body.notes.map((note) => note.id)).toEqual([bodyMatchId, titleMatchId]);
		});

		it('埋め込みが使えない環境ではキーワードのみ（意味検索は呼ばない）', async () => {
			const hybrid = await callApi(`q=${encodeURIComponent(QUERY)}&mode=hybrid`, false);
			expect(hybrid.status).toBe(200);
			expect(hybrid.body.semanticAvailable).toBe(false);
			expect(hybrid.body.notes.map((note) => note.id)).toEqual([bodyMatchId, titleMatchId]);

			const semantic = await callApi(`q=${encodeURIComponent(QUERY)}&mode=semantic`, false);
			expect(semantic.status).toBe(200);
			expect(semantic.body.semanticAvailable).toBe(false);
			expect(semantic.body.notes.map((note) => note.id)).toEqual([bodyMatchId, titleMatchId]);
			expect(mockEmbeddings.semanticSearch).not.toHaveBeenCalled();
		});

		it('意味検索が失敗してもハイブリッドはキーワード順位で返す', async () => {
			const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
			mockEmbeddings.semanticSearch.mockRejectedValueOnce(new Error('embedding failed'));

			const { status, body } = await callApi(`q=${encodeURIComponent(QUERY)}&mode=hybrid`, true);

			expect(status).toBe(200);
			expect(body.notes.map((note) => note.id)).toEqual([titleMatchId, bodyMatchId]);
			errorSpy.mockRestore();
		});

		it('hybrid はページングせず1ページに固定する', async () => {
			const { body } = await callApi(`q=${encodeURIComponent(QUERY)}&mode=hybrid&page=2`, true);

			expect(body.pagination.page).toBe(1);
			expect(body.pagination.totalPages).toBe(1);
		});
	});
});
