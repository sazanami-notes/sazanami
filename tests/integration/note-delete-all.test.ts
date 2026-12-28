import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { ulid } from 'ulid';
import { eq, inArray } from 'drizzle-orm';
import type { RequestEvent } from '@sveltejs/kit';
import type { User, Session } from 'better-auth';
import { db } from '$lib/server/db';
import {
	user,
	session,
	notes,
	tags,
	noteTags,
	noteLinks,
	attachments,
	noteAttachments,
	timeline,
	userSettings,
	noteEmbeddings,
	noteNotificationQueue
} from '$lib/server/db/schema';
import { POST as deleteAllNotes } from '../../src/routes/api/notes/delete-all/+server';

const { mockAuth, storageDelete } = vi.hoisted(() => ({
	mockAuth: { api: { getSession: vi.fn() } },
	storageDelete: vi.fn(async () => undefined)
}));
vi.mock('$lib/server/auth', () => ({ createAuth: vi.fn(() => mockAuth) }));
vi.mock('$lib/server/storage', () => ({
	getStorageDriver: vi.fn(async () => ({ upload: vi.fn(), delete: storageDelete }))
}));

const USER_A = 'delAllUserA';
const USER_B = 'delAllUserB';
const EMAIL_A = 'del-all-a@example.com';

const NOTE_A1 = 'delAllNoteA1';
const NOTE_A2 = 'delAllNoteA2';
const NOTE_A3 = 'delAllNoteA3';
const NOTE_A4 = 'delAllNoteA4';
const NOTE_B1 = 'delAllNoteB1';
const NOTE_B2 = 'delAllNoteB2';
const ALL_NOTE_IDS = [NOTE_A1, NOTE_A2, NOTE_A3, NOTE_A4, NOTE_B1, NOTE_B2];

const TAG_A_ONLY = 'del-all-only-a-tag';
const TAG_SHARED = 'del-all-shared-tag';
const TAG_B_ONLY = 'del-all-only-b-tag';

const ATTACH_A = 'delAllAttachA';
const ATTACH_B = 'delAllAttachB';

function mockSessionFor(id: string, email: string): { user: User; session: Session } {
	return {
		user: {
			id,
			email,
			name: id,
			emailVerified: true,
			twoFactorEnabled: false,
			createdAt: new Date(),
			updatedAt: new Date()
		} as User,
		session: {
			id: ulid(),
			userId: id,
			expiresAt: new Date(Date.now() + 60 * 60 * 1000),
			createdAt: new Date(),
			updatedAt: new Date(),
			token: `token-${id}`
		} as Session
	};
}

function makeEvent(body: unknown) {
	const request = new Request('http://localhost/api/notes/delete-all', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: typeof body === 'string' ? body : JSON.stringify(body)
	});
	const event = {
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
		locals: {},
		platform: { env: {} },
		route: { id: '/api/notes/delete-all' },
		setHeaders: vi.fn(),
		isDataRequest: false,
		isSubRequest: false
	} as unknown as RequestEvent;
	return event;
}

async function cleanup() {
	await db.delete(noteNotificationQueue).where(inArray(noteNotificationQueue.noteId, ALL_NOTE_IDS));
	await db.delete(noteEmbeddings).where(inArray(noteEmbeddings.noteId, ALL_NOTE_IDS));
	await db.delete(noteAttachments).where(inArray(noteAttachments.noteId, ALL_NOTE_IDS));
	await db.delete(noteLinks).where(inArray(noteLinks.sourceNoteId, ALL_NOTE_IDS));
	await db.delete(noteTags).where(inArray(noteTags.noteId, ALL_NOTE_IDS));
	await db.delete(timeline).where(inArray(timeline.userId, [USER_A, USER_B]));
	await db.delete(attachments).where(inArray(attachments.userId, [USER_A, USER_B]));
	await db.delete(notes).where(inArray(notes.id, ALL_NOTE_IDS));
	await db.delete(tags).where(inArray(tags.name, [TAG_A_ONLY, TAG_SHARED, TAG_B_ONLY]));
	await db.delete(userSettings).where(inArray(userSettings.userId, [USER_A, USER_B]));
	await db.delete(session).where(inArray(session.userId, [USER_A, USER_B]));
	await db.delete(user).where(inArray(user.id, [USER_A, USER_B]));
}

