import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { ulid } from 'ulid';
import { db } from '$lib/server/db';
import { notes, noteTags, tags, user } from '$lib/server/db/schema';
import { inArray } from 'drizzle-orm';
import type { RequestEvent } from '@sveltejs/kit';

import { GET as getTags, PATCH as patchTags } from '../../src/routes/api/tags/+server';
import { load as loadBox } from '../../src/routes/(app)/home/box/+page.server';
import { load as loadNoteDetail } from '../../src/routes/(app)/home/note/[id]/+page.server';

// auth モック（ルートはロード時に createAuth() を呼ぶ）
const { mockAuth } = vi.hoisted(() => ({ mockAuth: { api: { getSession: vi.fn() } } }));

vi.mock('$lib/server/auth', () => ({
	createAuth: vi.fn(() => mockAuth)
}));

const USER = `tagPinUser-${ulid()}`;

const mockSession = {
	user: {
		id: USER,
		email: 'tag-pin@example.com',
		name: 'Tag Pin',
		emailVerified: false,
		twoFactorEnabled: false,
		createdAt: new Date(),
		updatedAt: new Date()
	},
	session: {
		id: ulid(),
		userId: USER,
		expiresAt: new Date(Date.now() + 60 * 60 * 1000),
		createdAt: new Date(),
		updatedAt: new Date(),
		token: 'dummy-token'
	}
};

function createParams(url: string, method: string, body?: unknown) {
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
			user: mockSession.user,
			session: mockSession.session,
			auth: mockAuth.api
		},
		platform: { env: { DB: {} } },
		route: { id: '/api/tags' },
		setHeaders: vi.fn(),
		isDataRequest: false,
		isSubRequest: false
	} as unknown as RequestEvent;
}

const createdNoteIds: string[] = [];
const createdTagIds: string[] = [];

async function createNote(title: string) {
	const id = ulid();
	await db.insert(notes).values({
		id,
		userId: USER,
		title,
		slug: `${id}-slug`,
		content: '',
		status: 'box',
		createdAt: new Date(),
		updatedAt: new Date()
	});
	createdNoteIds.push(id);
	return id;
}

async function createTag(name: string, isPinned = false) {
	const id = ulid();
	await db.insert(tags).values({ id, name, isPinned, createdAt: new Date() });
	createdTagIds.push(id);
	return id;
}

describe('タグのピン留め', () => {
	beforeAll(async () => {
		await db.insert(user).values({
			id: USER,
			email: `${USER}@example.com`,
			name: USER,
			emailVerified: false,
			twoFactorEnabled: false,
			createdAt: new Date(),
			updatedAt: new Date()
		});
	});

	afterAll(async () => {
		if (createdNoteIds.length > 0) {
			await db.delete(noteTags).where(inArray(noteTags.noteId, createdNoteIds));
			await db.delete(notes).where(inArray(notes.id, createdNoteIds));
		}
		if (createdTagIds.length > 0) {
			await db.delete(tags).where(inArray(tags.id, createdTagIds));
		}
		await db.delete(user).where(inArray(user.id, [USER]));
	});

	it('PATCH {name, pinned} でピンを付け外しでき、GET の pinned に反映される', async () => {
		const noteId = await createNote(`ピン切替 ${ulid()}`);
		const name = `ピン対象-${ulid()}`;
		const tagId = await createTag(name);
		await db.insert(noteTags).values({ noteId, tagId });

		// 付ける
		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const onRes = await patchTags(
			createParams('http://localhost/api/tags', 'PATCH', { name, pinned: true })
		);
		expect(onRes.status).toBe(200);
		expect((await onRes.json()) as { pinned: boolean }).toMatchObject({ ok: true, pinned: true });

		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const onList = (await (
			await getTags(createParams('http://localhost/api/tags', 'GET'))
		).json()) as { tags: { name: string; count: number; pinned: boolean }[] };
		expect(onList.tags.find((t) => t.name === name)).toMatchObject({ count: 1, pinned: true });

		// 外す
		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const offRes = await patchTags(
			createParams('http://localhost/api/tags', 'PATCH', { name, pinned: false })
		);
		expect(offRes.status).toBe(200);

		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const offList = (await (
			await getTags(createParams('http://localhost/api/tags', 'GET'))
		).json()) as { tags: { name: string; count: number; pinned: boolean }[] };
		expect(offList.tags.find((t) => t.name === name)).toMatchObject({ count: 1, pinned: false });
	});

	it('PATCH {from, to} の改名はピンの有無に関係なく今までどおり動く', async () => {
		const noteId = await createNote(`ピンと改名 ${ulid()}`);
		const from = `ピン改名前-${ulid()}`;
		const to = `ピン改名後-${ulid()}`;
		const tagId = await createTag(from, true);
		await db.insert(noteTags).values({ noteId, tagId });

		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const res = await patchTags(createParams('http://localhost/api/tags', 'PATCH', { from, to }));
		expect(res.status).toBe(200);

		const rows = await db
			.select()
			.from(tags)
			.where(inArray(tags.name, [to]));
		expect(rows.length).toBe(1);
		// 改名してもピン状態は維持される
		expect(rows[0].isPinned).toBe(true);
	});

	it('Boxのタグ一覧（allTags）はピン留めしたタグだけになる', async () => {
		const noteId = await createNote(`Boxピン ${ulid()}`);
		const pinnedName = `Boxピン済み-${ulid()}`;
		const unpinnedName = `Box未ピン-${ulid()}`;
		const pinnedTagId = await createTag(pinnedName, true);
		const unpinnedTagId = await createTag(unpinnedName, false);
		await db.insert(noteTags).values([
			{ noteId, tagId: pinnedTagId },
			{ noteId, tagId: unpinnedTagId }
		]);

		mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
		const url = 'http://localhost/home/box';
		const data = (await loadBox({ request: new Request(url), url: new URL(url) } as never)) as {
			allTags: string[];
		};

		expect(data.allTags).toContain(pinnedName);
		expect(data.allTags).not.toContain(unpinnedName);
	});

	it('ノート詳細の load はピン留めしたタグを pinnedTags として返す', async () => {
		const noteId = await createNote(`詳細ピン ${ulid()}`);
		const pinnedName = `詳細ピン済み-${ulid()}`;
		const unpinnedName = `詳細未ピン-${ulid()}`;
		const pinnedTagId = await createTag(pinnedName, true);
		const unpinnedTagId = await createTag(unpinnedName, false);
		await db.insert(noteTags).values([
			{ noteId, tagId: pinnedTagId },
			{ noteId, tagId: unpinnedTagId }
		]);

		const url = `http://localhost/home/note/${noteId}`;
		const data = (await loadNoteDetail({
			params: { id: noteId },
			url: new URL(url),
			request: new Request(url),
			cookies: { get: vi.fn(), set: vi.fn(), delete: vi.fn(), serialize: vi.fn(), getAll: vi.fn() },
			locals: { user: mockSession.user, session: mockSession.session, auth: mockAuth.api },
			platform: undefined
		} as never)) as { pinnedTags: string[] };

		expect(data.pinnedTags).toContain(pinnedName);
		expect(data.pinnedTags).not.toContain(unpinnedName);
	});
});
