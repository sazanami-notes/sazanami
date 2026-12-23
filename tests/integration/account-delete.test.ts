import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { ulid } from 'ulid';
import { and, eq, inArray } from 'drizzle-orm';
import type { RequestEvent } from '@sveltejs/kit';
import type { User, Session } from 'better-auth';
import { db } from '$lib/server/db';
import {
	user,
	session,
	account,
	verification,
	passkey,
	twoFactor,
	notes,
	tags,
	noteTags,
	noteLinks,
	attachments,
	noteAttachments,
	timeline,
	themes,
	userSettings,
	apiTokens,
	linkPreviews,
	noteEmbeddings,
	userWebhooks,
	noteNotificationQueue
} from '$lib/server/db/schema';
import { DELETE as deleteAccount } from '../../src/routes/api/account/+server';

const { mockAuth } = vi.hoisted(() => ({
	mockAuth: { api: { getSession: vi.fn() } }
}));
vi.mock('$lib/server/auth', () => ({ createAuth: vi.fn(() => mockAuth) }));

const USER_A = 'deleteUserA';
const USER_B = 'deleteUserB';
const EMAIL_A = 'delete-a@example.com';
const EMAIL_B = 'delete-b@example.com';

const NOTE_A1 = 'deleteNoteA1';
const NOTE_A2 = 'deleteNoteA2';
const NOTE_B = 'deleteNoteB1';
const TAG_A_ONLY = 'delete-only-a-tag';
const TAG_SHARED = 'delete-shared-tag';
const TAG_B_ONLY = 'delete-only-b-tag';
const ATTACH_A = 'deleteAttachA';
const ATTACH_B = 'deleteAttachB';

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

function makeCookies() {
	return {
		get: vi.fn(),
		set: vi.fn(),
		delete: vi.fn(),
		serialize: vi.fn(),
		getAll: vi.fn()
	};
}

function makeEvent(body: unknown, cookies = makeCookies()) {
	const request = new Request('http://localhost/api/account', {
		method: 'DELETE',
		headers: { 'Content-Type': 'application/json' },
		body: typeof body === 'string' ? body : JSON.stringify(body)
	});
	const event = {
		request,
		url: new URL(request.url),
		params: {},
		cookies,
		fetch: vi.fn(),
		getClientAddress: vi.fn(() => '127.0.0.1'),
		locals: {},
		platform: { env: {} },
		route: { id: '/api/account' },
		setHeaders: vi.fn(),
		isDataRequest: false,
		isSubRequest: false
	} as unknown as RequestEvent;
	return { event, cookies };
}

