import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { ulid } from 'ulid';
import JSZip from 'jszip';
import { db } from '$lib/server/db';
import { notes, noteLinks, user as userSchema } from '$lib/server/db/schema';
import { eq, sql } from 'drizzle-orm';
import type { RequestEvent } from '@sveltejs/kit';
import { POST as cosensePost } from '../../src/routes/api/import/cosense/+server';
import { POST as notionPost } from '../../src/routes/api/import/notion/+server';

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

const USER_ID = 'importExtTestUser1';
const EXISTING_TITLE = '既存ノート';

const mockSession = {
	user: {
		id: USER_ID,
		email: 'import-ext@example.com',
		name: 'Import Ext Test',
		emailVerified: true,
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

function requestEvent(url: string, init: RequestInit) {
	const request = new Request(url, init);
	return {
		request,
		url: new URL(request.url),
		params: {},
		cookies: { get: vi.fn(), set: vi.fn(), delete: vi.fn(), serialize: vi.fn(), getAll: vi.fn() },
		fetch: vi.fn(),
		getClientAddress: vi.fn(() => '127.0.0.1'),
		locals: { user: mockSession.user, session: mockSession.session, auth: mockAuth.api },
		platform: { env: {} },
		route: { id: '/api/import' },
		setHeaders: vi.fn(),
		isDataRequest: false,
		isSubRequest: false
	} as unknown as RequestEvent;
}

function jsonRequest(url: string, body: string) {
	return requestEvent(url, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body
	});
}

async function cleanup() {
	await db.delete(noteLinks).where(sql`1=1`);
	await db.delete(notes).where(eq(notes.userId, USER_ID));
	await db.delete(userSchema).where(eq(userSchema.id, USER_ID));
}

beforeAll(async () => {
	await cleanup();
	await db
		.insert(userSchema)
		.values({
			id: USER_ID,
			email: 'import-ext@example.com',
			name: 'Import Ext Test',
			emailVerified: true,
			createdAt: new Date(),
			updatedAt: new Date()
		})
		.onConflictDoNothing();

	const now = new Date();
	await db.insert(notes).values({
		id: 'importExistingNote01',
		userId: USER_ID,
		title: EXISTING_TITLE,
		slug: 'existing-note',
		content: '元の本文',
		status: 'box',
		createdAt: now,
		updatedAt: now
	});
	mockAuth.api.getSession.mockResolvedValue(mockSession);
});

afterAll(async () => {
	await cleanup();
});

describe('POST /api/import/cosense', () => {
	it('未認証は401', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(null);
		const res = await cosensePost(
			jsonRequest('http://localhost/api/import/cosense', '{}') as never
		);
		expect(res.status).toBe(401);
	});

	it('JSONエラー時は分かりやすい400を返す', async () => {
		const res = await cosensePost(
			jsonRequest('http://localhost/api/import/cosense', '{not json') as never
		);
		expect(res.status).toBe(400);
		const body = (await res.json()) as { message: string };
		expect(body.message).toContain('JSON');
	});

	it('Cosense JSONをノート化し、リンク解決・重複スキップ・日時の反映を行う', async () => {
		const exportJson = {
			name: 'test-project',
			displayName: 'Test Project',
			exported: 1700000000,
			pages: [
				{
					title: 'Alpha',
					id: 'a',
					created: 1700000000,
					updated: 1700000100,
					lines: [
						'Alpha',
						'こんにちは',
						' 子項目',
						'[Beta] と [Beta 別名]',
						'```js',
						'const x = [1];',
						'```'
					]
				},
				{
					title: 'Beta',
					id: 'b',
					created: 1700000000,
					updated: 1700000200,
					lines: ['Beta', 'Alpha へ']
				},
				{
					title: EXISTING_TITLE,
					id: 'c',
					lines: [EXISTING_TITLE, '上書きしない']
				}
			]
		};

		const res = await cosensePost(
			jsonRequest('http://localhost/api/import/cosense', JSON.stringify(exportJson)) as never
		);
		expect(res.status).toBe(200);
		const body = (await res.json()) as {
			success: boolean;
			imported: number;
			skipped: number;
			failed: number;
		};
		expect(body).toMatchObject({ success: true, imported: 2, skipped: 1, failed: 0 });

		const rows = await db.select().from(notes).where(eq(notes.userId, USER_ID));
		const alpha = rows.find((row) => row.title === 'Alpha');
		const beta = rows.find((row) => row.title === 'Beta');
		const existing = rows.find((row) => row.title === EXISTING_TITLE);
		expect(alpha).toBeDefined();
		expect(beta).toBeDefined();
		expect(existing?.content).toBe('元の本文');
		expect(alpha?.status).toBe('box');
		expect(alpha?.content).toBe(
			[
				'- こんにちは',
				'  - 子項目',
				'[[Beta]] と [[Beta|別名]]',
				'```js',
				'const x = [1];',
				'```'
			].join('\n')
		);
		expect(alpha?.createdAt.toISOString()).toBe(new Date(1700000000 * 1000).toISOString());
		expect(alpha?.updatedAt.toISOString()).toBe(new Date(1700000100 * 1000).toISOString());
		expect(beta?.content).toBe('Alpha へ');

		const links = await db.select().from(noteLinks).where(eq(noteLinks.sourceNoteId, alpha!.id));
		expect(links).toHaveLength(1);
		expect(links[0].targetNoteId).toBe(beta!.id);

		// 2回目は全件既存タイトルになってスキップされ、上書きされない
		const again = await cosensePost(
			jsonRequest('http://localhost/api/import/cosense', JSON.stringify(exportJson)) as never
		);
		const againBody = (await again.json()) as {
			imported: number;
			skipped: number;
			failed: number;
		};
		expect(againBody).toMatchObject({ imported: 0, skipped: 3, failed: 0 });
		const after = await db.select().from(notes).where(eq(notes.userId, USER_ID));
		expect(after).toHaveLength(3);
	});
});

