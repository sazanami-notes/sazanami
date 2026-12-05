import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { ulid } from 'ulid';
import { db } from '$lib/server/db';
import { notes, user } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import type { RequestEvent, ServerLoadEvent } from '@sveltejs/kit';
import { GET as getNotes } from '../../src/routes/api/notes/+server';
import { markNoteViewed } from '$lib/server/viewed';

const { mockAuth } = vi.hoisted(() => ({ mockAuth: { api: { getSession: vi.fn() } } }));
vi.mock('$lib/server/auth', () => ({ createAuth: vi.fn(() => mockAuth) }));

const userId = ulid();
const mockSession = {
	user: { id: userId, email: `viewed-${userId}@example.com`, name: 'viewed' },
	session: { id: ulid(), userId, token: 'tmp', expiresAt: new Date(Date.now() + 3600_000) }
};

const PAGE_SIZE = 60;
const boxNotes: { id: string; title: string }[] = [];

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
		name: 'viewed',
		email: `viewed-${userId}@example.com`,
		emailVerified: true
	});

	const base = Date.UTC(2024, 0, 1);
	const rows = [];
	for (let i = 0; i < 65; i++) {
		const noteId = ulid();
		boxNotes.push({ id: noteId, title: `viewed sort ${i}` });
		rows.push({
			id: noteId,
			userId,
			title: `viewed sort ${i}`,
			slug: `viewed-sort-${i}`,
			content: `body ${i}`,
			status: 'box',
			// i が大きいほど新しい更新日時（updatedAt 順と閲覧日順をずらす）
			createdAt: new Date(base + i * 60_000),
			updatedAt: new Date(base + i * 60_000)
		});
	}
	await db.insert(notes).values(rows);
});

afterAll(async () => {
	await db.delete(notes).where(eq(notes.userId, userId));
	await db.delete(user).where(eq(user.id, userId));
});

describe('閲覧日（last_viewed_at）', () => {
	it('markNoteViewed が自分のノートの last_viewed_at を更新する', async () => {
		const target = boxNotes[0];
		const updated = await markNoteViewed(userId, target.id);
		expect(updated).toBe(true);

		const rows = await db
			.select({ lastViewedAt: notes.lastViewedAt })
			.from(notes)
			.where(eq(notes.id, target.id));
		expect(rows[0].lastViewedAt).not.toBeNull();

		// 所有者が一致しないノートは更新できない（updated 0 件）
		expect(await markNoteViewed(ulid(), target.id)).toBe(false);
	});

	it('/api/notes?sort=lastViewedAt_desc は閲覧日の新しい順、未閲覧は末尾', async () => {
		// 2件を順に閲覧する（boxNotes[3] がより新しい）
		await markNoteViewed(userId, boxNotes[10].id);
		await new Promise((r) => setTimeout(r, 5));
		await markNoteViewed(userId, boxNotes[3].id);

		const response = await getNotes(notesRequest('status=box&sort=lastViewedAt_desc&limit=60'));
		expect(response.status).toBe(200);
		const body = (await response.json()) as {
			notes: { id: string; lastViewedAt: string | null }[];
			pagination: { total: number };
		};

		expect(body.pagination.total).toBe(65);
		expect(body.notes).toHaveLength(60);
		// boxNotes[3] が最新、次に boxNotes[0]（最初に閲覧）… ではなく [10]
		expect(body.notes[0].id).toBe(boxNotes[3].id);
		expect(body.notes[1].id).toBe(boxNotes[10].id);
		expect(body.notes[2].id).toBe(boxNotes[0].id);
		// 未閲覧（null）は末尾側にだけ現れる
		const firstNullIndex = body.notes.findIndex((n) => !n.lastViewedAt);
		expect(firstNullIndex).toBe(3);
		expect(body.notes.slice(firstNullIndex).every((n) => !n.lastViewedAt)).toBe(true);
	});

	it('閲覧日ソートでも2ページ目との重複が無い（2段キー）', async () => {
		const collect = async (page: number, limit: number) => {
			const response = await getNotes(
				notesRequest(`status=box&sort=lastViewedAt_desc&limit=${limit}&page=${page}`)
			);
			const body = (await response.json()) as { notes: { id: string }[] };
			return body.notes.map((n) => n.id);
		};

		const page1 = await collect(1, 30);
		const page2 = await collect(2, 30);
		const page3 = await collect(3, 30);

		const all = [...page1, ...page2, ...page3];
		expect(all).toHaveLength(65);
		expect(new Set(all).size).toBe(65);
		expect(new Set([...page1, ...page2]).size).toBe(60);
		expect(new Set(all)).toEqual(new Set(boxNotes.map((n) => n.id)));
	});

	it('sort 未指定は従来どおり更新日の新しい順', async () => {
		const response = await getNotes(notesRequest(`status=box&limit=${PAGE_SIZE}`));
		const body = (await response.json()) as { notes: { id: string }[] };
		expect(body.notes[0].id).toBe(boxNotes[64].id);
	});

	it('Box の load も ?sort=lastViewedAt_desc を反映する', async () => {
		const { load } = await import('../../src/routes/(app)/home/box/+page.server');
		const url = new URL('http://localhost/home/box?sort=lastViewedAt_desc');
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
			notes: { id: string; lastViewedAt: Date | null }[];
			sort: string;
		};

		expect(data.sort).toBe('lastViewedAt_desc');
		expect(data.notes[0].id).toBe(boxNotes[3].id);
		expect(data.notes[2].id).toBe(boxNotes[0].id);
		expect(data.notes[3].lastViewedAt).toBeNull();
	});
});
