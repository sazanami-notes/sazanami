import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { ulid } from 'ulid';
import { db } from '$lib/server/db';
import { notes, user } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import type { RequestEvent } from '@sveltejs/kit';
import { POST as changeNoteStatus } from '../../src/routes/api/notes/[id]/status/+server';
import { POST as toggleNotePin } from '../../src/routes/api/notes/[id]/pin/+server';

// Mock the auth module: routes call createAuth() at module load time and use
// auth.api.getSession({ headers }) to authenticate.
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

// モック用の認証セッション（ユーザーA = ノートの所有者）
const mockSession = {
	user: {
		id: 'testUserA',
		email: 'test@example.com',
		name: 'Test User',
		emailVerified: false,
		twoFactorEnabled: false,
		createdAt: new Date(),
		updatedAt: new Date()
	},
	session: {
		id: ulid(),
		userId: 'testUserA',
		expiresAt: new Date(Date.now() + 1000 * 60 * 60),
		createdAt: new Date(),
		updatedAt: new Date(),
		token: 'dummy-token'
	}
};

// RequestHandler のモックを作成するヘルパー関数
const createMockRequestHandlerParams = async (
	url: string,
	method: string,
	session: typeof mockSession | null,
	body?: unknown,
	params?: Record<string, string>
): Promise<RequestEvent> => {
	const request = new Request(url, {
		method,
		headers: { 'Content-Type': 'application/json' },
		body: body ? JSON.stringify(body) : undefined
	});

	return {
		request: request,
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
		platform: { env: { DB: {} } }, // DB プロパティを追加
		route: {
			id: '/api/notes/[id]/status'
		},
		setHeaders: vi.fn(),
		isDataRequest: false,
		isSubRequest: false
	} as unknown as RequestEvent;
};

