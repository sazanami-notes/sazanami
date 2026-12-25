import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { ulid } from 'ulid';
import { db } from '$lib/server/db';
import { user, userSettings } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';

import { actions, load } from '../../src/routes/(app)/settings/appearance/+page.server';
import { load as rootLoad } from '../../src/routes/+layout.server';

const { mockAuth } = vi.hoisted(() => ({
	mockAuth: { api: { getSession: vi.fn() } }
}));

vi.mock('$lib/server/auth', () => ({ createAuth: vi.fn(() => mockAuth) }));

const USER_ID = ulid();

const mockSession = {
	user: {
		id: USER_ID,
		email: `font-settings-${USER_ID}@example.com`,
		name: 'Font Settings User',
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
	const request = new Request('https://sazanami.test/settings/appearance', {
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

function loadEvent(url = 'https://sazanami.test/settings/appearance'): never {
	const request = new Request(url);
	return {
		request,
		url: new URL(request.url),
		params: {},
		locals: { user: mockSession.user, session: mockSession.session },
		platform: { env: {} }
	} as unknown as never;
}

async function savedFont(): Promise<string | undefined> {
	const rows = await db.select().from(userSettings).where(eq(userSettings.userId, USER_ID));
	return rows[0]?.font;
}

async function saveSettings(fields: Record<string, string>): Promise<unknown> {
	const action = actions.saveSettings;
	if (!action) throw new Error('saveSettings action is not defined');
	return action(actionEvent(fields));
}

describe('フォント設定（既定 Noto Sans・旧値互換・保存）', () => {
	beforeAll(async () => {
		const now = new Date();
		await db.insert(user).values({
			id: USER_ID,
			name: 'Font Settings User',
			email: `font-settings-${USER_ID}@example.com`,
			emailVerified: false,
			createdAt: now,
			updatedAt: now
		});
	});

	afterAll(async () => {
		await db.delete(userSettings).where(eq(userSettings.userId, USER_ID));
		await db.delete(user).where(eq(user.id, USER_ID));
	});

	beforeEach(async () => {
		await db.delete(userSettings).where(eq(userSettings.userId, USER_ID));
		mockAuth.api.getSession.mockResolvedValue(mockSession);
	});

	describe('load', () => {
		it('設定行が無いユーザーの既定フォントは Noto Sans', async () => {
			const data = (await load(loadEvent())) as { settings: { font: string } };
			expect(data.settings.font).toBe('Noto Sans');

			const root = (await rootLoad(loadEvent('https://sazanami.test/home') as never)) as {
				settings: { font: string };
			};
			expect(root.settings.font).toBe('Noto Sans');
		});

		it('旧 Noto Sans JP は Noto Sans として返す', async () => {
			await db.insert(userSettings).values({ userId: USER_ID, font: 'Noto Sans JP' });
			const data = (await load(loadEvent())) as { settings: { font: string } };
			expect(data.settings.font).toBe('Noto Sans');

			const root = (await rootLoad(loadEvent('https://sazanami.test/home') as never)) as {
				settings: { font: string };
			};
			expect(root.settings.font).toBe('Noto Sans');
		});

		it('廃止したシステムフォント等の旧値は Noto Sans に寄せる', async () => {
			for (const font of ['sans-serif', 'serif', 'monospace']) {
				await db.delete(userSettings).where(eq(userSettings.userId, USER_ID));
				await db.insert(userSettings).values({ userId: USER_ID, font });
				const data = (await load(loadEvent())) as { settings: { font: string } };
				expect(data.settings.font, font).toBe('Noto Sans');
			}
		});

		it('LINE Seed は LINE Seed のまま返す', async () => {
			await db.insert(userSettings).values({ userId: USER_ID, font: 'LINE Seed' });
			const data = (await load(loadEvent())) as { settings: { font: string } };
			expect(data.settings.font).toBe('LINE Seed');
		});

		it('設定行を部分挿入した場合の DB 既定値は Noto Sans', async () => {
			await db.insert(userSettings).values({ userId: USER_ID, bio: 'hello' });
			expect(await savedFont()).toBe('Noto Sans');
		});
	});

	describe('saveSettings', () => {
		it('font 未送信なら既定の Noto Sans を保存する', async () => {
			const result = await saveSettings({ themeMode: 'system' });
			expect(payloadOf(result)).toMatchObject({ success: true });
			expect(await savedFont()).toBe('Noto Sans');
		});

		it('旧値 Noto Sans JP を保存すると Noto Sans に正規化する', async () => {
			const result = await saveSettings({ font: 'Noto Sans JP' });
			expect(payloadOf(result)).toMatchObject({ success: true });
			expect(await savedFont()).toBe('Noto Sans');
		});

		it('廃止したシステムフォント等の旧値は Noto Sans として保存する', async () => {
			for (const font of ['sans-serif', 'serif', 'monospace']) {
				const result = await saveSettings({ font });
				expect(payloadOf(result), font).toMatchObject({ success: true });
				expect(await savedFont(), font).toBe('Noto Sans');
			}
		});

		it('LINE Seed を明示保存できる', async () => {
			const result = await saveSettings({ font: 'LINE Seed' });
			expect(payloadOf(result)).toMatchObject({ success: true });
			expect(await savedFont()).toBe('LINE Seed');
		});

		it('再保存で既存の明示設定を壊さない（フォームの値をそのまま保存）', async () => {
			await saveSettings({ font: 'LINE Seed' });
			const result = await saveSettings({ font: 'LINE Seed', themeMode: 'dark' });
			expect(payloadOf(result)).toMatchObject({ success: true });
			expect(await savedFont()).toBe('LINE Seed');
		});

		it('Noto Sans を明示保存できる', async () => {
			const result = await saveSettings({ font: 'Noto Sans' });
			expect(payloadOf(result)).toMatchObject({ success: true });
			expect(await savedFont()).toBe('Noto Sans');
		});
	});
});
