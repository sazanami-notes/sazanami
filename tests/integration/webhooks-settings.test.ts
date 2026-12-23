import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { ulid } from 'ulid';
import { db } from '$lib/server/db';
import { user, userWebhooks } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';

import { actions, load } from '../../src/routes/(app)/settings/webhooks/+page.server';

const { mockAuth } = vi.hoisted(() => ({
	mockAuth: { api: { getSession: vi.fn() } }
}));

vi.mock('$lib/server/auth', () => ({ createAuth: vi.fn(() => mockAuth) }));

const USER_ID = ulid();
const OTHER_ID = ulid();
const VALID_URL = 'https://discord.com/api/webhooks/1234567890/abcdef';
const VALID_URL2 = 'https://discordapp.com/api/webhooks/2234567890/abcdef';

const mockSession = {
	user: {
		id: USER_ID,
		email: `webhooks-settings-${USER_ID}@example.com`,
		name: 'Webhook Settings User',
		emailVerified: false,
		createdAt: new Date(),
		updatedAt: new Date()
	},
	session: {
		id: ulid(),
		userId: USER_ID,
		expiresAt: new Date(Date.now() + 1000 * 60 * 60),
		createdAt: new Date(),
		updatedAt: new Date(),
		token: 'session-token'
	}
};

type ActionResultLike = {
	success?: boolean;
	message?: string;
	status?: number;
	data?: { success?: boolean; message?: string };
};

function payloadOf(result: unknown): { success?: boolean; message?: string; status?: number } {
	const r = result as ActionResultLike;
	const inner = r.data ?? r;
	return { success: inner.success, message: inner.message, status: r.status };
}

function actionEvent(fields: Record<string, string>): never {
	const body = new URLSearchParams();
	for (const [key, value] of Object.entries(fields)) body.set(key, value);
	const request = new Request(`https://sazanami.test/settings/webhooks`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
		body
	});
	return {
		request,
		url: new URL(request.url),
		params: {},
		locals: { user: mockSession.user, session: mockSession.session },
		platform: { env: {} }
	} as unknown as never;
}

function loadEvent(): never {
	const request = new Request('https://sazanami.test/settings/webhooks');
	return {
		request,
		url: new URL(request.url),
		params: {},
		locals: { user: mockSession.user, session: mockSession.session },
		platform: { env: {} }
	} as unknown as never;
}

async function callAction(
	name: 'create' | 'delete' | 'toggle' | 'test',
	fields: Record<string, string>
): Promise<unknown> {
	const action = actions[name];
	if (!action) throw new Error(`action ${name} is not defined`);
	return action(actionEvent(fields));
}

async function insertWebhook(
	userId: string,
	url: string,
	options: { name?: string | null; enabled?: boolean; createdAt?: Date } = {}
) {
	const [row] = await db
		.insert(userWebhooks)
		.values({
			userId,
			name: options.name ?? 'テスト',
			url,
			enabled: options.enabled ?? true,
			createdAt: options.createdAt ?? new Date()
		})
		.returning({ id: userWebhooks.id });
	return row.id;
}