beforeAll(async () => {
	await cleanup();
	const now = new Date();

	await db.insert(user).values([
		{ id: USER_A, name: 'Delete A', email: EMAIL_A, emailVerified: true },
		{ id: USER_B, name: 'Delete B', email: EMAIL_B, emailVerified: true }
	]);

	// better-auth 系
	await db.insert(session).values([
		{
			id: 'sessA',
			userId: USER_A,
			token: 'token-a',
			expiresAt: new Date(now.getTime() + 86400000),
			createdAt: now,
			updatedAt: now
		},
		{
			id: 'sessB',
			userId: USER_B,
			token: 'token-b',
			expiresAt: new Date(now.getTime() + 86400000),
			createdAt: now,
			updatedAt: now
		}
	]);
	await db.insert(account).values([
		{
			id: 'accA',
			accountId: USER_A,
			providerId: 'credential',
			userId: USER_A,
			createdAt: now,
			updatedAt: now
		},
		{
			id: 'accB',
			accountId: USER_B,
			providerId: 'credential',
			userId: USER_B,
			createdAt: now,
			updatedAt: now
		}
	]);
	await db.insert(passkey).values({
		id: 'passkeyA',
		publicKey: 'pk',
		userId: USER_A,
		credentialID: 'cred-a',
		counter: 0,
		deviceType: 'singleDevice',
		backedUp: false
	});
	await db.insert(twoFactor).values({
		id: 'tfA',
		secret: 'secret',
		backupCodes: '[]',
		userId: USER_A
	});
	await db.insert(verification).values([
		{
			id: 'verA',
			identifier: EMAIL_A,
			value: 'v',
			expiresAt: now,
			createdAt: now,
			updatedAt: now
		},
		{
			id: 'verB',
			identifier: EMAIL_B,
			value: 'v',
			expiresAt: now,
			createdAt: now,
			updatedAt: now
		}
	]);

	// ノート・タグ・リンク・添付・タイムライン等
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
			id: NOTE_B,
			userId: USER_B,
			title: 'B1',
			slug: 'b1',
			content: 'B note',
			status: 'box',
			createdAt: now,
			updatedAt: now
		}
	]);
	await db.insert(tags).values([
		{ id: 'tagAOnly', name: TAG_A_ONLY, isPinned: false, createdAt: now },
		{ id: 'tagShared', name: TAG_SHARED, isPinned: true, createdAt: now },
		{ id: 'tagBOnly', name: TAG_B_ONLY, isPinned: false, createdAt: now }
	]);
	await db.insert(noteTags).values([
		{ noteId: NOTE_A1, tagId: 'tagAOnly' },
		{ noteId: NOTE_A1, tagId: 'tagShared' },
		{ noteId: NOTE_B, tagId: 'tagShared' },
		{ noteId: NOTE_B, tagId: 'tagBOnly' }
	]);
	await db.insert(noteLinks).values({
		id: 'linkA',
		sourceNoteId: NOTE_A1,
		targetNoteId: NOTE_A2,
		createdAt: now
	});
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
		{ noteId: NOTE_B, attachmentId: ATTACH_B }
	]);
	await db.insert(timeline).values([
		{ id: 'tlA', userId: USER_A, noteId: NOTE_A1, type: 'note_created', createdAt: now },
		{ id: 'tlB', userId: USER_B, noteId: NOTE_B, type: 'note_created', createdAt: now }
	]);
	await db.insert(themes).values({
		id: 'themeA',
		userId: USER_A,
		name: 'A theme',
		createdAt: now,
		updatedAt: now
	});
	await db.insert(userSettings).values({ userId: USER_A, themeMode: 'dark' });
	await db.insert(apiTokens).values({
		id: 'tokenA',
		userId: USER_A,
		name: 'MCP',
		tokenHash: 'hash-a',
		prefix: 'sznm_aaaa…',
		scopes: 'read,write',
		createdAt: now
	});
	await db.insert(linkPreviews).values({
		id: 'lpA',
		userId: USER_A,
		url: 'https://example.com/',
		fetchedAt: now
	});
	await db.insert(noteEmbeddings).values({
		noteId: NOTE_A1,
		model: 'test-model',
		contentHash: 'hash',
		embedding: '[]',
		updatedAt: now
	});
	await db
		.insert(userWebhooks)
		.values({ userId: USER_A, url: 'https://discord.com/api/webhooks/1/x' });
	await db.insert(noteNotificationQueue).values({
		noteId: NOTE_A1,
		kind: 'published',
		createdAt: now
	});
});