describe('POST /api/notes/{id}/status', () => {
	let testUserId: string;
	let testNoteId: string;
	let otherUserId: string;
	let otherUserNoteId: string;

	beforeAll(async () => {
		testUserId = ulid();
		mockSession.user.id = testUserId;
		mockSession.session.userId = testUserId;

		await db
			.insert(user)
			.values({
				id: testUserId,
				email: 'test@example.com',
				name: 'Test User',
				emailVerified: false,
				twoFactorEnabled: false,
				createdAt: new Date(),
				updatedAt: new Date()
			})
			.onConflictDoNothing();

		// ステータス変更対象のノート（初期状態: inbox）
		testNoteId = ulid();
		await db.insert(notes).values({
			id: testNoteId,
			userId: testUserId,
			title: 'Status Test Note',
			content: 'Status test content',
			isPublic: false,
			status: 'inbox',
			createdAt: new Date(),
			updatedAt: new Date(),
			slug: 'status-test-note'
		});

		// 別ユーザー（ユーザーB）とそのノート
		otherUserId = ulid();
		await db
			.insert(user)
			.values({
				id: otherUserId,
				email: 'other@example.com',
				name: 'Other User',
				emailVerified: false,
				twoFactorEnabled: false,
				createdAt: new Date(),
				updatedAt: new Date()
			})
			.onConflictDoNothing();

		otherUserNoteId = ulid();
		await db.insert(notes).values({
			id: otherUserNoteId,
			userId: otherUserId,
			title: 'Other Users Note',
			content: 'Should not be modified',
			isPublic: false,
			status: 'inbox',
			createdAt: new Date(),
			updatedAt: new Date(),
			slug: 'other-users-note'
		});
	});

	afterAll(async () => {
		await db.delete(notes).where(eq(notes.userId, testUserId));
		await db.delete(notes).where(eq(notes.userId, otherUserId));
		await db.delete(user).where(eq(user.id, testUserId));
		await db.delete(user).where(eq(user.id, otherUserId));
	});

	it('should return 401 if unauthorized', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(null);
		const params = await createMockRequestHandlerParams(
			`http://localhost/api/notes/${testNoteId}/status`,
			'POST',
			null,
			{ status: 'box' },
			{ id: testNoteId }
		);
		const response = await changeNoteStatus(params as Parameters<typeof changeNoteStatus>[0]);
		expect(response.status).toBe(401);
	});

	it('should return 404 if the note does not exist', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const nonExistentId = ulid();
		const params = await createMockRequestHandlerParams(
			`http://localhost/api/notes/${nonExistentId}/status`,
			'POST',
			mockSession,
			{ status: 'box' },
			{ id: nonExistentId }
		);
		const response = await changeNoteStatus(params as Parameters<typeof changeNoteStatus>[0]);
		expect(response.status).toBe(404);
	});

	it('should return 400 if the status is invalid', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const params = await createMockRequestHandlerParams(
			`http://localhost/api/notes/${testNoteId}/status`,
			'POST',
			mockSession,
			{ status: 'invalid-status' },
			{ id: testNoteId }
		);
		const response = await changeNoteStatus(params as Parameters<typeof changeNoteStatus>[0]);
		expect(response.status).toBe(400);
		const body: { message: string } = await response.json();
		expect(body.message).toBe('Invalid status provided');

		// DBの値が変わっていないことを確認
		const fetchedNote = await db
			.select({ status: notes.status })
			.from(notes)
			.where(eq(notes.id, testNoteId))
			.limit(1)
			.get();
		expect(fetchedNote?.status).toBe('inbox');
	});

	it('should return 404 and not modify the note when it belongs to another user', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const params = await createMockRequestHandlerParams(
			`http://localhost/api/notes/${otherUserNoteId}/status`,
			'POST',
			mockSession,
			{ status: 'box' },
			{ id: otherUserNoteId }
		);
		const response = await changeNoteStatus(params as Parameters<typeof changeNoteStatus>[0]);
		expect(response.status).toBe(404);

		// 別ユーザーのノートは変更されていないことを確認
		const fetchedNote = await db
			.select({ status: notes.status })
			.from(notes)
			.where(eq(notes.id, otherUserNoteId))
			.limit(1)
			.get();
		expect(fetchedNote?.status).toBe('inbox');
	});

	it('should move the note to box and persist the change in the database', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const params = await createMockRequestHandlerParams(
			`http://localhost/api/notes/${testNoteId}/status`,
			'POST',
			mockSession,
			{ status: 'box' },
			{ id: testNoteId }
		);
		const response = await changeNoteStatus(params as Parameters<typeof changeNoteStatus>[0]);
		expect(response.status).toBe(200);
		const body: { success: boolean; message: string } = await response.json();
		expect(body.success).toBe(true);
		expect(body.message).toBe('Note moved to box');

		const fetchedNote = await db
			.select({ status: notes.status })
			.from(notes)
			.where(eq(notes.id, testNoteId))
			.limit(1)
			.get();
		expect(fetchedNote?.status).toBe('box');
	});

	it('should move the note to archived and persist the change in the database', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const params = await createMockRequestHandlerParams(
			`http://localhost/api/notes/${testNoteId}/status`,
			'POST',
			mockSession,
			{ status: 'archived' },
			{ id: testNoteId }
		);
		const response = await changeNoteStatus(params as Parameters<typeof changeNoteStatus>[0]);
		expect(response.status).toBe(200);
		const body: { success: boolean; message: string } = await response.json();
		expect(body.success).toBe(true);
		expect(body.message).toBe('Note moved to archived');

		const fetchedNote = await db
			.select({ status: notes.status })
			.from(notes)
			.where(eq(notes.id, testNoteId))
			.limit(1)
			.get();
		expect(fetchedNote?.status).toBe('archived');
	});

	it('should move the note to trash and persist the change in the database', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const params = await createMockRequestHandlerParams(
			`http://localhost/api/notes/${testNoteId}/status`,
			'POST',
			mockSession,
			{ status: 'trash' },
			{ id: testNoteId }
		);
		const response = await changeNoteStatus(params as Parameters<typeof changeNoteStatus>[0]);
		expect(response.status).toBe(200);
		const body: { success: boolean; message: string } = await response.json();
		expect(body.success).toBe(true);
		expect(body.message).toBe('Note moved to trash');

		const fetchedNote = await db
			.select({ status: notes.status })
			.from(notes)
			.where(eq(notes.id, testNoteId))
			.limit(1)
			.get();
		expect(fetchedNote?.status).toBe('trash');
	});

	it('should move the note back to inbox and persist the change in the database', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const params = await createMockRequestHandlerParams(
			`http://localhost/api/notes/${testNoteId}/status`,
			'POST',
			mockSession,
			{ status: 'inbox' },
			{ id: testNoteId }
		);
		const response = await changeNoteStatus(params as Parameters<typeof changeNoteStatus>[0]);
		expect(response.status).toBe(200);
		const body: { success: boolean; message: string } = await response.json();
		expect(body.success).toBe(true);
		expect(body.message).toBe('Note moved to inbox');

		const fetchedNote = await db
			.select({ status: notes.status })
			.from(notes)
			.where(eq(notes.id, testNoteId))
			.limit(1)
			.get();
		expect(fetchedNote?.status).toBe('inbox');
	});

	it('should report success without an error when the note already has the requested status', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const params = await createMockRequestHandlerParams(
			`http://localhost/api/notes/${testNoteId}/status`,
			'POST',
			mockSession,
			{ status: 'inbox' },
			{ id: testNoteId }
		);
		const response = await changeNoteStatus(params as Parameters<typeof changeNoteStatus>[0]);
		expect(response.status).toBe(200);
		const body: { success: boolean; message: string } = await response.json();
		expect(body.success).toBe(true);
		expect(body.message).toBe('Note is already in inbox');

		const fetchedNote = await db
			.select({ status: notes.status })
			.from(notes)
			.where(eq(notes.id, testNoteId))
			.limit(1)
			.get();
		expect(fetchedNote?.status).toBe('inbox');
	});

	it('Boxへの移動でリプライ（子・孫）を本文に取り込み、子メモを削除する', async () => {
		// 親は inbox、リプライは新しい順（上が新しい）を壊さないよう日時をずらす
		const parentId = ulid();
		const replyAId = ulid();
		const replyBId = ulid();
		const grandchildId = ulid();
		const t0 = new Date('2026-01-01T00:00:00.000Z');
		const t1 = new Date('2026-01-01T01:00:00.000Z');
		const t2 = new Date('2026-01-01T02:00:00.000Z');
		const t3 = new Date('2026-01-01T03:00:00.000Z');

		await db.insert(notes).values({
			id: parentId,
			userId: testUserId,
			title: '',
			content: '親の本文',
			isPublic: false,
			status: 'inbox',
			createdAt: t0,
			updatedAt: t0,
			slug: ulid()
		});
		await db.insert(notes).values({
			id: replyAId,
			userId: testUserId,
			title: '',
			content: 'リプライA',
			isPublic: false,
			status: 'inbox',
			parentId,
			createdAt: t1,
			updatedAt: t1,
			slug: ulid()
		});
		await db.insert(notes).values({
			id: replyBId,
			userId: testUserId,
			title: '',
			content: 'リプライB\n2行目',
			isPublic: false,
			status: 'inbox',
			parentId,
			createdAt: t2,
			updatedAt: t2,
			slug: ulid()
		});
		await db.insert(notes).values({
			id: grandchildId,
			userId: testUserId,
			title: '',
			content: '孫のリプライ',
			isPublic: false,
			status: 'inbox',
			parentId: replyAId,
			createdAt: t3,
			updatedAt: t3,
			slug: ulid()
		});

		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const params = await createMockRequestHandlerParams(
			`http://localhost/api/notes/${parentId}/status`,
			'POST',
			mockSession,
			{ status: 'box' },
			{ id: parentId }
		);
		const response = await changeNoteStatus(params as Parameters<typeof changeNoteStatus>[0]);
		expect(response.status).toBe(200);
		const body: { success: boolean; message: string; foldedReplies?: number } =
			await response.json();
		expect(body.success).toBe(true);
		expect(body.foldedReplies).toBe(3);

		const fetched = await db
			.select({ status: notes.status, content: notes.content })
			.from(notes)
			.where(eq(notes.id, parentId))
			.limit(1)
			.get();
		expect(fetched?.status).toBe('box');
		// 新しい順（B → A → Aの子）の表示順で引用として入る
		expect(fetched?.content).toBe(
			'親の本文\n\n> リプライB\n> 2行目\n> リプライA\n> > 孫のリプライ'
		);

		// 子メモは削除されている
		for (const childId of [replyAId, replyBId, grandchildId]) {
			const child = await db
				.select({ id: notes.id })
				.from(notes)
				.where(eq(notes.id, childId))
				.limit(1)
				.get();
			expect(child).toBeUndefined();
		}
	});

	it('Box以外への移動ではリプライを折り畳まない', async () => {
		const parentId = ulid();
		const replyId = ulid();
		const t0 = new Date('2026-01-01T00:00:00.000Z');
		await db.insert(notes).values({
			id: parentId,
			userId: testUserId,
			title: '',
			content: '親だけアーカイブ',
			isPublic: false,
			status: 'inbox',
			createdAt: t0,
			updatedAt: t0,
			slug: ulid()
		});
		await db.insert(notes).values({
			id: replyId,
			userId: testUserId,
			title: '',
			content: '残るはずのリプライ',
			isPublic: false,
			status: 'inbox',
			parentId,
			createdAt: t0,
			updatedAt: t0,
			slug: ulid()
		});

		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const params = await createMockRequestHandlerParams(
			`http://localhost/api/notes/${parentId}/status`,
			'POST',
			mockSession,
			{ status: 'archived' },
			{ id: parentId }
		);
		const response = await changeNoteStatus(params as Parameters<typeof changeNoteStatus>[0]);
		expect(response.status).toBe(200);

		const fetched = await db
			.select({ content: notes.content })
			.from(notes)
			.where(eq(notes.id, parentId))
			.limit(1)
			.get();
		expect(fetched?.content).toBe('親だけアーカイブ');
		const child = await db
			.select({ id: notes.id })
			.from(notes)
			.where(eq(notes.id, replyId))
			.limit(1)
			.get();
		expect(child).toBeDefined();
	});
});

