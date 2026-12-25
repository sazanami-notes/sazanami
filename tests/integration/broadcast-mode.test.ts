import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { ulid } from 'ulid';
import { db } from '$lib/server/db';
import { notes, noteLinks, noteTags, tags, user, userSettings } from '$lib/server/db/schema';
import { and, eq, inArray } from 'drizzle-orm';
import type { RequestEvent } from '@sveltejs/kit';

import { publicOnlyForUser } from '$lib/server/broadcast-mode';
import { keywordSearch } from '$lib/server/search-keyword';
import { GET as searchNotes } from '../../src/routes/api/notes/+server';
import { GET as getNoteLinks } from '../../src/routes/api/notes/[id]/links/+server';
import { GET as getRelatedNotes } from '../../src/routes/api/notes/[id]/related/+server';
import { GET as v1Search } from '../../src/routes/api/v1/search/+server';
import { GET as getSuggestions } from '../../src/routes/api/notes/suggestions/+server';
import { GET as getEmbed } from '../../src/routes/api/notes/embed/+server';
import { load as loadHome } from '../../src/routes/(app)/home/+page.server';
import { load as loadBox } from '../../src/routes/(app)/home/box/+page.server';
import { load as loadBoxArchived } from '../../src/routes/(app)/home/box/archived/+page.server';
import { load as loadArchive } from '../../src/routes/(app)/home/archive/+page.server';
import { load as loadTasklist } from '../../src/routes/(app)/home/tasklist/+page.server';

// auth モック（ルートはロード時に createAuth() を呼ぶ）
const { mockAuth, mockEmbeddings } = vi.hoisted(() => ({
	mockAuth: { api: { getSession: vi.fn() } },
	mockEmbeddings: { relatedNotes: vi.fn(), embedAndStoreNote: vi.fn() }
}));

vi.mock('$lib/server/auth', () => ({
	createAuth: vi.fn(() => mockAuth)
}));

// 埋め込みは OpenRouter の API キーが必要なので、近傍探索だけ差し替える（公開条件の絞り込みは実DBで検証する）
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
		platform: { env: withAi ? { DB: {}, OPENROUTER_API_KEY: 'test-key' } : { DB: {} } },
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