async function cleanup() {
	await db
		.delete(noteNotificationQueue)
		.where(inArray(noteNotificationQueue.noteId, [NOTE_A1, NOTE_A2, NOTE_B]));
	await db.delete(noteEmbeddings).where(inArray(noteEmbeddings.noteId, [NOTE_A1, NOTE_A2, NOTE_B]));
	await db
		.delete(noteAttachments)
		.where(inArray(noteAttachments.noteId, [NOTE_A1, NOTE_A2, NOTE_B]));
	await db.delete(noteLinks).where(inArray(noteLinks.sourceNoteId, [NOTE_A1, NOTE_A2, NOTE_B]));
	await db.delete(noteTags).where(inArray(noteTags.noteId, [NOTE_A1, NOTE_A2, NOTE_B]));
	await db.delete(timeline).where(inArray(timeline.userId, [USER_A, USER_B]));
	await db.delete(attachments).where(inArray(attachments.userId, [USER_A, USER_B]));
	await db.delete(notes).where(inArray(notes.id, [NOTE_A1, NOTE_A2, NOTE_B]));
	await db.delete(tags).where(inArray(tags.name, [TAG_A_ONLY, TAG_SHARED, TAG_B_ONLY]));
	await db.delete(themes).where(inArray(themes.userId, [USER_A, USER_B]));
	await db.delete(userSettings).where(inArray(userSettings.userId, [USER_A, USER_B]));
	await db.delete(apiTokens).where(inArray(apiTokens.userId, [USER_A, USER_B]));
	await db.delete(linkPreviews).where(inArray(linkPreviews.userId, [USER_A, USER_B]));
	await db.delete(userWebhooks).where(inArray(userWebhooks.userId, [USER_A, USER_B]));
	await db.delete(passkey).where(inArray(passkey.userId, [USER_A, USER_B]));
	await db.delete(twoFactor).where(inArray(twoFactor.userId, [USER_A, USER_B]));
	await db.delete(session).where(inArray(session.userId, [USER_A, USER_B]));
	await db.delete(account).where(inArray(account.userId, [USER_A, USER_B]));
	await db.delete(verification).where(inArray(verification.identifier, [EMAIL_A, EMAIL_B]));
	await db.delete(user).where(inArray(user.id, [USER_A, USER_B]));
}

afterAll(async () => {
	await cleanup();
});