beforeAll(async () => {
	await cleanup();
	storageDelete.mockClear();
	const now = new Date();

	await db.insert(user).values([
		{ id: USER_A, name: 'DelAll A', email: EMAIL_A, emailVerified: true },
		{ id: USER_B, name: 'DelAll B', email: 'del-all-b@example.com', emailVerified: true }
	]);
	await db.insert(session).values([
		{
			id: 'delAllSessA',
			userId: USER_A,
			token: 'del-all-token-a',
			expiresAt: new Date(now.getTime() + 86400000),
			createdAt: now,
			updatedAt: now
		},
		{
			id: 'delAllSessB',
			userId: USER_B,
			token: 'del-all-token-b',
			expiresAt: new Date(now.getTime() + 86400000),
			createdAt: now,
			updatedAt: now
		}
	]);

	// A: box / inbox（返信）/ trash / box-archived の4件。全ステータスが対象であることを確認する
	await db.insert(notes).values([
		{
			id: NOTE_A1,
			userId: USER_A,
			title: 'A1',
			slug: 'a1',
			content: '[[A2]]',
			status: 'box',
			isPublic: true,
			createdAt: now,
			updatedAt: now
		},
		{
			id: NOTE_A2,
			userId: USER_A,
			title: '',
			slug: 'a2',
			content: 'reply',
			status: 'inbox',
			parentId: NOTE_A1,
			createdAt: now,
			updatedAt: now
		},
		{
			id: NOTE_A3,
			userId: USER_A,
			title: 'A3',
			slug: 'a3',
			content: 'trashed',
			status: 'trash',
			createdAt: now,
			updatedAt: now
		},
		{
			id: NOTE_A4,
			userId: USER_A,
			title: 'A4',
			slug: 'a4',
			content: 'archived',
			status: 'box-archived',
			createdAt: now,
			updatedAt: now
		},
		{
			id: NOTE_B1,
			userId: USER_B,
			title: 'B1',
			slug: 'b1',
			content: '[[B2]]',
			status: 'box',
			createdAt: now,
			updatedAt: now
		},
		{
			id: NOTE_B2,
			userId: USER_B,
			title: '',
			slug: 'b2',
			content: 'B reply',
			status: 'inbox',
			parentId: NOTE_B1,
			createdAt: now,
			updatedAt: now
		}
	]);

	await db.insert(tags).values([
		{ id: 'delAllTagAOnly', name: TAG_A_ONLY, isPinned: false, createdAt: now },
		{ id: 'delAllTagShared', name: TAG_SHARED, isPinned: true, createdAt: now },
		{ id: 'delAllTagBOnly', name: TAG_B_ONLY, isPinned: false, createdAt: now }
	]);
	await db.insert(noteTags).values([
		{ noteId: NOTE_A1, tagId: 'delAllTagAOnly' },
		{ noteId: NOTE_A1, tagId: 'delAllTagShared' },
		{ noteId: NOTE_B1, tagId: 'delAllTagShared' },
		{ noteId: NOTE_B1, tagId: 'delAllTagBOnly' }
	]);
	await db.insert(noteLinks).values([
		{ id: 'delAllLinkA', sourceNoteId: NOTE_A1, targetNoteId: NOTE_A2, createdAt: now },
		{ id: 'delAllLinkB', sourceNoteId: NOTE_B1, targetNoteId: NOTE_B2, createdAt: now }
	]);
	await db.insert(attachments).values([
		{
			id: ATTACH_A,
			userId: USER_A,
			fileName: 'a.png',
			filePath: `/uploads/${ATTACH_A}.png`,
			mimeType: 'image/png',
			fileSize: 100,
			createdAt: now
		},
		{
			id: ATTACH_B,
			userId: USER_B,
			fileName: 'b.png',
			filePath: `/uploads/${ATTACH_B}.png`,
			mimeType: 'image/png',
			fileSize: 100,
			createdAt: now
		}
	]);
	await db.insert(noteAttachments).values([
		{ noteId: NOTE_A1, attachmentId: ATTACH_A },
		{ noteId: NOTE_B1, attachmentId: ATTACH_B }
	]);
	await db.insert(timeline).values([
		{ id: 'delAllTlA', userId: USER_A, noteId: NOTE_A1, type: 'note_created', createdAt: now },
		{ id: 'delAllTlB', userId: USER_B, noteId: NOTE_B1, type: 'note_created', createdAt: now }
	]);
	await db.insert(userSettings).values({ userId: USER_A, themeMode: 'dark' });
	await db.insert(noteEmbeddings).values([
		{
			noteId: NOTE_A1,
			model: 'test-model',
			contentHash: 'hash-a',
			embedding: '[]',
			updatedAt: now
		},
		{
			noteId: NOTE_B1,
			model: 'test-model',
			contentHash: 'hash-b',
			embedding: '[]',
			updatedAt: now
		}
	]);
	await db.insert(noteNotificationQueue).values([
		{ noteId: NOTE_A1, kind: 'published', createdAt: now },
		{ noteId: NOTE_B1, kind: 'published', createdAt: now }
	]);
});

afterAll(async () => {
	await cleanup();
});

