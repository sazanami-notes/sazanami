import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { ulid } from 'ulid';
import { db } from '$lib/server/db';
import { apiTokens, noteNotificationQueue, notes, user, userWebhooks } from '$lib/server/db/schema';
import { and, eq, isNull } from 'drizzle-orm';
import { sendNotificationDigest } from '$lib/server/notify-webhook';
import { generateRawToken, sha256Hex } from '$lib/server/api-auth';
import { POST as createNoteV1 } from '../../src/routes/api/v1/notes/+server';
import { PUT as updateNoteV1 } from '../../src/routes/api/v1/notes/[id]/+server';
import { PUT as updateNoteInternal } from '../../src/routes/api/notes/[id]/+server';
import { POST as changeStatus } from '../../src/routes/api/notes/[id]/status/+server';

// 内部API（セッションCookie前提）の認証をモックする。
// v1 は Bearer トークン経路なのでこのモックを通らない。
const { mockAuth } = vi.hoisted(() => ({
	mockAuth: { api: { getSession: vi.fn() } }
}));

vi.mock('$lib/server/auth', () => ({ createAuth: vi.fn(() => mockAuth) }));

const WEBHOOK_URL = 'https://discord.com/api/webhooks/1234567890/abcdef';
const userId = ulid();
const writeToken = generateRawToken();

const mockSession = {
	user: {
		id: userId,
		email: 'webhook@example.com',
		name: 'Webhook Test User',
		emailVerified: false,
		createdAt: new Date(),
		updatedAt: new Date()
	},
	session: {
		id: ulid(),
		userId,
		expiresAt: new Date(Date.now() + 1000 * 60 * 60),
		createdAt: new Date(),
		updatedAt: new Date(),
		token: 'session-token'
	}
};

type PlatformLike = Record<string, unknown>;

function makeEvent(
	url: string,
	method: string,
	options: {
		token?: string;
		body?: unknown;
		params?: Record<string, string>;
		platform?: PlatformLike;
	} = {}
): never {
	const headers: Record<string, string> = { 'Content-Type': 'application/json' };
	if (options.token) headers.Authorization = `Bearer ${options.token}`;
	const request = new Request(url, {
		method,
		headers,
		body: options.body === undefined ? undefined : JSON.stringify(options.body)
	});
	return {
		request,
		url: new URL(url),
		params: options.params ?? {},
		cookies: { get: vi.fn(), set: vi.fn(), delete: vi.fn() },
		locals: { user: mockSession.user, session: mockSession.session, auth: mockAuth.api },
		platform: options.platform ?? { env: {} }
	} as unknown as never;
}

/** waitUntil を捕まえる platform モック。 */
function platformWith(): { platform: PlatformLike; tasks: Promise<unknown>[] } {
	const tasks: Promise<unknown>[] = [];
	return {
		platform: { env: {}, context: { waitUntil: (p: Promise<unknown>) => tasks.push(p) } },
		tasks
	};
}

type WebhookCall = {
	url: string;
	payload: {
		embeds: { title: string; url: string; description: string; footer: { text: string } }[];
	};
};

function calls(fetchMock: ReturnType<typeof vi.fn>): WebhookCall[] {
	return (fetchMock.mock.calls as [string, RequestInit][]).map(([url, init]) => ({
		url,
		payload: JSON.parse(String(init.body))
	}));
}

