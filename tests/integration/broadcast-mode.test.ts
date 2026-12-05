import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { ulid } from 'ulid';
import { db } from '$lib/server/db';
import { notes, noteLinks, user, userSettings } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import type { RequestEvent } from '@sveltejs/kit';

import { GET as searchNotes } from '../../src/routes/api/notes/+server';
import { GET as getNoteLinks } from '../../src/routes/api/notes/[id]/links/+server';
import { GET as getRelatedNotes } from '../../src/routes/api/notes/[id]/related/+server';
import { GET as v1Search } from '../../src/routes/api/v1/search/+server';

// auth モック（ルートはロード時に createAuth() を呼ぶ）
const { mockAuth, mockEmbeddings } = vi.hoisted(() => ({
	mockAuth: { api: { getSession: vi.fn() } },
	mockEmbeddings: { relatedNotes: vi.fn(), embedAndStoreNote: vi.fn() }
}));

vi.mock('$lib/server/auth', () => ({
	createAuth: vi.fn(() => mockAuth)
}));

// 埋め込みは Workers AI が必要なので、近傍探索だけ差し替える（公開条件の絞り込みは実DBで検証する）
vi.mock('$lib/server/embeddings', async (importOriginal) => {
	const actual = await importOriginal<typeof import('$lib/server/embeddings')>();
	return {
		...actual,
		relatedNotes: mockEmbeddings.relatedNotes,
		embedAndStoreNote: mockEmbeddings.embedAndStoreNote
	};
});

const mockSession = {
	user: {
		id: 'testUserBroadcast',
		email: 'broadcast@example.com',
		name: 'Broadcast User',
		emailVerified: false,
		twoFactorEnabled: false,
		createdAt: new Date(),
		updatedAt: new Date()
	},
	session: {
		id: ulid(),
		userId: 'testUserBroadcast',
		expiresAt: new Date(Date.now() + 1000 * 60 * 60),
		createdAt: new Date(),
		updatedAt: new Date(),
		token: 'dummy-token'
	}
};

const createMockRequestHandlerParams = (
	url: string,
	method: string,
	session: typeof mockSession | null,
	params?: Record<string, string>,
	withAi = false
): RequestEvent => {
	const request = new Request(url, { method, headers: { 'Content-Type': 'application/json' } });

	return {
		request,
		url: new URL(request.url),
		params: params || {},
		cookies: {
			get: vi.fn(),
			set: vi.fn(),
			delete: vi.fn(),
			serialize: vi.fn(),
			getAll: vi.fn()
		},
		fetch: vi.fn(),
		getClientAddress: vi.fn(() => '127.0.0.1'),
		locals: {
			user: session ? session.user : null,
			session: session ? session.session : null,
			auth: mockAuth.api
		},
		platform: { env: withAi ? { DB: {}, AI: {} } : { DB: {} } },
		route: { id: '/api/notes' },
		setHeaders: vi.fn(),
		isDataRequest: false,
		isSubRequest: false
	} as unknown as RequestEvent;
};

const KEYWORD = 'broadcastkw';