describe('POST /api/import/notion', () => {
	it('ZIP内のMarkdownをノート化し、CSV件数を返す', async () => {
		const zip = new JSZip();
		zip.file(
			'Export/Project 0123456789abcdef0123456789abcdef.md',
			[
				'# Project',
				'',
				'<aside>',
				'💡 メモ — テスト',
				'</aside>',
				'',
				'- [ ] タスク',
				'- [x] 完了',
				''
			].join('\n')
		);
		zip.file(
			'Export/Project 0123456789abcdef0123456789abcdef/Child fedcba9876543210fedcba9876543210.md',
			'子ページ本文 [[Project]]'
		);
		zip.file('Export/Database 11111111111111111111111111111111.csv', 'Name\nfoo');
		const buffer = await zip.generateAsync({ type: 'arraybuffer' });

		const formData = new FormData();
		formData.append('file', new File([buffer], 'notion-export.zip', { type: 'application/zip' }));
		const res = await notionPost(
			requestEvent('http://localhost/api/import/notion', {
				method: 'POST',
				body: formData
			}) as never
		);
		expect(res.status).toBe(200);
		const body = (await res.json()) as {
			success: boolean;
			imported: number;
			skipped: number;
			failed: number;
			csvCount: number;
		};
		expect(body).toMatchObject({ success: true, imported: 2, skipped: 0, failed: 0, csvCount: 1 });

		const rows = await db.select().from(notes).where(eq(notes.userId, USER_ID));
		const project = rows.find((row) => row.title === 'Project');
		const child = rows.find((row) => row.title === 'Child');
		expect(project).toBeDefined();
		expect(child).toBeDefined();
		expect(project?.content).toBe(
			['# Project', '', '> 💡 メモ - テスト', '', '- [ ] タスク', '- [x] 完了'].join('\n')
		);

		const links = await db.select().from(noteLinks).where(eq(noteLinks.sourceNoteId, child!.id));
		expect(links).toHaveLength(1);
		expect(links[0].targetNoteId).toBe(project!.id);

		// 2回目は重複スキップ
		const formData2 = new FormData();
		formData2.append('file', new File([buffer], 'notion-export.zip', { type: 'application/zip' }));
		const again = await notionPost(
			requestEvent('http://localhost/api/import/notion', {
				method: 'POST',
				body: formData2
			}) as never
		);
		const againBody = (await again.json()) as { imported: number; skipped: number };
		expect(againBody).toMatchObject({ imported: 0, skipped: 2 });
	});

	it('ZIPでないファイルは400', async () => {
		const formData = new FormData();
		formData.append('file', new File(['plain text'], 'bad.zip', { type: 'application/zip' }));
		const res = await notionPost(
			requestEvent('http://localhost/api/import/notion', {
				method: 'POST',
				body: formData
			}) as never
		);
		expect(res.status).toBe(400);
		const body = (await res.json()) as { message: string };
		expect(body.message).toContain('ZIP');
	});

	it('ファイル未指定は400', async () => {
		const formData = new FormData();
		const res = await notionPost(
			requestEvent('http://localhost/api/import/notion', {
				method: 'POST',
				body: formData
			}) as never
		);
		expect(res.status).toBe(400);
	});

	it('未認証は401', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(null);
		const formData = new FormData();
		const res = await notionPost(
			requestEvent('http://localhost/api/import/notion', {
				method: 'POST',
				body: formData
			}) as never
		);
		expect(res.status).toBe(401);
	});
});