describe('Discord Webhook 通知（公開・公開ノート更新）', () => {
	let fetchMock: ReturnType<typeof vi.fn>;

	beforeAll(async () => {
		const now = new Date();
		await db.insert(user).values({
			id: userId,
			name: 'Webhook Test User',
			email: `webhook-${userId}@example.com`,
			emailVerified: false,
			createdAt: now,
			updatedAt: now
		});
		await db.insert(apiTokens).values({
			id: ulid(),
			userId,
			name: 'webhook token',
			tokenHash: await sha256Hex(writeToken),
			prefix: 'sznm_webh…',
			scopes: 'read,write',
			createdAt: now
		});
	});

	afterAll(async () => {
		await db.delete(userWebhooks).where(eq(userWebhooks.userId, userId));
		await db.delete(apiTokens).where(eq(apiTokens.userId, userId));
		await db.delete(notes).where(eq(notes.userId, userId));
		await db.delete(user).where(eq(user.id, userId));
	});

	beforeEach(async () => {
		await db.delete(userWebhooks).where(eq(userWebhooks.userId, userId));
		await addWebhook(WEBHOOK_URL);
		fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
		vi.stubGlobal('fetch', fetchMock);
		mockAuth.api.getSession.mockResolvedValue(mockSession);
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	async function createNote(title: string, isPublic: boolean): Promise<string> {
		const { platform, tasks } = platformWith();
		const res = await createNoteV1(
			makeEvent('https://sazanami.test/api/v1/notes', 'POST', {
				token: writeToken,
				body: { title, status: 'box', content: '本文です', isPublic },
				platform
			})
		);
		expect(res.status).toBe(201);
		const body = (await res.json()) as { note: { id: string } };
		await Promise.all(tasks);
		return body.note.id;
	}

	/** そのノートの未送信キュー（＝まとめ配信待ち） */
	async function pending(noteId: string) {
		return db
			.select()
			.from(noteNotificationQueue)
			.where(and(eq(noteNotificationQueue.noteId, noteId), isNull(noteNotificationQueue.sentAt)));
	}

	async function addWebhook(url: string, enabled = true) {
		await db.insert(userWebhooks).values({
			userId,
			name: 'test webhook',
			url,
			enabled,
			createdAt: new Date()
		});
	}

	it('公開ノートを作成するとキューに「公開」が積まれる（即送信しない）', async () => {
		const id = await createNote(`公開テスト ${ulid()}`, true);

		const rows = await pending(id);
		expect(rows).toHaveLength(1);
		expect(rows[0].kind).toBe('published');
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('非公開のまま作成しても送らない', async () => {
		await createNote(`非公開テスト ${ulid()}`, false);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('公開ノートを更新するとキューに「更新」が積まれる', async () => {
		const id = await createNote(`更新テスト ${ulid()}`, true);
		fetchMock.mockClear();

		const { platform, tasks } = platformWith();
		const res = await updateNoteV1(
			makeEvent(`https://sazanami.test/api/v1/notes/${id}`, 'PUT', {
				token: writeToken,
				body: { content: '更新後の本文' },
				params: { id },
				platform
			})
		);
		expect(res.status).toBe(200);
		await Promise.all(tasks);

		expect((await pending(id)).map((row) => row.kind)).toEqual(['published', 'updated']);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('非公開化では送らない', async () => {
		const id = await createNote(`非公開化テスト ${ulid()}`, true);
		fetchMock.mockClear();

		const { platform, tasks } = platformWith();
		const res = await updateNoteV1(
			makeEvent(`https://sazanami.test/api/v1/notes/${id}`, 'PUT', {
				token: writeToken,
				body: { isPublic: false },
				params: { id },
				platform
			})
		);
		expect(res.status).toBe(200);
		await Promise.all(tasks);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('内部API PUT で false→true にすると「公開」が積まれる', async () => {
		const id = await createNote(`内部API公開 ${ulid()}`, false);
		fetchMock.mockClear();

		const { platform, tasks } = platformWith();
		const res = await updateNoteInternal(
			makeEvent(`https://sazanami.test/api/notes/${id}`, 'PUT', {
				body: { isPublic: true },
				params: { id },
				platform
			})
		);
		expect(res.status).toBe(200);
		await Promise.all(tasks);

		expect((await pending(id)).map((row) => row.kind)).toEqual(['published']);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('box以外で公開にしても送らない（公開ページは404のため）', async () => {
		const { platform, tasks } = platformWith();
		const res = await createNoteV1(
			makeEvent('https://sazanami.test/api/v1/notes', 'POST', {
				token: writeToken,
				body: { title: `inbox公開 ${ulid()}`, status: 'inbox', content: '本文', isPublic: true },
				platform
			})
		);
		expect(res.status).toBe(201);
		await Promise.all(tasks);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('公開ノートが inbox から box に入ると「公開」を1通送る', async () => {
		const { platform, tasks: createTasks } = platformWith();
		const created = await createNoteV1(
			makeEvent('https://sazanami.test/api/v1/notes', 'POST', {
				token: writeToken,
				body: { title: `box移動 ${ulid()}`, status: 'inbox', content: '本文', isPublic: true },
				platform
			})
		);
		const id = ((await created.json()) as { note: { id: string } }).note.id;
		await Promise.all(createTasks);
		fetchMock.mockClear();

		const moved = platformWith();
		const res = await changeStatus(
			makeEvent(`https://sazanami.test/api/notes/${id}/status`, 'POST', {
				body: { status: 'box' },
				params: { id },
				platform: moved.platform
			})
		);
		expect(res.status).toBe(200);
		await Promise.all(moved.tasks);

		expect((await pending(id)).map((row) => row.kind)).toEqual(['published']);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('ユーザーに有効なWebhookが無ければキューにも積まれず fetch もしない', async () => {
		await db.delete(userWebhooks).where(eq(userWebhooks.userId, userId));
		const id = await createNote(`未設定テスト ${ulid()}`, false);
		fetchMock.mockClear();

		const { platform, tasks } = platformWith();
		const res = await updateNoteInternal(
			makeEvent(`https://sazanami.test/api/notes/${id}`, 'PUT', {
				body: { isPublic: true },
				params: { id },
				platform
			})
		);
		expect(res.status).toBe(200);
		await Promise.all(tasks);
		expect(await pending(id)).toHaveLength(0);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('まとめ配信は1通に畳んで送り、送信済みにする', async () => {
		const a = await createNote(`まとめA ${ulid()}`, true);
		const b = await createNote(`まとめB ${ulid()}`, true);

		const result = await sendNotificationDigest('https://sazanami.test');

		expect(result.sent).toBe(true);
		expect(result.notes).toBeGreaterThanOrEqual(2);
		expect(fetchMock).toHaveBeenCalledTimes(1);
		const sent = calls(fetchMock)[0];
		expect(sent.url).toBe(WEBHOOK_URL);
		expect(sent.payload.embeds.length).toBeGreaterThanOrEqual(2);
		expect(await pending(a)).toHaveLength(0);
		expect(await pending(b)).toHaveLength(0);
	});

	it('ユーザーに有効なWebhookがあればキューに積まれる', async () => {
		await db.delete(userWebhooks).where(eq(userWebhooks.userId, userId));
		await addWebhook('https://discord.com/api/webhooks/111/user-a');
		const { platform, tasks } = platformWith();
		const res = await createNoteV1(
			makeEvent('https://sazanami.test/api/v1/notes', 'POST', {
				token: writeToken,
				body: {
					title: `ユーザーWebhook ${ulid()}`,
					status: 'box',
					content: '本文',
					isPublic: true
				},
				platform
			})
		);
		expect(res.status).toBe(201);
		const id = ((await res.json()) as { note: { id: string } }).note.id;
		await Promise.all(tasks);

		expect((await pending(id)).map((row) => row.kind)).toEqual(['published']);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('まとめ配信はユーザーの有効なWebhookすべてに同じ内容を送る（無効は除く）', async () => {
		await db.delete(userWebhooks).where(eq(userWebhooks.userId, userId));
		const hookA = 'https://discord.com/api/webhooks/111/hook-a';
		const hookB = 'https://discordapp.com/api/webhooks/222/hook-b';
		const disabled = 'https://discord.com/api/webhooks/333/***';
		await addWebhook(hookA, true);
		await addWebhook(hookB, true);
		await addWebhook(disabled, false);

		const a = await createNote(`振分A ${ulid()}`, true);
		const b = await createNote(`振分B ${ulid()}`, true);
		fetchMock.mockClear();

		const result = await sendNotificationDigest('https://sazanami.test');

		expect(result.sent).toBe(true);
		expect(fetchMock).toHaveBeenCalledTimes(2);
		const sentUrls = calls(fetchMock)
			.map((call) => call.url)
			.sort();
		expect(sentUrls).toEqual([hookA, hookB].sort());
		for (const call of calls(fetchMock)) {
			expect(call.payload.embeds.length).toBeGreaterThanOrEqual(2);
		}
		expect(await pending(a)).toHaveLength(0);
		expect(await pending(b)).toHaveLength(0);
	});

	it('有効なWebhookが無ければ送信せず、キューにも積まない', async () => {
		await db.delete(userWebhooks).where(eq(userWebhooks.userId, userId));
		const id = await createNote(`宛先なし ${ulid()}`, true);
		fetchMock.mockClear();

		const result = await sendNotificationDigest('https://sazanami.test');

		expect(result.sent).toBe(false);
		expect(fetchMock).not.toHaveBeenCalled();
		expect(await pending(id)).toHaveLength(0);
	});

	it('キュー後に宛先が無くなったイベントは送信せず既読にして捨てる', async () => {
		const id = await createNote(`宛先消滅 ${ulid()}`, true);
		expect(await pending(id)).toHaveLength(1);
		await db.delete(userWebhooks).where(eq(userWebhooks.userId, userId));
		fetchMock.mockClear();

		const result = await sendNotificationDigest('https://sazanami.test');

		expect(result.sent).toBe(false);
		expect(fetchMock).not.toHaveBeenCalled();
		expect(await pending(id)).toHaveLength(0);
	});
});