describe('配信モード（broadcastMode）', () => {
	let broadcastUserId: string;
	let normalUserId: string;
	// 検索用
	let searchPublicId: string;
	let searchPrivateId: string;
	let searchInboxId: string;
	let normalPublicId: string;
	let normalPrivateId: string;
	let normalInboxId: string;
	// リンク用
	let startNoteId: string;
	let oneHopPublicId: string;
	let oneHopPrivateId: string;
	let twoHopPublicId: string;
	let twoHopPrivateId: string;

	const insertNote = async (values: {
		userId: string;
		title: string;
		status: 'inbox' | 'box';
		isPublic: boolean;
		content?: string;
	}) => {
		const [row] = await db
			.insert(notes)
			.values({
				id: ulid(),
				userId: values.userId,
				title: values.title,
				slug: `broadcast-${ulid()}`,
				content: values.content ?? 'リンク検証用の本文',
				status: values.status,
				isPublic: values.isPublic,
				createdAt: new Date(),
				updatedAt: new Date()
			})
			.returning({ id: notes.id });
		return row.id;
	};

	const setSessionFor = (userId: string) => {
		mockSession.user.id = userId;
		mockSession.session.userId = userId;
		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
	};

	beforeAll(async () => {
		broadcastUserId = ulid();
		normalUserId = ulid();

		await db.insert(user).values([
			{
				id: broadcastUserId,
				name: 'Broadcast User',
				email: `broadcast-${broadcastUserId}@test.com`,
				emailVerified: false,
				createdAt: new Date(),
				updatedAt: new Date()
			},
			{
				id: normalUserId,
				name: 'Normal User',
				email: `broadcast-${normalUserId}@test.com`,
				emailVerified: false,
				createdAt: new Date(),
				updatedAt: new Date()
			}
		]);

		// 配信モードON（通常ユーザーは設定行なし = 既定 false）
		await db.insert(userSettings).values({ userId: broadcastUserId, broadcastMode: true });

		searchPublicId = await insertNote({
			userId: broadcastUserId,
			title: `公開Boxノート ${ulid()}`,
			status: 'box',
			isPublic: true,
			content: `${KEYWORD} 本文`
		});
		searchPrivateId = await insertNote({
			userId: broadcastUserId,
			title: `非公開Boxノート ${ulid()}`,
			status: 'box',
			isPublic: false,
			content: `${KEYWORD} 本文`
		});
		searchInboxId = await insertNote({
			userId: broadcastUserId,
			title: `公開Inboxノート ${ulid()}`,
			status: 'inbox',
			isPublic: true,
			content: `${KEYWORD} 本文`
		});

		normalPublicId = await insertNote({
			userId: normalUserId,
			title: `公開Boxノート ${ulid()}`,
			status: 'box',
			isPublic: true,
			content: `${KEYWORD} 本文`
		});
		normalPrivateId = await insertNote({
			userId: normalUserId,
			title: `非公開Boxノート ${ulid()}`,
			status: 'box',
			isPublic: false,
			content: `${KEYWORD} 本文`
		});
		normalInboxId = await insertNote({
			userId: normalUserId,
			title: `公開Inboxノート ${ulid()}`,
			status: 'inbox',
			isPublic: true,
			content: `${KEYWORD} 本文`
		});

		startNoteId = await insertNote({
			userId: broadcastUserId,
			title: `起点ノート ${ulid()}`,
			status: 'box',
			isPublic: false
		});
		oneHopPublicId = await insertNote({
			userId: broadcastUserId,
			title: `1hop公開 ${ulid()}`,
			status: 'box',
			isPublic: true
		});
		oneHopPrivateId = await insertNote({
			userId: broadcastUserId,
			title: `1hop非公開 ${ulid()}`,
			status: 'box',
			isPublic: false
		});
		twoHopPublicId = await insertNote({
			userId: broadcastUserId,
			title: `2hop公開 ${ulid()}`,
			status: 'box',
			isPublic: true
		});
		twoHopPrivateId = await insertNote({
			userId: broadcastUserId,
			title: `2hop非公開 ${ulid()}`,
			status: 'box',
			isPublic: false
		});

		await db.insert(noteLinks).values([
			// 起点 → 1-hop（公開 / 非公開）
			{
				id: ulid(),
				sourceNoteId: startNoteId,
				targetNoteId: oneHopPublicId,
				createdAt: new Date()
			},
			{
				id: ulid(),
				sourceNoteId: startNoteId,
				targetNoteId: oneHopPrivateId,
				createdAt: new Date()
			},
			// バックリンク: 公開 / 非公開のノート → 起点
			{
				id: ulid(),
				sourceNoteId: oneHopPublicId,
				targetNoteId: startNoteId,
				createdAt: new Date()
			},
			{
				id: ulid(),
				sourceNoteId: oneHopPrivateId,
				targetNoteId: startNoteId,
				createdAt: new Date()
			},
			// 2-hop: 1-hop公開 → 公開 / 非公開
			{
				id: ulid(),
				sourceNoteId: oneHopPublicId,
				targetNoteId: twoHopPublicId,
				createdAt: new Date()
			},
			{
				id: ulid(),
				sourceNoteId: oneHopPublicId,
				targetNoteId: twoHopPrivateId,
				createdAt: new Date()
			}
		]);
	});

	afterAll(async () => {
		await db.delete(noteLinks).where(eq(noteLinks.sourceNoteId, startNoteId));
		await db.delete(noteLinks).where(eq(noteLinks.targetNoteId, startNoteId));
		await db.delete(userSettings).where(eq(userSettings.userId, broadcastUserId));
		await db.delete(notes).where(eq(notes.userId, broadcastUserId));
		await db.delete(user).where(eq(user.id, broadcastUserId));
		await db.delete(user).where(eq(user.id, normalUserId));
	});

	describe('GET /api/notes?search=', () => {
		it('配信モードONなら公開Boxノートだけが返る', async () => {
			setSessionFor(broadcastUserId);
			const event = createMockRequestHandlerParams(
				`http://localhost/api/notes?search=${KEYWORD}`,
				'GET',
				mockSession
			);
			const response = await searchNotes(event as Parameters<typeof searchNotes>[0]);
			expect(response.status).toBe(200);
			const body = (await response.json()) as {
				notes: { id: string }[];
				pagination: { total: number };
			};
			expect(body.notes.map((n) => n.id)).toEqual([searchPublicId]);
			expect(body.pagination.total).toBe(1);
		});

		it('配信モードOFF（設定行なし）なら従来どおり全件返る', async () => {
			setSessionFor(normalUserId);
			const event = createMockRequestHandlerParams(
				`http://localhost/api/notes?search=${KEYWORD}`,
				'GET',
				mockSession
			);
			const response = await searchNotes(event as Parameters<typeof searchNotes>[0]);
			const body = (await response.json()) as {
				notes: { id: string }[];
				pagination: { total: number };
			};
			expect(response.status).toBe(200);
			expect(body.notes.map((n) => n.id).sort()).toEqual(
				[normalPublicId, normalPrivateId, normalInboxId].sort()
			);
			expect(body.pagination.total).toBe(3);
		});
	});

	describe('GET /api/notes/[id]/links', () => {
		it('配信モードONなら1-hop・バックリンク・2-hopとも公開Boxだけ', async () => {
			setSessionFor(broadcastUserId);
			const event = createMockRequestHandlerParams(
				`http://localhost/api/notes/${startNoteId}/links`,
				'GET',
				mockSession,
				{ id: startNoteId }
			);
			const response = await getNoteLinks(event as Parameters<typeof getNoteLinks>[0]);
			expect(response.status).toBe(200);
			const body = (await response.json()) as {
				oneHopLinks: { id: string }[];
				backlinks: { id: string }[];
				twoHopLinks: { id: string }[];
			};
			expect(body.oneHopLinks.map((n) => n.id)).toEqual([oneHopPublicId]);
			expect(body.backlinks.map((n) => n.id)).toEqual([oneHopPublicId]);
			expect(body.twoHopLinks.map((n) => n.id)).toEqual([twoHopPublicId]);
		});

		it('配信モードOFFなら非公開ノートも返る', async () => {
			// 同一ユーザーで設定をOFFに切り替える
			await db
				.update(userSettings)
				.set({ broadcastMode: false })
				.where(eq(userSettings.userId, broadcastUserId));
			try {
				setSessionFor(broadcastUserId);
				const event = createMockRequestHandlerParams(
					`http://localhost/api/notes/${startNoteId}/links`,
					'GET',
					mockSession,
					{ id: startNoteId }
				);
				const response = await getNoteLinks(event as Parameters<typeof getNoteLinks>[0]);
				const body = (await response.json()) as {
					oneHopLinks: { id: string }[];
					backlinks: { id: string }[];
					twoHopLinks: { id: string }[];
				};
				expect(body.oneHopLinks.map((n) => n.id).sort()).toEqual(
					[oneHopPublicId, oneHopPrivateId].sort()
				);
				expect(body.backlinks.map((n) => n.id).sort()).toEqual(
					[oneHopPublicId, oneHopPrivateId].sort()
				);
				expect(body.twoHopLinks.map((n) => n.id).sort()).toEqual(
					[twoHopPublicId, twoHopPrivateId].sort()
				);
			} finally {
				await db
					.update(userSettings)
					.set({ broadcastMode: true })
					.where(eq(userSettings.userId, broadcastUserId));
			}
		});
	});

	describe('GET /api/notes/[id]/related', () => {
		it('配信モードONなら非公開ノートは related に出ない', async () => {
			mockEmbeddings.embedAndStoreNote.mockResolvedValue('unchanged');
			mockEmbeddings.relatedNotes.mockResolvedValue([
				{ id: searchPublicId, distance: 0.1 },
				{ id: searchPrivateId, distance: 0.2 }
			]);

			setSessionFor(broadcastUserId);
			const event = createMockRequestHandlerParams(
				`http://localhost/api/notes/${startNoteId}/related`,
				'GET',
				mockSession,
				{ id: startNoteId },
				true
			);
			const response = await getRelatedNotes(event as Parameters<typeof getRelatedNotes>[0]);
			expect(response.status).toBe(200);
			const body = (await response.json()) as { related: { id: string }[] };
			expect(body.related.map((n) => n.id)).toEqual([searchPublicId]);
		});

		it('配信モードOFFなら非公開ノートも related に出る', async () => {
			mockEmbeddings.embedAndStoreNote.mockResolvedValue('unchanged');
			mockEmbeddings.relatedNotes.mockResolvedValue([
				{ id: searchPublicId, distance: 0.1 },
				{ id: searchPrivateId, distance: 0.2 }
			]);

			await db
				.update(userSettings)
				.set({ broadcastMode: false })
				.where(eq(userSettings.userId, broadcastUserId));
			try {
				setSessionFor(broadcastUserId);
				const event = createMockRequestHandlerParams(
					`http://localhost/api/notes/${startNoteId}/related`,
					'GET',
					mockSession,
					{ id: startNoteId },
					true
				);
				const response = await getRelatedNotes(event as Parameters<typeof getRelatedNotes>[0]);
				const body = (await response.json()) as { related: { id: string }[] };
				expect(body.related.map((n) => n.id)).toEqual([searchPublicId, searchPrivateId]);
			} finally {
				await db
					.update(userSettings)
					.set({ broadcastMode: true })
					.where(eq(userSettings.userId, broadcastUserId));
			}
		});
	});

	describe('GET /api/v1/search（トークン認証でも同じ設定）', () => {
		it('配信モードONなら公開Boxだけが返る', async () => {
			setSessionFor(broadcastUserId);
			const event = createMockRequestHandlerParams(
				`http://localhost/api/v1/search?q=${KEYWORD}`,
				'GET',
				mockSession
			);
			const response = await v1Search(event as Parameters<typeof v1Search>[0]);
			expect(response.status).toBe(200);
			const body = (await response.json()) as { notes: { id: string }[]; total: number };
			expect(body.notes.map((n) => n.id)).toEqual([searchPublicId]);
			expect(body.total).toBe(1);
		});
	});

	// 未使用変数の警告を避けるため、シードしたノートが実在することだけ確認する
	it('シードした非公開ノートはDBに存在する（絞り込みはクエリ側の責務）', async () => {
		const rows = await db.select({ id: notes.id }).from(notes).where(eq(notes.id, searchInboxId));
		expect(rows).toHaveLength(1);
	});
});
