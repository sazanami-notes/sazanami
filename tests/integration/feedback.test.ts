import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { ulid } from 'ulid';
import { db } from '$lib/server/db';
import { feedback, user } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import type { RequestEvent } from '@sveltejs/kit';

import { POST as postFeedback } from '../../src/routes/api/feedback/+server';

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

const USER_ID = ulid();
const OTHER_ID = ulid();

const mockSession = {
	user: {
		id: USER_ID,
		email: `feedback-${USER_ID}@example.com`,
		name: 'Feedback User',
		emailVerified: false,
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

type EventOptions = {
	session?: typeof mockSession | null;
	body?: unknown;
	platform?: Record<string, unknown>;
};

function createEvent(options: EventOptions = {}): never {
	const { session = mockSession, body, platform = { env: {} } } = options;
	const request = new Request('https://sazanami.test/api/feedback', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: body === undefined ? undefined : JSON.stringify(body)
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
		platform,
		route: { id: '/api/feedback' },
		setHeaders: vi.fn(),
		isDataRequest: false,
		isSubRequest: false
	} as unknown as RequestEvent as never;
}

async function callPost(options: EventOptions = {}) {
	return postFeedback(createEvent(options));
}

async function rowsForUser(userId = USER_ID) {
	return db.select().from(feedback).where(eq(feedback.userId, userId));
}

async function insertFeedback(options: { userId?: string; body?: string; createdAt?: Date } = {}) {
	const [row] = await db
		.insert(feedback)
		.values({
			userId: options.userId ?? USER_ID,
			body: options.body ?? '既存フィードバック',
			pageUrl: '/home',
			createdAt: options.createdAt ?? new Date(),
			status: 'new'
		})
		.returning();
	return row;
}

describe('POST /api/feedback', () => {
	const originalWebhookUrl = process.env.FEEDBACK_WEBHOOK_URL;

	beforeAll(async () => {
		const now = new Date();
		await db.insert(user).values([
			{
				id: USER_ID,
				name: 'Feedback User',
				email: `feedback-${USER_ID}@example.com`,
				emailVerified: false,
				createdAt: now,
				updatedAt: now
			},
			{
				id: OTHER_ID,
				name: 'Other User',
				email: `feedback-other-${OTHER_ID}@example.com`,
				emailVerified: false,
				createdAt: now,
				updatedAt: now
			}
		]);
	});

	afterAll(async () => {
		await db.delete(feedback).where(eq(feedback.userId, USER_ID));
		await db.delete(feedback).where(eq(feedback.userId, OTHER_ID));
		await db.delete(user).where(eq(user.id, USER_ID));
		await db.delete(user).where(eq(user.id, OTHER_ID));
		if (originalWebhookUrl === undefined) {
			delete process.env.FEEDBACK_WEBHOOK_URL;
		} else {
			process.env.FEEDBACK_WEBHOOK_URL = originalWebhookUrl;
		}
	});

	beforeEach(async () => {
		await db.delete(feedback).where(eq(feedback.userId, USER_ID));
		delete process.env.FEEDBACK_WEBHOOK_URL;
		mockAuth.api.getSession.mockResolvedValue(mockSession);
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it('未認証は401で保存しない', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(null);
		const response = await callPost({ session: null, body: { body: 'ログインなし' } });
		expect(response.status).toBe(401);
		expect(await rowsForUser()).toHaveLength(0);
	});

	it('正常に保存し、ページパスは外部URLからpathのみに正規化する', async () => {
		const response = await callPost({
			body: {
				body: '  改善してほしい点があります  ',
				pageUrl: 'https://sazanami.kaedesato.work/settings/feedback?x=1#top'
			}
		});
		expect(response.status).toBe(201);
		const json = (await response.json()) as { ok: boolean; id: string };
		expect(json.ok).toBe(true);

		const rows = await rowsForUser();
		expect(rows).toHaveLength(1);
		const row = rows[0];
		expect(row.id).toBe(json.id);
		expect(row.userId).toBe(USER_ID);
		expect(row.body).toBe('改善してほしい点があります');
		expect(row.pageUrl).toBe('/settings/feedback');
		expect(row.status).toBe('new');
		expect(row.createdAt).toBeInstanceOf(Date);
	});

	it('空・長すぎる本文は400で保存しない', async () => {
		const empty = await callPost({ body: { body: '   ' } });
		expect(empty.status).toBe(400);

		const tooLong = await callPost({ body: { body: 'a'.repeat(4001) } });
		expect(tooLong.status).toBe(400);

		const tooLongPage = await callPost({
			body: { body: '本文', pageUrl: '/' + 'x'.repeat(200) }
		});
		expect(tooLongPage.status).toBe(400);

		expect(await rowsForUser()).toHaveLength(0);
	});

	it('10分以内の連続送信は429、10分を過ぎた履歴なら送信できる', async () => {
		await insertFeedback({
			body: '5分前の送信',
			createdAt: new Date(Date.now() - 5 * 60 * 1000)
		});

		const blocked = await callPost({ body: { body: '連続送信' } });
		expect(blocked.status).toBe(429);
		expect(await rowsForUser()).toHaveLength(1);

		await db.delete(feedback).where(eq(feedback.userId, USER_ID));
		await insertFeedback({
			body: '11分前の送信',
			createdAt: new Date(Date.now() - 11 * 60 * 1000)
		});

		const allowed = await callPost({ body: { body: '時間をおいた送信' } });
		expect(allowed.status).toBe(201);
		expect(await rowsForUser()).toHaveLength(2);
	});

	it('FEEDBACK_WEBHOOK_URLが未設定でも保存は成功し、fetchしない', async () => {
		const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
		vi.stubGlobal('fetch', fetchMock);

		const response = await callPost({
			body: { body: 'Webhook未設定テスト' },
			platform: { env: {} }
		});
		expect(response.status).toBe(201);
		expect(await rowsForUser()).toHaveLength(1);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('FEEDBACK_WEBHOOK_URL設定時はDiscordへ通知し、本文は800字に切る', async () => {
		const waits: Promise<unknown>[] = [];
		const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
		vi.stubGlobal('fetch', fetchMock);

		const longBody = 'あ'.repeat(900);
		const response = await callPost({
			body: { body: longBody, pageUrl: '/settings/feedback' },
			platform: {
				env: { FEEDBACK_WEBHOOK_URL: 'https://discord.com/api/webhooks/123/abc' },
				context: {
					waitUntil: (promise: Promise<unknown>) => {
						waits.push(promise);
					}
				}
			}
		});
		expect(response.status).toBe(201);
		expect(waits).toHaveLength(1);
		await Promise.all(waits);

		expect(fetchMock).toHaveBeenCalledTimes(1);
		const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe('https://discord.com/api/webhooks/123/abc');
		expect(init.method).toBe('POST');
		const payload = JSON.parse(String(init.body)) as {
			embeds: {
				description: string;
				fields: { name: string; value: string }[];
			}[];
		};
		const embed = payload.embeds[0];
		expect(embed.description.length).toBe(800);
		expect(embed.description).toBe(longBody.slice(0, 800));
		expect(embed.fields.some((field) => field.value === '/settings/feedback')).toBe(true);
		expect(embed.fields.some((field) => field.value.includes(USER_ID))).toBe(true);
	});
});