describe('POST /api/notes/delete-all', () => {
	it('未認証は 401 で何も消さない', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(null);
		const res = await deleteAllNotes(makeEvent({ confirm: true, confirmText: 'DELETE' }) as never);
		expect(res.status).toBe(401);

		const rows = await db.select().from(notes).where(eq(notes.userId, USER_A));
		expect(rows).toHaveLength(4);
		expect(storageDelete).not.toHaveBeenCalled();
	});

	it('確認（confirm:true と DELETE）が不正なら 400 で何も消さない', async () => {
		mockAuth.api.getSession.mockResolvedValue(mockSessionFor(USER_A, EMAIL_A));

		for (const body of [
			{},
			{ confirm: false, confirmText: 'DELETE' },
			{ confirm: 'true', confirmText: 'DELETE' },
			{ confirm: true },
			{ confirm: true, confirmText: '' },
			{ confirm: true, confirmText: 'delete' },
			{ confirm: true, confirmText: 'REMOVE' },
			{ confirm: true, confirmText: 123 },
			'not json'
		]) {
			const res = await deleteAllNotes(makeEvent(body) as never);
			expect(res.status, JSON.stringify(body)).toBe(400);
		}

		const rows = await db.select().from(notes).where(eq(notes.userId, USER_A));
		expect(rows).toHaveLength(4);
		expect(storageDelete).not.toHaveBeenCalled();
	});

	it('本人の全ノートと関連データを削除し、他ユーザー・タグ・設定・アカウントは残す', async () => {
		mockAuth.api.getSession.mockResolvedValue(mockSessionFor(USER_A, EMAIL_A));
		const res = await deleteAllNotes(makeEvent({ confirm: true, confirmText: 'DELETE' }) as never);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true, deletedNotes: 4 });

		const aNoteIds = [NOTE_A1, NOTE_A2, NOTE_A3, NOTE_A4];

		// 自分のノートは全ステータスとも消える
		expect(await db.select().from(notes).where(eq(notes.userId, USER_A))).toHaveLength(0);
		// 関連データも残らない
		expect(await db.select().from(noteTags).where(inArray(noteTags.noteId, aNoteIds))).toHaveLength(
			0
		);
		expect(
			await db.select().from(noteLinks).where(inArray(noteLinks.sourceNoteId, aNoteIds))
		).toHaveLength(0);
		expect(
			await db.select().from(noteAttachments).where(inArray(noteAttachments.noteId, aNoteIds))
		).toHaveLength(0);
		expect(await db.select().from(attachments).where(eq(attachments.userId, USER_A))).toHaveLength(
			0
		);
		expect(await db.select().from(timeline).where(eq(timeline.userId, USER_A))).toHaveLength(0);
		expect(
			await db.select().from(noteEmbeddings).where(inArray(noteEmbeddings.noteId, aNoteIds))
		).toHaveLength(0);
		expect(
			await db
				.select()
				.from(noteNotificationQueue)
				.where(inArray(noteNotificationQueue.noteId, aNoteIds))
		).toHaveLength(0);

		// 添付ファイルの実体も消す（相手のファイルには触らない）
		expect(storageDelete).toHaveBeenCalledTimes(1);
		expect(storageDelete).toHaveBeenCalledWith(`/uploads/${ATTACH_A}.png`);

		// アカウント・設定・タグ自体は残る
		expect(await db.select().from(user).where(eq(user.id, USER_A))).toHaveLength(1);
		expect(
			await db.select().from(userSettings).where(eq(userSettings.userId, USER_A))
		).toHaveLength(1);
		const remainingTags = await db
			.select({ name: tags.name })
			.from(tags)
			.where(inArray(tags.name, [TAG_A_ONLY, TAG_SHARED, TAG_B_ONLY]));
		expect(remainingTags.map((t) => t.name).sort()).toEqual(
			[TAG_A_ONLY, TAG_B_ONLY, TAG_SHARED].sort()
		);

		// 他ユーザーのデータは無傷
		expect(await db.select().from(notes).where(eq(notes.userId, USER_B))).toHaveLength(2);
		expect(
			await db.select().from(noteLinks).where(eq(noteLinks.sourceNoteId, NOTE_B1))
		).toHaveLength(1);
		expect(await db.select().from(noteTags).where(eq(noteTags.noteId, NOTE_B1))).toHaveLength(2);
		expect(await db.select().from(attachments).where(eq(attachments.id, ATTACH_B))).toHaveLength(1);
		expect(
			await db.select().from(noteAttachments).where(eq(noteAttachments.noteId, NOTE_B1))
		).toHaveLength(1);
		expect(await db.select().from(timeline).where(eq(timeline.userId, USER_B))).toHaveLength(1);
		expect(
			await db.select().from(noteEmbeddings).where(eq(noteEmbeddings.noteId, NOTE_B1))
		).toHaveLength(1);
		expect(
			await db.select().from(noteNotificationQueue).where(eq(noteNotificationQueue.noteId, NOTE_B1))
		).toHaveLength(1);
	});

	it('ノートが0件でも 200 で完了し、2回目も他ユーザーのノートを消さない', async () => {
		mockAuth.api.getSession.mockResolvedValue(mockSessionFor(USER_A, EMAIL_A));
		const res = await deleteAllNotes(makeEvent({ confirm: true, confirmText: 'DELETE' }) as never);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true, deletedNotes: 0 });
		expect(storageDelete).toHaveBeenCalledTimes(1);
		expect(await db.select().from(notes).where(eq(notes.userId, USER_B))).toHaveLength(2);
	});
});
