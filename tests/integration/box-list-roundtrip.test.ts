import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { ulid } from 'ulid';
import { db } from '$lib/server/db';
import {
	notes as notesSchema,
	noteTags,
	tags as tagsSchema,
	user as userSchema
} from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import type { ServerLoadEvent } from '@sveltejs/kit';

const { mockAuth } = vi.hoisted(() => ({ mockAuth: { api: { getSession: vi.fn() } } }));
vi.mock('$lib/server/auth', () => ({ createAuth: vi.fn(() => mockAuth) }));

const userId = ulid();
const mockSession = {
	user: { id: userId, email: 'tmp-window@example.com', name: 'tmp' },
	session: { id: ulid(), userId, token: 'tmp', expiresAt: new Date(Date.now() + 3600_000) }
};

beforeAll(async () => {
	mockAuth.api.getSession.mockResolvedValue(mockSession);
	await db.insert(userSchema).values({
		id: userId,
		name: 'tmp',
		email: 'tmp-window@example.com',
		emailVerified: true
	});
	const rows = [];
	for (let i = 0; i < 65; i++) {
		rows.push({
			id: ulid(),
			userId,
			title: `box note ${i}`,
			slug: `box-note-${i}`,
			content: `body ${i}`,
			status: 'box',
			createdAt: new Date(2024, 0, 1, 0, 0, i),
			updatedAt: new Date(2024, 0, 1, 0, 0, i)
		});
	}
	// 一覧に出ない status も混ぜて、total が box だけを数えることを確かめる
	for (let i = 0; i < 5; i++) {
		rows.push({
			id: ulid(),
			userId,
			title: `inbox note ${i}`,
			slug: `inbox-note-${i}`,
			content: 'x',
			status: 'inbox',
			createdAt: new Date(2024, 0, 1),
			updatedAt: new Date(2024, 0, 1)
		});
	}
	await db.insert(notesSchema).values(rows);

	const tagId = ulid();
	await db.insert(tagsSchema).values({ id: tagId, name: 'window-tag', createdAt: new Date() });
	await db.insert(noteTags).values({ noteId: rows[0].id, tagId });
});

afterAll(async () => {
	await db.delete(noteTags);
	await db.delete(tagsSchema);
	await db.delete(notesSchema).where(eq(notesSchema.userId, userId));
	await db.delete(userSchema).where(eq(userSchema.id, userId));
});

describe('box load: COUNT(*) OVER () と props 形状', () => {
	it('60件だけ返しつつ total は全box件数、totalCount は外に漏れない', async () => {
		const { load } = await import('../../src/routes/(app)/home/box/+page.server');
		const url = new URL('http://localhost/home/box');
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
			notes: Record<string, unknown>[];
			allTags: string[];
			total: number;
			hasMore: boolean;
			pageSize: number;
			user: unknown;
		};

		expect(data.notes).toHaveLength(60);
		expect(data.total).toBe(65);
		expect(data.hasMore).toBe(true);
		expect(data.pageSize).toBe(60);
		expect(data.notes[0]).not.toHaveProperty('totalCount');
		expect(data.notes[0]).toHaveProperty('title');
		expect(Array.isArray(data.notes[0].tags)).toBe(true);
	});
});