describe('POST /api/notes/{id}/pin', () => {
	let testUserId: string;
	let testNoteId: string;
	let otherUserId: string;
	let otherUserNoteId: string;

	beforeAll(async () => {
		testUserId = ulid();
		mockSession.user.id = testUserId;
		mockSession.session.userId = testUserId;

		await db
			.insert(user)
			.values({
				id: testUserId,
				email: 'test@example.com',
				name: 'Test User',
				emailVerified: false,
				twoFactorEnabled: false,
				createdAt: new Date(),
				updatedAt: new Date()
			})
			.onConflictDoNothing();

		// ピン留め対象のノート（初期状態: 未ピン留め）
		testNoteId = ulid();
		await db.insert(notes).values({
			id: testNoteId,
			userId: testUserId,
			title: 'Pin Test Note',
			content: 'Pin test content',
			isPublic: false,
			isPinned: false,
			createdAt: new Date(),
			updatedAt: new Date(),
			slug: 'pin-test-note'
		});

		// 別ユーザー（ユーザーB）とそのノート
		otherUserId = ulid();
		await db
			.insert(user)
			.values({
				id: otherUserId,
				email: 'other@example.com',
				name: 'Other User',
				emailVerified: false,
				twoFactorEnabled: false,
				createdAt: new Date(),
				updatedAt: new Date()
			})
			.onConflictDoNothing();

		otherUserNoteId = ulid();
		await db.insert(notes).values({
			id: otherUserNoteId,
			userId: otherUserId,
			title: 'Other Users Pin Note',
			content: 'Should not be pinned',
			isPublic: false,
			isPinned: false,
			createdAt: new Date(),
			updatedAt: new Date(),
			slug: 'other-users-pin-note'
		});
	});

	afterAll(async () => {
		await db.delete(notes).where(eq(notes.userId, testUserId));
		await db.delete(notes).where(eq(notes.userId, otherUserId));
		await db.delete(user).where(eq(user.id, testUserId));
		await db.delete(user).where(eq(user.id, otherUserId));
	});

	it('should return 401 if unauthorized', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(null);
		const params = await createMockRequestHandlerParams(
			`http://localhost/api/notes/${testNoteId}/pin`,
			'POST',
			null,
			{ pinned: true },
			{ id: testNoteId }
		);
		const response = await toggleNotePin(params as Parameters<typeof toggleNotePin>[0]);
		expect(response.status).toBe(401);
	});

	it('should return 404 if the note does not exist', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const nonExistentId = ulid();
		const params = await createMockRequestHandlerParams(
			`http://localhost/api/notes/${nonExistentId}/pin`,
			'POST',
			mockSession,
			{ pinned: true },
			{ id: nonExistentId }
		);
		const response = await toggleNotePin(params as Parameters<typeof toggleNotePin>[0]);
		expect(response.status).toBe(404);
	});

	it('should return 404 and not modify the note when it belongs to another user', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const params = await createMockRequestHandlerParams(
			`http://localhost/api/notes/${otherUserNoteId}/pin`,
			'POST',
			mockSession,
			{ pinned: true },
			{ id: otherUserNoteId }
		);
		const response = await toggleNotePin(params as Parameters<typeof toggleNotePin>[0]);
		expect(response.status).toBe(404);

		// 別ユーザーのノートは変更されていないことを確認
		const fetchedNote = await db
			.select({ isPinned: notes.isPinned })
			.from(notes)
			.where(eq(notes.id, otherUserNoteId))
			.limit(1)
			.get();
		expect(fetchedNote?.isPinned).toBe(false);
	});

	it('should pin the note and persist the change in the database', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const params = await createMockRequestHandlerParams(
			`http://localhost/api/notes/${testNoteId}/pin`,
			'POST',
			mockSession,
			{ pinned: true },
			{ id: testNoteId }
		);
		const response = await toggleNotePin(params as Parameters<typeof toggleNotePin>[0]);
		expect(response.status).toBe(200);
		const body: { success: boolean; isPinned: boolean } = await response.json();
		expect(body.success).toBe(true);
		expect(body.isPinned).toBe(true);

		const fetchedNote = await db
			.select({ isPinned: notes.isPinned })
			.from(notes)
			.where(eq(notes.id, testNoteId))
			.limit(1)
			.get();
		expect(fetchedNote?.isPinned).toBe(true);
	});

	it('should unpin the note and persist the change in the database', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const params = await createMockRequestHandlerParams(
			`http://localhost/api/notes/${testNoteId}/pin`,
			'POST',
			mockSession,
			{ pinned: false },
			{ id: testNoteId }
		);
		const response = await toggleNotePin(params as Parameters<typeof toggleNotePin>[0]);
		expect(response.status).toBe(200);
		const body: { success: boolean; isPinned: boolean } = await response.json();
		expect(body.success).toBe(true);
		expect(body.isPinned).toBe(false);

		const fetchedNote = await db
			.select({ isPinned: notes.isPinned })
			.from(notes)
			.where(eq(notes.id, testNoteId))
			.limit(1)
			.get();
		expect(fetchedNote?.isPinned).toBe(false);
	});
});
