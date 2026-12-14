import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { ulid } from 'ulid';
import { db } from '$lib/server/db';
import { notes, tags, noteTags, user } from '$lib/server/db/schema';
import { and, eq, inArray } from 'drizzle-orm';
import type { RequestEvent } from '@sveltejs/kit';
import {
	GET as getTags,
	PATCH as patchTags,
	DELETE as deleteTags
} from '../../src/routes/api/tags/+server';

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
		id: 'tagsTestUser',
		email: 'tags-test@example.com',
		name: 'Tags Test',
		emailVerified: false,
		twoFactorEnabled: false,
		createdAt: new Date(),
		updatedAt: new Date()
	},
	session: {
		id: ulid(),
		userId: 'tagsTestUser',
		expiresAt: new Date(Date.now() + 60 * 60 * 1000),
		createdAt: new Date(),
		updatedAt: new Date(),
		token: 'dummy-token'
	}
};

function createParams(
	url: string,
	method: string,
	session: typeof mockSession | null,
	body?: unknown
) {
	const request = new Request(url, {
		method,
		headers: { 'Content-Type': 'application/json' },
		body: body ? JSON.stringify(body) : undefined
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
		locals: {
			user: session ? session.user : null,
			session: session ? session.session : null,
			auth: mockAuth.api
		},
		platform: { env: { DB: {} } },
		route: { id: '/api/tags' },
		setHeaders: vi.fn(),
		isDataRequest: false,
		isSubRequest: false
	} as unknown as RequestEvent;
}

const USER_A = 'tagsTestUserA';
const USER_B = 'tagsTestUserB';

async function ensureUser(id: string) {
	await db
		.insert(user)
		.values({
			id,
			email: `${id}@example.com`,
			name: id,
			emailVerified: false,
			twoFactorEnabled: false,
			createdAt: new Date(),
			updatedAt: new Date()
		})
		.onConflictDoNothing();
}

async function createNote(id: string, userId: string, title: string) {
	await db.insert(notes).values({
		id,
		userId,
		title,
		slug: `${id}-slug`,
		content: '',
		createdAt: new Date(),
		updatedAt: new Date()
	});
}

async function createTag(name: string) {
	const id = ulid();
	await db.insert(tags).values({ id, name, createdAt: new Date() });
	return id;
}

async function tagNamesForNote(noteId: string) {
	const rows = await db
		.select({ name: tags.name })
		.from(noteTags)
		.innerJoin(tags, eq(noteTags.tagId, tags.id))
		.where(eq(noteTags.noteId, noteId));
	return rows.map((row) => row.name).sort();
}

describe('/api/tags', () => {
	beforeAll(async () => {
		await ensureUser(USER_A);
		await ensureUser(USER_B);
	});

	afterAll(async () => {
		const userNoteIds = await db
			.select({ id: notes.id })
			.from(notes)
			.where(inArray(notes.userId, [USER_A, USER_B]));
		const ids = userNoteIds.map((row) => row.id);
		if (ids.length > 0) {
			await db.delete(noteTags).where(inArray(noteTags.noteId, ids));
			await db.delete(notes).where(inArray(notes.id, ids));
		}
		await db.delete(user).where(inArray(user.id, [USER_A, USER_B]));
	});

	beforeEach(() => {
		mockAuth.api.getSession.mockReset();
		mockSession.user.id = USER_A;
		mockSession.session.userId = USER_A;
	});

	it('GET は未認証なら401', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(null);
		const res = await getTags(createParams('http://localhost/api/tags', 'GET', null));
		expect(res.status).toBe(401);
	});

	it('GET は自分のノートに付いたタグを件数つきで返す', async () => {
		const noteA1 = ulid();
		const noteA2 = ulid();
		const noteB1 = ulid();
		await createNote(noteA1, USER_A, 'A-1');
		await createNote(noteA2, USER_A, 'A-2');
		await createNote(noteB1, USER_B, 'B-1');

		const tagSurvey = `件数テスト-${ulid()}`;
		const tagOther = `他人タグ-${ulid()}`;
		const tagId = await createTag(tagSurvey);
		const tagIdOther = await createTag(tagOther);

		await db.insert(noteTags).values([
			{ noteId: noteA1, tagId },
			{ noteId: noteA2, tagId },
			{ noteId: noteB1, tagId: tagIdOther }
		]);

		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const res = await getTags(createParams('http://localhost/api/tags', 'GET', mockSession));
		const body = (await res.json()) as { tags: { name: string; count: number }[] };

		expect(res.status).toBe(200);
		const mine = body.tags.find((t) => t.name === tagSurvey);
		expect(mine?.count).toBe(2);
		// 他人のノートにしか付いていないタグは出ない
		expect(body.tags.some((t) => t.name === tagOther)).toBe(false);
	});

	it('PATCH はタグ名を変更できる', async () => {
		const noteId = ulid();
		await createNote(noteId, USER_A, 'rename-target');
		const from = `改名前-${ulid()}`;
		const to = `改名後-${ulid()}`;
		const tagId = await createTag(from);
		await db.insert(noteTags).values({ noteId, tagId });

		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const res = await patchTags(
			createParams('http://localhost/api/tags', 'PATCH', mockSession, { from, to })
		);
		expect(res.status).toBe(200);
		expect(await tagNamesForNote(noteId)).toEqual([to]);
		const oldRow = await db.select().from(tags).where(eq(tags.name, from));
		expect(oldRow.length).toBe(0);
	});

	it('PATCH は同名タグがある場合に統合する（重複は作らない）', async () => {
		const noteId = ulid();
		await createNote(noteId, USER_A, 'merge-target');
		const from = `統合元-${ulid()}`;
		const to = `統合先-${ulid()}`;
		const fromId = await createTag(from);
		const toId = await createTag(to);
		await db.insert(noteTags).values([
			{ noteId, tagId: fromId },
			{ noteId, tagId: toId }
		]);

		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const res = await patchTags(
			createParams('http://localhost/api/tags', 'PATCH', mockSession, { from, to })
		);
		const body = (await res.json()) as { merged?: boolean };
		expect(res.status).toBe(200);
		expect(body.merged).toBe(true);

		const names = await tagNamesForNote(noteId);
		expect(names).toEqual([to]);
		// 統合で note_tags の行が二重に増えていないこと（旧スキーマでも重複しない）
		const linkRows = await db
			.select()
			.from(noteTags)
			.where(and(eq(noteTags.noteId, noteId), eq(noteTags.tagId, toId)));
		expect(linkRows.length).toBe(1);
		const remainingFrom = await db.select().from(tags).where(eq(tags.name, from));
		expect(remainingFrom.length).toBe(0);
	});

	it('DELETE は自分のノートからタグを外し、他ユーザーの紐付けは残す', async () => {
		const noteA = ulid();
		const noteB = ulid();
		await createNote(noteA, USER_A, 'delete-a');
		await createNote(noteB, USER_B, 'delete-b');
		const name = `削除対象-${ulid()}`;
		const tagId = await createTag(name);
		await db.insert(noteTags).values([
			{ noteId: noteA, tagId },
			{ noteId: noteB, tagId }
		]);

		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const res = await deleteTags(
			createParams(
				`http://localhost/api/tags?name=${encodeURIComponent(name)}`,
				'DELETE',
				mockSession
			)
		);
		expect(res.status).toBe(200);

		expect(await tagNamesForNote(noteA)).toEqual([]);
		expect(await tagNamesForNote(noteB)).toEqual([name]);
		const row = await db.select().from(tags).where(eq(tags.name, name));
		expect(row.length).toBe(1);
	});

	it('タグ名が長すぎる場合は400', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const res = await patchTags(
			createParams('http://localhost/api/tags', 'PATCH', mockSession, {
				from: 'a',
				to: 'x'.repeat(51)
			})
		);
		expect(res.status).toBe(400);
	});

	it('存在しないタグの改名は404', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const res = await patchTags(
			createParams('http://localhost/api/tags', 'PATCH', mockSession, {
				from: `not-exist-${ulid()}`,
				to: 'somewhere'
			})
		);
		expect(res.status).toBe(404);
	});
});