describe('DELETE /api/account', () => {
	it('未認証は 401 でデータを消さない', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(null);
		const { event } = makeEvent({ confirm: true });

		const res = await deleteAccount(event as never);
		expect(res.status).toBe(401);

		const rows = await db.select().from(user).where(eq(user.id, USER_A));
		expect(rows).toHaveLength(1);
	});

	it('confirm:true が無ければ 400 で何も消さない', async () => {
		mockAuth.api.getSession.mockResolvedValue(mockSessionFor(USER_A, EMAIL_A));

		for (const body of [{}, { confirm: false }, { confirm: 'true' }, 'not json']) {
			const { event } = makeEvent(body);
			const res = await deleteAccount(event as never);
			expect(res.status).toBe(400);
		}

		const rows = await db.select().from(user).where(eq(user.id, USER_A));
		expect(rows).toHaveLength(1);
		const noteRows = await db.select().from(notes).where(eq(notes.userId, USER_A));
		expect(noteRows).toHaveLength(2);
	});

	it('本人の全データを削除し、他ユーザーのデータと共有タグは残す', async () => {
		mockAuth.api.getSession.mockResolvedValue(mockSessionFor(USER_A, EMAIL_A));
		const { event, cookies } = makeEvent({ confirm: true });

		const res = await deleteAccount(event as never);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true });

		// セッション Cookie の削除（http/https 両方の better-auth Cookie 名）
		const deletedNames = cookies.delete.mock.calls.map((c) => c[0]);
		expect(deletedNames).toContain('better-auth.session_token');
		expect(deletedNames).toContain('__Secure-better-auth.session_token');
		expect(deletedNames).toContain('better-auth.session_data');
		expect(deletedNames).toContain('__Secure-better-auth.session_data');
		for (const call of cookies.delete.mock.calls) {
			expect(call[1]).toEqual({ path: '/' });
		}

		// ユーザー本人と認証データ
		expect(await db.select().from(user).where(eq(user.id, USER_A))).toHaveLength(0);
		expect(await db.select().from(session).where(eq(session.userId, USER_A))).toHaveLength(0);
		expect(await db.select().from(account).where(eq(account.userId, USER_A))).toHaveLength(0);
		expect(await db.select().from(passkey).where(eq(passkey.userId, USER_A))).toHaveLength(0);
		expect(await db.select().from(twoFactor).where(eq(twoFactor.userId, USER_A))).toHaveLength(0);
		expect(
			await db.select().from(verification).where(eq(verification.identifier, EMAIL_A))
		).toHaveLength(0);

		// ノートと関連データ
		expect(await db.select().from(notes).where(eq(notes.userId, USER_A))).toHaveLength(0);
		expect(
			await db
				.select()
				.from(noteTags)
				.where(inArray(noteTags.noteId, [NOTE_A1, NOTE_A2]))
		).toHaveLength(0);
		expect(
			await db
				.select()
				.from(noteLinks)
				.where(inArray(noteLinks.sourceNoteId, [NOTE_A1, NOTE_A2]))
		).toHaveLength(0);
		expect(
			await db
				.select()
				.from(noteAttachments)
				.where(inArray(noteAttachments.attachmentId, [ATTACH_A]))
		).toHaveLength(0);
		expect(await db.select().from(attachments).where(eq(attachments.userId, USER_A))).toHaveLength(
			0
		);
		expect(await db.select().from(timeline).where(eq(timeline.userId, USER_A))).toHaveLength(0);
		expect(await db.select().from(themes).where(eq(themes.userId, USER_A))).toHaveLength(0);
		expect(
			await db.select().from(userSettings).where(eq(userSettings.userId, USER_A))
		).toHaveLength(0);
		expect(await db.select().from(apiTokens).where(eq(apiTokens.userId, USER_A))).toHaveLength(0);
		expect(
			await db.select().from(linkPreviews).where(eq(linkPreviews.userId, USER_A))
		).toHaveLength(0);
		expect(
			await db.select().from(noteEmbeddings).where(eq(noteEmbeddings.noteId, NOTE_A1))
		).toHaveLength(0);
		expect(
			await db.select().from(userWebhooks).where(eq(userWebhooks.userId, USER_A))
		).toHaveLength(0);
		expect(
			await db.select().from(noteNotificationQueue).where(eq(noteNotificationQueue.noteId, NOTE_A1))
		).toHaveLength(0);

		// タグ: 本人専用タグは消え、他ユーザーと共有しているタグは残る
		const remainingTags = await db
			.select({ name: tags.name })
			.from(tags)
			.where(inArray(tags.name, [TAG_A_ONLY, TAG_SHARED, TAG_B_ONLY]));
		const names = remainingTags.map((t) => t.name).sort();
		expect(names).toEqual([TAG_B_ONLY, TAG_SHARED].sort());

		// 他ユーザーのデータは無傷
		expect(await db.select().from(user).where(eq(user.id, USER_B))).toHaveLength(1);
		expect(await db.select().from(notes).where(eq(notes.id, NOTE_B))).toHaveLength(1);
		expect(await db.select().from(attachments).where(eq(attachments.id, ATTACH_B))).toHaveLength(1);
		expect(
			await db
				.select()
				.from(noteTags)
				.where(and(eq(noteTags.noteId, NOTE_B), eq(noteTags.tagId, 'tagShared')))
		).toHaveLength(1);
		expect(
			await db.select().from(verification).where(eq(verification.identifier, EMAIL_B))
		).toHaveLength(1);

		// セッションCookieが消えた後のリクエストは 401
		mockAuth.api.getSession.mockResolvedValueOnce(null);
		const { event: nextEvent } = makeEvent({ confirm: true });
		const nextRes = await deleteAccount(nextEvent as never);
		expect(nextRes.status).toBe(401);
	});

	it('添付が無い（R2/local どちらも未設定）環境でも 200 で完了する', async () => {
		// 2人目を退会させる（プラットフォームに R2 バインディングなし）
		mockAuth.api.getSession.mockResolvedValue(mockSessionFor(USER_B, EMAIL_B));
		const { event } = makeEvent({ confirm: true });

		const res = await deleteAccount(event as never);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true });
		expect(await db.select().from(user).where(eq(user.id, USER_B))).toHaveLength(0);
		expect(await db.select().from(notes).where(eq(notes.userId, USER_B))).toHaveLength(0);
	});
});