describe('設定ページ /settings/webhooks', () => {
	let fetchMock: ReturnType<typeof vi.fn>;
	let errorSpy: ReturnType<typeof vi.spyOn>;

	beforeAll(async () => {
		const now = new Date();
		await db.insert(user).values([
			{
				id: USER_ID,
				name: 'Webhook Settings User',
				email: `webhooks-settings-${USER_ID}@example.com`,
				emailVerified: false,
				createdAt: now,
				updatedAt: now
			},
			{
				id: OTHER_ID,
				name: 'Other User',
				email: `webhooks-settings-other-${OTHER_ID}@example.com`,
				emailVerified: false,
				createdAt: now,
				updatedAt: now
			}
		]);
	});

	afterAll(async () => {
		await db.delete(userWebhooks).where(eq(userWebhooks.userId, USER_ID));
		await db.delete(userWebhooks).where(eq(userWebhooks.userId, OTHER_ID));
		await db.delete(user).where(eq(user.id, USER_ID));
		await db.delete(user).where(eq(user.id, OTHER_ID));
	});

	beforeEach(async () => {
		await db.delete(userWebhooks).where(eq(userWebhooks.userId, USER_ID));
		await db.delete(userWebhooks).where(eq(userWebhooks.userId, OTHER_ID));
		fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
		vi.stubGlobal('fetch', fetchMock);
		errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
		mockAuth.api.getSession.mockResolvedValue(mockSession);
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		errorSpy.mockRestore();
	});

	describe('load', () => {
		it('ログインユーザーのWebhookだけを新しい順で返す', async () => {
			const older = new Date('2026-12-01T00:00:00Z');
			const newer = new Date('2026-12-10T00:00:00Z');
			const firstId = await insertWebhook(USER_ID, VALID_URL, { name: '古い', createdAt: older });
			const secondId = await insertWebhook(USER_ID, VALID_URL2, {
				name: '新しい',
				createdAt: newer
			});
			await insertWebhook(OTHER_ID, 'https://discord.com/api/webhooks/999/other');

			const data = (await load(loadEvent())) as {
				webhooks: Array<{ id: number; name: string | null; url: string; enabled: boolean }>;
			};

			expect(data.webhooks.map((w) => w.id)).toEqual([secondId, firstId]);
			expect(
				data.webhooks.every((w) => w.url !== 'https://discord.com/api/webhooks/999/other')
			).toBe(true);
		});

		it('未ログインは /login へリダイレクトする', async () => {
			mockAuth.api.getSession.mockResolvedValueOnce(null);
			await expect(load(loadEvent())).rejects.toMatchObject({ status: 302, location: '/login' });
		});
	});

	describe('create', () => {
		it('名前（任意）とURLを保存する。名前はtrimされ空ならnull', async () => {
			const result = await callAction('create', { name: '  自分用  ', url: ` ${VALID_URL} ` });
			expect(payloadOf(result)).toMatchObject({ success: true });
			expect(payloadOf(result).message).toContain('自分用');

			const rows = await db.select().from(userWebhooks).where(eq(userWebhooks.userId, USER_ID));
			expect(rows).toHaveLength(1);
			expect(rows[0]).toMatchObject({ name: '自分用', url: VALID_URL, enabled: true });

			const noName = await callAction('create', { name: '', url: VALID_URL2 });
			expect(payloadOf(noName)).toMatchObject({ success: true });
			const rowsAfter = await db
				.select()
				.from(userWebhooks)
				.where(eq(userWebhooks.userId, USER_ID));
			expect(rowsAfter).toHaveLength(2);
		});

		it('Discord以外・httpのURLは 400 で拒否し保存しない', async () => {
			for (const url of [
				'http://discord.com/api/webhooks/1/a',
				'https://evil.example.com/api/webhooks/1/a',
				'not a url',
				''
			]) {
				const result = await callAction('create', { name: 'x', url });
				const payload = payloadOf(result);
				expect(payload.status).toBe(400);
				expect(payload.success).toBe(false);
			}
			const rows = await db.select().from(userWebhooks).where(eq(userWebhooks.userId, USER_ID));
			expect(rows).toHaveLength(0);
		});

		it('名前が60文字を超えると 400 で拒否する', async () => {
			const result = await callAction('create', { name: 'あ'.repeat(61), url: VALID_URL });
			const payload = payloadOf(result);
			expect(payload.status).toBe(400);
			expect(payload.message).toContain('60');
		});

		it('同じURLの重複登録はエラーメッセージを返し保存しない', async () => {
			await callAction('create', { name: '1つ目', url: VALID_URL });
			const duplicate = await callAction('create', { name: '2つ目', url: VALID_URL });
			const payload = payloadOf(duplicate);
			expect(payload.status).toBe(400);
			expect(payload.success).toBe(false);
			expect(payload.message).toContain('すでに登録');

			const rows = await db.select().from(userWebhooks).where(eq(userWebhooks.userId, USER_ID));
			expect(rows).toHaveLength(1);
		});

		it('未ログインは 401 を返す', async () => {
			mockAuth.api.getSession.mockResolvedValueOnce(null);
			const result = await callAction('create', { name: 'x', url: VALID_URL });
			const payload = payloadOf(result);
			expect(payload.status).toBe(401);
			expect(payload.success).toBe(false);
		});
	});

	describe('toggle', () => {
		it('自分のWebhookの enabled を切り替える', async () => {
			const id = await insertWebhook(USER_ID, VALID_URL, { enabled: true });

			const off = await callAction('toggle', { id: String(id) });
			expect(payloadOf(off)).toMatchObject({ success: true });
			expect((await db.select().from(userWebhooks).where(eq(userWebhooks.id, id)))[0].enabled).toBe(
				false
			);

			const on = await callAction('toggle', { id: String(id) });
			expect(payloadOf(on)).toMatchObject({ success: true });
			expect((await db.select().from(userWebhooks).where(eq(userWebhooks.id, id)))[0].enabled).toBe(
				true
			);
		});

		it('他人のWebhookは切り替えられない（404・DB不変）', async () => {
			const otherId = await insertWebhook(OTHER_ID, VALID_URL, { enabled: true });
			const result = await callAction('toggle', { id: String(otherId) });
			expect(payloadOf(result).status).toBe(404);
			expect(
				(await db.select().from(userWebhooks).where(eq(userWebhooks.id, otherId)))[0].enabled
			).toBe(true);
		});
	});

	describe('delete', () => {
		it('自分のWebhookを削除する', async () => {
			const id = await insertWebhook(USER_ID, VALID_URL);
			const result = await callAction('delete', { id: String(id) });
			expect(payloadOf(result)).toMatchObject({ success: true });
			expect(await db.select().from(userWebhooks).where(eq(userWebhooks.id, id))).toHaveLength(0);
		});

		it('他人のWebhookは削除できない（404・DBに残る）', async () => {
			const otherId = await insertWebhook(OTHER_ID, VALID_URL);
			const result = await callAction('delete', { id: String(otherId) });
			expect(payloadOf(result).status).toBe(404);
			const rows = await db.select().from(userWebhooks).where(eq(userWebhooks.id, otherId));
			expect(rows).toHaveLength(1);
		});
	});

	describe('test', () => {
		it('テストメッセージ（embed 1件）を送信し、成功メッセージを返す', async () => {
			const id = await insertWebhook(USER_ID, VALID_URL, { name: 'テスト用' });
			const result = await callAction('test', { id: String(id) });

			expect(payloadOf(result)).toMatchObject({ success: true });
			expect(payloadOf(result).message).toContain('テスト通知');
			expect(fetchMock).toHaveBeenCalledTimes(1);
			const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
			expect(url).toBe(VALID_URL);
			const body = JSON.parse(String(init.body)) as { embeds: { title: string }[] };
			expect(body.embeds).toHaveLength(1);
			expect(body.embeds[0].title).toBe('Sazanami テスト通知');
		});

		it('送信失敗（HTTPエラー）はエラーメッセージを返す', async () => {
			fetchMock.mockResolvedValue(new Response(null, { status: 500 }));
			const id = await insertWebhook(USER_ID, VALID_URL);
			const result = await callAction('test', { id: String(id) });
			const payload = payloadOf(result);
			expect(payload.success).toBe(false);
			expect(payload.status).toBe(502);
			expect(payload.message).toContain('失敗');
		});

		it('保存済みURLが許可外ならSSRF検証で拒否し fetch しない', async () => {
			const id = await insertWebhook(USER_ID, 'https://evil.example.com/hook');
			const result = await callAction('test', { id: String(id) });
			const payload = payloadOf(result);
			expect(payload.status).toBe(400);
			expect(payload.success).toBe(false);
			expect(fetchMock).not.toHaveBeenCalled();
		});

		it('他人のWebhookはテスト送信できない（404）', async () => {
			const otherId = await insertWebhook(OTHER_ID, VALID_URL);
			const result = await callAction('test', { id: String(otherId) });
			expect(payloadOf(result).status).toBe(404);
			expect(fetchMock).not.toHaveBeenCalled();
		});
	});
});
