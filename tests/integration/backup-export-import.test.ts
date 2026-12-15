import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { ulid } from 'ulid';
import JSZip from 'jszip';
import { db } from '$lib/server/db';
import { notes, tags, noteTags, user } from '$lib/server/db/schema';
import { eq, inArray } from 'drizzle-orm';
import type { RequestEvent } from '@sveltejs/kit';
import { GET as exportGet } from '../../src/routes/api/export/+server';
import { POST as importPost } from '../../src/routes/api/import/sazanami/+server';

const { mockAuth } = vi.hoisted(() => ({
	mockAuth: { api: { getSession: vi.fn() } }
}));
vi.mock('$lib/server/auth', () => ({ createAuth: vi.fn(() => mockAuth) }));

const USER_ID = 'backupTestUser';

const mockSession = {
	user: {
		id: USER_ID,
		email: 'backup-test@example.com',
		name: 'Backup Test',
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

function requestEvent(url: string, method: string, body?: unknown) {
	const request = new Request(url, {
		method,
		headers: { 'Content-Type': 'application/json' },
		body: body === undefined ? undefined : JSON.stringify(body)
	});
	return {
		request,
		url: new URL(request.url),
		params: {},
		cookies: { get: vi.fn(), set: vi.fn(), delete: vi.fn(), serialize: vi.fn(), getAll: vi.fn() },
		fetch: vi.fn(),
		getClientAddress: vi.fn(() => '127.0.0.1'),
		locals: { user: mockSession.user, session: mockSession.session, auth: mockAuth.api },
		platform: { env: {} },
		route: { id: '/api/export' },
		setHeaders: vi.fn(),
		isDataRequest: false,
		isSubRequest: false
	} as unknown as RequestEvent;
}

const NOTE_BOX = 'backupNoteBox01';
const NOTE_INBOX = 'backupNoteInbox1';
const NOTE_REPLY = 'backupNoteReply1';

async function cleanup() {
	const ids = [NOTE_BOX, NOTE_INBOX, NOTE_REPLY, 'backupNoteNew01'];
	await db.delete(noteTags).where(inArray(noteTags.noteId, ids));
	await db.delete(notes).where(inArray(notes.id, ids));
	await db.delete(tags).where(eq(tags.name, 'backup-test-tag'));
	await db.delete(user).where(eq(user.id, USER_ID));
}

beforeAll(async () => {
	await cleanup();
	await db
		.insert(user)
		.values({
			id: USER_ID,
			email: 'backup-test@example.com',
			name: 'Backup Test',
			emailVerified: false,
			twoFactorEnabled: false,
			createdAt: new Date(),
			updatedAt: new Date()
		})
		.onConflictDoNothing();

	const now = new Date();
	const doc = JSON.stringify({ type: 'doc', content: [{ type: 'paragraph' }] });
	await db.insert(notes).values([
		{
			id: NOTE_BOX,
			userId: USER_ID,
			title: 'バックアップ対象',
			slug: 'backup-target',
			content: '本文 [[リンク先]]\n',
			contentDoc: doc,
			status: 'box',
			isPublic: true,
			isPinned: true,
			createdAt: now,
			updatedAt: now
		},
		{
			id: NOTE_INBOX,
			userId: USER_ID,
			title: '',
			slug: 'inbox-slug',
			content: '走り書き',
			status: 'inbox',
			createdAt: now,
			updatedAt: now
		},
		{
			id: NOTE_REPLY,
			userId: USER_ID,
			title: '',
			slug: 'reply-slug',
			content: '返信',
			status: 'inbox',
			parentId: NOTE_INBOX,
			createdAt: now,
			updatedAt: now
		}
	]);

	const tagId = ulid();
	await db
		.insert(tags)
		.values({ id: tagId, name: 'backup-test-tag', isPinned: true, createdAt: now });
	await db.insert(noteTags).values({ noteId: NOTE_BOX, tagId });

	mockAuth.api.getSession.mockResolvedValue(mockSession);
});

afterAll(async () => {
	await cleanup();
});

describe('GET /api/export', () => {
	it('未認証は401', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(null);
		const res = await exportGet(
			requestEvent('http://localhost/api/export?format=sazanami', 'GET') as never
		);
		expect(res.status).toBe(401);
	});

	it('Sazanami形式は本文・状態・タグ・親子関係を含むJSONを返す', async () => {
		const res = await exportGet(
			requestEvent('http://localhost/api/export?format=sazanami', 'GET') as never
		);
		expect(res.status).toBe(200);
		expect(res.headers.get('content-disposition')).toContain('attachment');
		const backup = (await res.json()) as {
			format: string;
			version: number;
			tags: { name: string; pinned: boolean }[];
			notes: {
				id: string;
				title: string;
				content: string;
				status: string;
				isPublic: boolean;
				isPinned: boolean;
				parentId: string | null;
				contentDoc: string | null;
				tags: string[];
			}[];
		};

		expect(backup.format).toBe('sazanami-backup');
		expect(backup.version).toBe(1);
		const byId = new Map(backup.notes.map((n) => [n.id, n]));
		expect(byId.get(NOTE_BOX)).toMatchObject({
			title: 'バックアップ対象',
			status: 'box',
			isPublic: true,
			isPinned: true,
			tags: ['backup-test-tag'],
			parentId: null
		});
		expect(byId.get(NOTE_REPLY)?.parentId).toBe(NOTE_INBOX);
		expect(byId.get(NOTE_BOX)?.contentDoc).toBe(
			JSON.stringify({ type: 'doc', content: [{ type: 'paragraph' }] })
		);
		expect(backup.tags).toContainEqual({ name: 'backup-test-tag', pinned: true });
	});

	it('Obsidian形式はfrontmatter付きの.mdをZIPで返す', async () => {
		const res = await exportGet(
			requestEvent('http://localhost/api/export?format=obsidian', 'GET') as never
		);
		expect(res.status).toBe(200);
		expect(res.headers.get('content-type')).toContain('application/zip');
		expect(res.headers.get('x-sazanami-attachments')).toBe('skipped');

		const zip = await JSZip.loadAsync(await res.arrayBuffer());
		const mdFiles = Object.keys(zip.files).filter((name) => name.endsWith('.md'));
		expect(mdFiles.length).toBeGreaterThanOrEqual(3);

		const target = mdFiles.find((name) => name.startsWith('バックアップ対象'));
		expect(target).toBeDefined();
		const content = await zip.files[target!].async('string');
		expect(content).toContain('title: "バックアップ対象"');
		expect(content).toContain('本文 [[リンク先]]');
		expect(content).toContain('- "backup-test-tag"');
	});
});

describe('POST /api/import/sazanami', () => {
	it('Sazanami形式でないJSONは400', async () => {
		const res = await importPost(
			requestEvent('http://localhost/api/import/sazanami', 'POST', { hello: 1 }) as never
		);
		expect(res.status).toBe(400);
	});

	it('既存ノートは更新し、新しいIDは追加する（タグ・返信関係も復元）', async () => {
		const body = {
			format: 'sazanami-backup',
			version: 1,
			exportedAt: new Date().toISOString(),
			tags: [{ name: 'backup-test-tag', pinned: true }],
			notes: [
				{
					id: NOTE_BOX,
					title: 'バックアップ対象',
					slug: 'backup-target',
					content: 'インポートで更新した本文',
					status: 'box',
					isPublic: true,
					isPinned: true,
					parentId: null,
					context: '文脈',
					createdAt: new Date().toISOString(),
					updatedAt: new Date().toISOString(),
					tags: ['backup-test-tag']
				},
				{
					id: 'backupNoteNew01',
					title: '新規追加ノート',
					slug: '',
					content: '新しい',
					status: 'inbox',
					isPublic: false,
					isPinned: false,
					parentId: NOTE_INBOX,
					context: null,
					createdAt: new Date().toISOString(),
					updatedAt: new Date().toISOString(),
					tags: []
				}
			]
		};

		const res = await importPost(
			requestEvent('http://localhost/api/import/sazanami', 'POST', body) as never
		);
		expect(res.status).toBe(200);
		const result = (await res.json()) as { imported: number; updated: number; failed: number };
		expect(result).toMatchObject({ imported: 1, updated: 1, failed: 0 });

		const updatedRow = await db.select().from(notes).where(eq(notes.id, NOTE_BOX));
		expect(updatedRow[0].content).toBe('インポートで更新した本文');
		expect(updatedRow[0].context).toBe('文脈');

		const newRow = await db.select().from(notes).where(eq(notes.id, 'backupNoteNew01'));
		expect(newRow).toHaveLength(1);
		expect(newRow[0].parentId).toBe(NOTE_INBOX);
		expect(newRow[0].userId).toBe(USER_ID);
	});
});
