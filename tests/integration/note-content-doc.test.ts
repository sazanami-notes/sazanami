import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { ulid } from 'ulid';
import { db } from '$lib/server/db';
import { notes, user } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import type { RequestEvent } from '@sveltejs/kit';
import { PUT as putNote } from '../../src/routes/api/notes/[id]/+server';
import { POST as postNote } from '../../src/routes/api/notes/+server';

const { mockAuth } = vi.hoisted(() => ({ mockAuth: { api: { getSession: vi.fn() } } }));
vi.mock('$lib/server/auth', () => ({ createAuth: vi.fn(() => mockAuth) }));

const USER_ID = 'contentDocTestUser';
const NOTE_ID = 'contentDocTestNote1';

const mockSession = {
	user: {
		id: USER_ID,
		email: 'content-doc@example.com',
		name: 'Content Doc Test',
		emailVerified: false,
		twoFactorEnabled: false,
		createdAt: new Date(),
		updatedAt: new Date()
	},
	session: {
		id: ulid(),
		userId: USER_ID,
		expiresAt: new Date(Date.now() + 60 * 60 * 1000),
		createdAt: new Date(),
		updatedAt: new Date(),
		token: 'dummy-token'
	}
};

function requestEvent(
	url: string,
	method: string,
	body?: unknown,
	params: Record<string, string> = {}
) {
	const request = new Request(url, {
		method,
		headers: { 'Content-Type': 'application/json' },
		body: body === undefined ? undefined : JSON.stringify(body)
	});
	return {
		request,
		url: new URL(request.url),
		params,
		cookies: { get: vi.fn(), set: vi.fn(), delete: vi.fn(), serialize: vi.fn(), getAll: vi.fn() },
		fetch: vi.fn(),
		getClientAddress: vi.fn(() => '127.0.0.1'),
		locals: { user: mockSession.user, session: mockSession.session, auth: mockAuth.api },
		platform: { env: {} },
		route: { id: '/api/notes' },
		setHeaders: vi.fn(),
		isDataRequest: false,
		isSubRequest: false
	} as unknown as RequestEvent;
}

const DOC = JSON.stringify({
	type: 'doc',
	content: [{ type: 'paragraph', content: [{ type: 'text', text: 'JSON本文' }] }]
});

async function cleanup() {
	await db.delete(notes).where(eq(notes.userId, USER_ID));
	await db.delete(user).where(eq(user.id, USER_ID));
}

beforeAll(async () => {
	await cleanup();
	await db
		.insert(user)
		.values({
			id: USER_ID,
			email: 'content-doc@example.com',
			name: 'Content Doc Test',
			emailVerified: false,
			twoFactorEnabled: false,
			createdAt: new Date(),
			updatedAt: new Date()
		})
		.onConflictDoNothing();
	await db.insert(notes).values({
		id: NOTE_ID,
		userId: USER_ID,
		title: '',
		slug: NOTE_ID,
		content: '古いMarkdown',
		status: 'inbox',
		createdAt: new Date(),
		updatedAt: new Date()
	});
	mockAuth.api.getSession.mockResolvedValue(mockSession);
});

afterAll(async () => {
	await cleanup();
});

describe('content_doc（編集の正本JSON）の保存', () => {
	it('PUTでcontentDocを保存できる', async () => {
		const res = await putNote(
			requestEvent(
				`http://localhost/api/notes/${NOTE_ID}`,
				'PUT',
				{ content: 'JSON本文', contentDoc: DOC },
				{ id: NOTE_ID }
			) as never
		);
		expect(res.status).toBe(200);
		const rows = await db.select().from(notes).where(eq(notes.id, NOTE_ID));
		expect(rows[0].content).toBe('JSON本文');
		expect(rows[0].contentDoc).toBe(DOC);
	});

	it('Markdownだけを更新したらcontent_docは消える（次回Markdownから読み直す）', async () => {
		const res = await putNote(
			requestEvent(
				`http://localhost/api/notes/${NOTE_ID}`,
				'PUT',
				{ content: 'APIから書き換えたMarkdown' },
				{ id: NOTE_ID }
			) as never
		);
		expect(res.status).toBe(200);
		const rows = await db.select().from(notes).where(eq(notes.id, NOTE_ID));
		expect(rows[0].content).toBe('APIから書き換えたMarkdown');
		expect(rows[0].contentDoc).toBeNull();
	});

	it('壊れたcontentDocは保存しない（nullとして扱う）', async () => {
		const res = await putNote(
			requestEvent(
				`http://localhost/api/notes/${NOTE_ID}`,
				'PUT',
				{ contentDoc: 'not-json' },
				{ id: NOTE_ID }
			) as never
		);
		expect(res.status).toBe(200);
		const rows = await db.select().from(notes).where(eq(notes.id, NOTE_ID));
		expect(rows[0].contentDoc).toBeNull();
	});

	it('POSTでcontentDocを一緒に保存できる', async () => {
		const res = await postNote(
			requestEvent('http://localhost/api/notes', 'POST', {
				title: 'JSONで作るノート',
				content: 'JSON本文',
				contentDoc: DOC
			}) as never
		);
		expect(res.status).toBe(201);
		const body = (await res.json()) as { id: string; contentDoc?: string | null };
		const rows = await db.select().from(notes).where(eq(notes.id, body.id));
		expect(rows[0].contentDoc).toBe(DOC);
	});
});
