import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { ulid } from 'ulid';
import { db } from '$lib/server/db';
import { notes, user, tags, noteTags } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import type { RequestEvent, ServerLoadEvent } from '@sveltejs/kit';
import { GET as getNotes } from '../../src/routes/api/notes/+server';
import { parseNoteListSort } from '$lib/server/db/note-order';

const { mockAuth } = vi.hoisted(() => ({ mockAuth: { api: { getSession: vi.fn() } } }));
vi.mock('$lib/server/auth', () => ({ createAuth: vi.fn(() => mockAuth) }));

const userId = ulid();
const mockSession = {
	user: { id: userId, email: `boxsort-${userId}@example.com`, name: 'boxsort' },
	session: { id: ulid(), userId, token: 'tmp', expiresAt: new Date(Date.now() + 3600_000) }
};

// 65件（1ページ60件を超えさせる）。更新日順と別の順（作成日・タイトル・タグ）を混ぜる。
const boxNotes: { id: string; title: string }[] = [];
const tagA = `tag-a-${ulid().slice(-6)}`;
const tagB = `tag-b-${ulid().slice(-6)}`;

function notesRequest(query: string): RequestEvent {
	const request = new Request(`http://localhost/api/notes?${query}`);
	return {
		request,
		url: new URL(request.url),
		params: {},
		cookies: { get: vi.fn(), set: vi.fn(), delete: vi.fn(), serialize: vi.fn(), getAll: vi.fn() },
		fetch: vi.fn(),
		getClientAddress: vi.fn(() => '127.0.0.1'),
		locals: { user: mockSession.user, session: mockSession.session },
		platform: { env: { DB: {} } },
		route: { id: '/api/notes' },
		setHeaders: vi.fn(),
		isDataRequest: false,
		isSubRequest: false
	} as unknown as RequestEvent;
}

beforeAll(async () => {
	mockAuth.api.getSession.mockResolvedValue(mockSession);
	await db.insert(user).values({
		id: userId,
		name: 'boxsort',
		email: `boxsort-${userId}@example.com`,
		emailVerified: true
	});

	const base = Date.UTC(2024, 0, 1);
	const rows = [];
	for (let i = 0; i < 65; i++) {
		const noteId = ulid();
		// タイトルは逆順の番号を付けて、更新日順とタイトル順をずらす
		const title = `title ${String(64 - i).padStart(2, '0')}`;
		boxNotes.push({ id: noteId, title });
		rows.push({
			id: noteId,
			userId,
			title,
			slug: `boxsort-${i}`,
			content: `body ${i}`,
			status: 'box',
			isPublic: i % 2 === 0,
			// 更新日は i が大きいほど新しい。作成日は i が小さいほど新しい（逆相関）
			createdAt: new Date(base + (64 - i) * 60_000),
			updatedAt: new Date(base + i * 60_000)
		});
	}
	await db.insert(notes).values(rows);

	// タグ: 古い（2ページ目に落ちる）ノートに付ける。全件から絞り込めて初めて出てくる配置。
	const oldNote = boxNotes[3]; // updatedAt が新しい方から数えて 60件より下（updatedAt が小さい）。isPublic=false
	const bothNote = boxNotes[4];
	await db.insert(tags).values([
		{ id: ulid(), name: tagA, isPinned: true, createdAt: new Date() },
		{ id: ulid(), name: tagB, isPinned: false, createdAt: new Date() }
	]);
	const tagRows = await db.select().from(tags);
	const idOf = (name: string) => tagRows.find((t) => t.name === name)!.id;
	await db.insert(noteTags).values([
		{ noteId: oldNote.id, tagId: idOf(tagA) },
		{ noteId: bothNote.id, tagId: idOf(tagA) },
		{ noteId: bothNote.id, tagId: idOf(tagB) }
	]);
});

afterAll(async () => {
	await db.delete(notes).where(eq(notes.userId, userId));
	await db.delete(tags).where(eq(tags.name, tagA));
	await db.delete(tags).where(eq(tags.name, tagB));
	await db.delete(user).where(eq(user.id, userId));
});

describe('parseNoteListSort', () => {
	it('既知の並び替えをすべて受け付け、未知の値は更新日降順に落とす', () => {
		expect(parseNoteListSort('title_asc')).toBe('title_asc');
		expect(parseNoteListSort('createdAt_asc')).toBe('createdAt_asc');
		expect(parseNoteListSort('updatedAt_asc')).toBe('updatedAt_asc');
		expect(parseNoteListSort('lastViewedAt_desc')).toBe('lastViewedAt_desc');
		expect(parseNoteListSort('bogus')).toBe('updatedAt_desc');
		expect(parseNoteListSort(null)).toBe('updatedAt_desc');
	});
});