// 一覧系ページ・サジェスト・埋め込みは「タイムラインや検索とは別経路」なので、
// 配信モードONで非公開ノートが落ちることをここでまとめて検証する。
describe('配信モード（一覧・サジェスト・埋め込み）', () => {
	let surfaceUserId: string;
	let publicBoxId: string;
	let privateBoxId: string;
	let privateArchivedId: string;
	let privateBoxArchivedId: string;
	let privateInboxTaskId: string;
	let publicTagId: string;
	let privateTagId: string;
	const publicTitle = `公開ノート ${ulid()}`;
	const privateTitle = `非公開ノート ${ulid()}`;
	const publicTagName = `公開タグ-${ulid()}`;
	const privateTagName = `秘密タグ-${ulid()}`;

	const insertSurfaceNote = async (values: {
		title: string;
		status: 'box' | 'box-archived' | 'archived' | 'inbox';
		isPublic: boolean;
		content?: string;
	}) => {
		const [row] = await db
			.insert(notes)
			.values({
				id: ulid(),
				userId: surfaceUserId,
				title: values.title,
				slug: `surface-${ulid()}`,
				content: values.content ?? '本文',
				status: values.status,
				isPublic: values.isPublic,
				createdAt: new Date(),
				updatedAt: new Date()
			})
			.returning({ id: notes.id });
		return row.id;
	};

	// load は request からセッションを引く（getSessionCached は Headers 単位でキャッシュ）
	const loadEvent = (path: string) => {
		const url = `http://localhost${path}`;
		return { request: new Request(url), url: new URL(url) };
	};

	// load の戻り値は `void | PageData` なので、必要な形だけ取り出す
	type LoadData = { notes: { id: string }[]; allTags?: string[] };
	const runLoad = async (
		fn: (event: never) => unknown,
		path: string
	): Promise<{ notes: { id: string }[]; allTags: string[] }> => {
		const data = (await fn(loadEvent(path) as never)) as LoadData;
		return { notes: data.notes, allTags: data.allTags ?? [] };
	};

	const setBroadcast = async (enabled: boolean) => {
		await db
			.update(userSettings)
			.set({ broadcastMode: enabled })
			.where(eq(userSettings.userId, surfaceUserId));
	};

	// auth モックは getSession を1回だけ返すので、リクエストごとに積む
	const setSessionFor = (userId: string) => {
		mockSession.user.id = userId;
		mockSession.session.userId = userId;
		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
	};

	beforeAll(async () => {
		surfaceUserId = ulid();

		await db.insert(user).values({
			id: surfaceUserId,
			name: 'Surface User',
			email: `surface-${surfaceUserId}@test.com`,
			emailVerified: false,
			createdAt: new Date(),
			updatedAt: new Date()
		});
		await db.insert(userSettings).values({ userId: surfaceUserId, broadcastMode: true });

		publicBoxId = await insertSurfaceNote({ title: publicTitle, status: 'box', isPublic: true });
		privateBoxId = await insertSurfaceNote({
			title: privateTitle,
			status: 'box',
			isPublic: false
		});
		privateBoxArchivedId = await insertSurfaceNote({
			title: `非公開アーカイブBox ${ulid()}`,
			status: 'box-archived',
			isPublic: false
		});
		privateArchivedId = await insertSurfaceNote({
			title: `非公開アーカイブ ${ulid()}`,
			status: 'archived',
			isPublic: false
		});
		privateInboxTaskId = await insertSurfaceNote({
			title: `非公開タスク ${ulid()}`,
			status: 'inbox',
			isPublic: false,
			content: '- [ ] 秘密のタスク'
		});

		publicTagId = ulid();
		privateTagId = ulid();
		await db.insert(tags).values([
			// Boxのタグ絞り込みはピン留めしたタグだけを出すので、両方ピン留めして
			// 「配信モードで非公開タグが消える」ことを検証できるようにする
			{ id: publicTagId, name: publicTagName, isPinned: true, createdAt: new Date() },
			{ id: privateTagId, name: privateTagName, isPinned: true, createdAt: new Date() }
		]);
		await db.insert(noteTags).values([
			{ noteId: publicBoxId, tagId: publicTagId },
			{ noteId: privateBoxId, tagId: privateTagId }
		]);
	});

	afterAll(async () => {
		await db.delete(noteTags).where(eq(noteTags.noteId, publicBoxId));
		await db.delete(noteTags).where(eq(noteTags.noteId, privateBoxId));
		await db.delete(tags).where(inArray(tags.id, [publicTagId, privateTagId]));
		await db.delete(userSettings).where(eq(userSettings.userId, surfaceUserId));
		await db.delete(notes).where(eq(notes.userId, surfaceUserId));
		await db.delete(user).where(eq(user.id, surfaceUserId));
	});

	it('ONなら一覧・アーカイブ・タスク・タグ・サジェスト・埋め込みのどこにも非公開ノートが出ない', async () => {
		const noteIds = (rows: { id: string }[]) => rows.map((r) => r.id);

		// Box一覧 + タグ一覧
		setSessionFor(surfaceUserId);
		const boxOn = await runLoad(loadBox, '/home/box');
		expect(noteIds(boxOn.notes)).toEqual([publicBoxId]);
		expect(boxOn.allTags).toContain(publicTagName);
		expect(boxOn.allTags).not.toContain(privateTagName);

		// アーカイブBox（box-archived）とアーカイブ（archived）
		setSessionFor(surfaceUserId);
		const boxArchivedOn = await runLoad(loadBoxArchived, '/home/box/archived');
		expect(noteIds(boxArchivedOn.notes)).toEqual([]);

		setSessionFor(surfaceUserId);
		const archiveOn = await runLoad(loadArchive, '/home/archive');
		expect(noteIds(archiveOn.notes)).toEqual([]);

		// タスク一覧（inbox + タスク記法）
		setSessionFor(surfaceUserId);
		const tasklistOn = await runLoad(loadTasklist, '/home/tasklist');
		expect(noteIds(tasklistOn.notes)).toEqual([]);

		// リンク補完のタイトル候補
		setSessionFor(surfaceUserId);
		const suggestionsOn = (await (
			await getSuggestions(
				createMockRequestHandlerParams(
					'http://localhost/api/notes/suggestions?scope=box',
					'GET',
					mockSession
				) as Parameters<typeof getSuggestions>[0]
			)
		).json()) as { id: string; title: string }[];
		expect(suggestionsOn.map((n) => n.id)).toEqual([publicBoxId]);
		expect(suggestionsOn.map((n) => n.title)).not.toContain(privateTitle);

		// 埋め込み本文
		setSessionFor(surfaceUserId);
		const embedOn = await getEmbed(
			createMockRequestHandlerParams(
				`http://localhost/api/notes/embed?title=${encodeURIComponent(privateTitle)}`,
				'GET',
				mockSession
			) as Parameters<typeof getEmbed>[0]
		);
		expect(embedOn.status).toBe(404);

		// 設定をOFFに戻すと従来どおり全部見える
		await setBroadcast(false);
		try {
			setSessionFor(surfaceUserId);
			const boxOff = await runLoad(loadBox, '/home/box');
			expect(noteIds(boxOff.notes).sort()).toEqual([publicBoxId, privateBoxId].sort());
			expect(boxOff.allTags).toContain(privateTagName);

			setSessionFor(surfaceUserId);
			const tasklistOff = await runLoad(loadTasklist, '/home/tasklist');
			expect(noteIds(tasklistOff.notes)).toEqual([privateInboxTaskId]);

			setSessionFor(surfaceUserId);
			const suggestionsOff = (await (
				await getSuggestions(
					createMockRequestHandlerParams(
						'http://localhost/api/notes/suggestions?scope=box',
						'GET',
						mockSession
					) as Parameters<typeof getSuggestions>[0]
				)
			).json()) as { id: string }[];
			expect(suggestionsOff.map((n) => n.id).sort()).toEqual([publicBoxId, privateBoxId].sort());

			setSessionFor(surfaceUserId);
			const embedOff = await getEmbed(
				createMockRequestHandlerParams(
					`http://localhost/api/notes/embed?title=${encodeURIComponent(privateTitle)}`,
					'GET',
					mockSession
				) as Parameters<typeof getEmbed>[0]
			);
			expect(embedOff.status).toBe(200);
		} finally {
			await setBroadcast(true);
		}

		// 未使用変数の警告回避（削除対象としてシードしたことを明示）
		expect([privateBoxArchivedId, privateArchivedId]).toHaveLength(2);
	});
});