describe('Box の並び替え（全件に適用）', () => {
	it('title_asc は全65件から選ぶ（読み込み済み60件の中だけではない）', async () => {
		const res = await getNotes(notesRequest('status=box&limit=60&sort=title_asc'));
		const body = (await res.json()) as {
			notes: { title: string }[];
			pagination: { total: number };
		};
		expect(body.pagination.total).toBe(65);
		// 更新日順で2ページ目に落ちる古いノート（title 64）が先頭側に来る
		expect(body.notes[0].title).toBe('title 00');
		expect(body.notes[59].title).toBe('title 59');
	});

	it('createdAt_asc は作成日順、updatedAt_asc は更新日の古い順', async () => {
		const created = await getNotes(notesRequest('status=box&limit=3&sort=createdAt_asc'));
		const createdBody = (await created.json()) as { notes: { id: string }[] };
		expect(createdBody.notes[0].id).toBe(boxNotes[64].id);

		const updated = await getNotes(notesRequest('status=box&limit=3&sort=updatedAt_asc'));
		const updatedBody = (await updated.json()) as { notes: { id: string }[] };
		expect(updatedBody.notes[0].id).toBe(boxNotes[0].id);
	});

	it('title ソートでもページ境界に重複・欠落が無い', async () => {
		const collect = async (page: number) => {
			const res = await getNotes(notesRequest(`status=box&limit=30&sort=title_asc&page=${page}`));
			const body = (await res.json()) as { notes: { id: string }[] };
			return body.notes.map((n) => n.id);
		};
		const all = [...(await collect(1)), ...(await collect(2)), ...(await collect(3))];
		expect(all).toHaveLength(65);
		expect(new Set(all).size).toBe(65);
	});

	it('既定の並び順ではピン留めしたノートが先頭に来る（他の並び順には影響しない）', async () => {
		// 一番古いノート（既定順なら末尾側）をピン留めする
		const target = boxNotes[0];
		await db.update(notes).set({ isPinned: true }).where(eq(notes.id, target.id));
		try {
			const res = await getNotes(notesRequest('status=box&limit=3'));
			const body = (await res.json()) as { notes: { id: string }[] };
			expect(body.notes[0].id).toBe(target.id);

			// タイトル順など明示的な並び順はピンで歪まない
			const byTitle = await getNotes(notesRequest('status=box&limit=3&sort=title_asc'));
			const byTitleBody = (await byTitle.json()) as { notes: { title: string }[] };
			expect(byTitleBody.notes[0].title).toBe('title 00');
		} finally {
			await db.update(notes).set({ isPinned: false }).where(eq(notes.id, target.id));
		}
	});
});

describe('タグ・公開範囲の絞り込み（全件に適用）', () => {
	it('?tag= は1ページ目に無いノートも拾う', async () => {
		const res = await getNotes(notesRequest(`status=box&tag=${tagA}&limit=60`));
		const body = (await res.json()) as { notes: { id: string }[]; pagination: { total: number } };
		expect(body.pagination.total).toBe(2);
		const ids = body.notes.map((n) => n.id).sort();
		expect(ids).toEqual([boxNotes[3].id, boxNotes[4].id].sort());
	});

	it('複数タグは AND（両方を持つノートだけ）', async () => {
		const res = await getNotes(notesRequest(`status=box&tag=${tagA}&tag=${tagB}&limit=60`));
		const body = (await res.json()) as { notes: { id: string }[]; pagination: { total: number } };
		expect(body.pagination.total).toBe(1);
		expect(body.notes[0].id).toBe(boxNotes[4].id);
	});

	it('?vis=public は公開ノートだけ、非公開はその逆', async () => {
		const pub = await getNotes(notesRequest('status=box&vis=public&limit=100'));
		const pubBody = (await pub.json()) as {
			notes: { isPublic: boolean }[];
			pagination: { total: number };
		};
		expect(pubBody.pagination.total).toBe(33);
		expect(pubBody.notes.every((n) => n.isPublic)).toBe(true);

		const priv = await getNotes(notesRequest('status=box&vis=private&limit=100'));
		const privBody = (await priv.json()) as {
			notes: { isPublic: boolean }[];
			pagination: { total: number };
		};
		expect(privBody.pagination.total).toBe(32);
		expect(privBody.notes.every((n) => !n.isPublic)).toBe(true);
	});
});

describe('Box の load はクエリ状態を返す', () => {
	it('sort / tag / vis をサーバー側で適用し、画面復元用に返す', async () => {
		const { load } = await import('../../src/routes/(app)/home/box/+page.server');
		const url = new URL(`http://localhost/home/box?sort=title_asc&tag=${tagA}&vis=private`);
		const event = {
			request: new Request(url),
			locals: { user: mockSession.user, session: mockSession.session },
			params: {},
			url,
			cookies: { get: vi.fn(), set: vi.fn(), delete: vi.fn(), serialize: vi.fn(), getAll: vi.fn() },
			fetch: vi.fn(),
			getClientAddress: () => '127.0.0.1',
			platform: undefined,
			route: { id: '/home/box' },
			setHeaders: vi.fn(),
			isDataRequest: true,
			isSubRequest: false,
			parent: async () => ({}),
			depends: vi.fn(),
			untrack: vi.fn()
		} as unknown as ServerLoadEvent;

		const data = (await load(event as unknown as Parameters<typeof load>[0])) as unknown as {
			notes: { id: string; title: string }[];
			sort: string;
			filterTags: string[];
			visibility: string;
			total: number;
		};

		expect(data.sort).toBe('title_asc');
		expect(data.filterTags).toEqual([tagA]);
		expect(data.visibility).toBe('private');
		// タグAが付くのは boxNotes[3]（private）と boxNotes[4]（public）→ private のみ残る
		expect(data.total).toBe(1);
		expect(data.notes[0].id).toBe(boxNotes[3].id);
	});
});