// 配信モード判定を user_settings のサブクエリとして本体クエリに同梱する形の検証。
// ヘルパー単体・タイムライン（/home）・Box（/home/box）・キーワード検索で、
// ON / OFF（設定行あり false）/ 設定行なし の3通りを確認する。
describe('配信モード（サブクエリ同梱）', () => {
	const KEYWORD = 'subquerybc';
	let onUserId: string;
	let offUserId: string;
	let noRowUserId: string;
	type UserNotes = {
		publicInboxId: string;
		privateInboxId: string;
		publicBoxId: string;
		privateBoxId: string;
	};
	const userNotes = new Map<string, UserNotes>();

	const insertUser = async (id: string, name: string) => {
		await db.insert(user).values({
			id,
			name,
			email: `${name.toLowerCase().replace(/\s+/g, '-')}-${id}@test.com`,
			emailVerified: false,
			createdAt: new Date(),
			updatedAt: new Date()
		});
	};

	const insertNote = async (userId: string, status: 'inbox' | 'box', isPublic: boolean) => {
		const [row] = await db
			.insert(notes)
			.values({
				id: ulid(),
				userId,
				title: `${isPublic ? '公開' : '非公開'} ${status} ${ulid()}`,
				slug: `subquery-${ulid()}`,
				content: `${KEYWORD} 本文`,
				status,
				isPublic,
				createdAt: new Date(),
				updatedAt: new Date()
			})
			.returning({ id: notes.id });
		return row.id;
	};

	const loadEvent = (path: string) => {
		const url = `http://localhost${path}`;
		return { request: new Request(url), url: new URL(url) };
	};

	const setSessionFor = (userId: string) => {
		mockSession.user.id = userId;
		mockSession.session.userId = userId;
		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
	};

	const selectWithHelper = async (userId: string) =>
		(
			await db
				.select({ id: notes.id })
				.from(notes)
				.where(and(eq(notes.userId, userId), publicOnlyForUser(userId)))
		).map((row) => row.id);

	beforeAll(async () => {
		onUserId = ulid();
		offUserId = ulid();
		noRowUserId = ulid();

		await insertUser(onUserId, 'Subquery ON');
		await insertUser(offUserId, 'Subquery OFF');
		await insertUser(noRowUserId, 'Subquery NoRow');

		await db.insert(userSettings).values({ userId: onUserId, broadcastMode: true });
		await db.insert(userSettings).values({ userId: offUserId, broadcastMode: false });

		for (const userId of [onUserId, offUserId, noRowUserId]) {
			userNotes.set(userId, {
				publicInboxId: await insertNote(userId, 'inbox', true),
				privateInboxId: await insertNote(userId, 'inbox', false),
				publicBoxId: await insertNote(userId, 'box', true),
				privateBoxId: await insertNote(userId, 'box', false)
			});
		}
	});

	afterAll(async () => {
		await db
			.delete(userSettings)
			.where(inArray(userSettings.userId, [onUserId, offUserId, noRowUserId]));
		await db.delete(notes).where(inArray(notes.userId, [onUserId, offUserId, noRowUserId]));
		await db.delete(user).where(inArray(user.id, [onUserId, offUserId, noRowUserId]));
	});

	it('publicOnlyForUser: ONは公開ノートだけ、OFF（行あり/false）と行なしは全件', async () => {
		const onIds = await selectWithHelper(onUserId);
		expect(onIds.sort()).toEqual(
			[userNotes.get(onUserId)!.publicInboxId, userNotes.get(onUserId)!.publicBoxId].sort()
		);

		const offIds = await selectWithHelper(offUserId);
		expect(offIds).toHaveLength(4);

		const noRowIds = await selectWithHelper(noRowUserId);
		expect(noRowIds).toHaveLength(4);
	});

	it('/home: ONは公開ノートだけ、OFF・行なしは非公開も返る', async () => {
		setSessionFor(onUserId);
		const onLoaded = (await loadHome(loadEvent('/home') as never)) as unknown as {
			notes: { id: string }[];
		};
		expect(onLoaded.notes.map((n) => n.id)).toEqual([userNotes.get(onUserId)!.publicInboxId]);

		setSessionFor(offUserId);
		const offLoaded = (await loadHome(loadEvent('/home') as never)) as unknown as {
			notes: { id: string }[];
		};
		expect(offLoaded.notes.map((n) => n.id).sort()).toEqual(
			[userNotes.get(offUserId)!.publicInboxId, userNotes.get(offUserId)!.privateInboxId].sort()
		);

		setSessionFor(noRowUserId);
		const noRowLoaded = (await loadHome(loadEvent('/home') as never)) as unknown as {
			notes: { id: string }[];
		};
		expect(noRowLoaded.notes.map((n) => n.id).sort()).toEqual(
			[userNotes.get(noRowUserId)!.publicInboxId, userNotes.get(noRowUserId)!.privateInboxId].sort()
		);
	});

	it('/home/box: ONは公開ノートだけ、OFF・行なしは非公開も返る', async () => {
		setSessionFor(onUserId);
		const onLoaded = (await loadBox(loadEvent('/home/box') as never)) as unknown as {
			notes: { id: string }[];
		};
		expect(onLoaded.notes.map((n) => n.id)).toEqual([userNotes.get(onUserId)!.publicBoxId]);

		setSessionFor(offUserId);
		const offLoaded = (await loadBox(loadEvent('/home/box') as never)) as unknown as {
			notes: { id: string }[];
		};
		expect(offLoaded.notes.map((n) => n.id).sort()).toEqual(
			[userNotes.get(offUserId)!.publicBoxId, userNotes.get(offUserId)!.privateBoxId].sort()
		);

		setSessionFor(noRowUserId);
		const noRowLoaded = (await loadBox(loadEvent('/home/box') as never)) as unknown as {
			notes: { id: string }[];
		};
		expect(noRowLoaded.notes.map((n) => n.id).sort()).toEqual(
			[userNotes.get(noRowUserId)!.publicBoxId, userNotes.get(noRowUserId)!.privateBoxId].sort()
		);
	});

	it('keywordSearch: ONは公開かつBoxだけ、OFF・行なしは全件', async () => {
		const onResult = await keywordSearch({ userId: onUserId, q: KEYWORD });
		expect(onResult.notes.map((n) => n.id)).toEqual([userNotes.get(onUserId)!.publicBoxId]);
		expect(onResult.pagination.total).toBe(1);

		const offResult = await keywordSearch({ userId: offUserId, q: KEYWORD });
		expect(offResult.notes).toHaveLength(4);

		const noRowResult = await keywordSearch({ userId: noRowUserId, q: KEYWORD });
		expect(noRowResult.notes).toHaveLength(4);
	});
});
