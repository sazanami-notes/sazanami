import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { ulid } from 'ulid';
import { eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { notes, user as userSchema, userLoginDays, userSettings } from '$lib/server/db/schema';
import type { User, Session } from 'better-auth';
import { load } from '../../src/routes/(app)/+layout.server';
import { getSidebarActivity } from '$lib/server/activity';
import { recordLoginDay } from '$lib/server/login-days';
import { addDaysToDateKey, todayKeyAt } from '$lib/utils/activity';
import { RIGHT_SIDEBAR_HEATMAP_DAYS } from '$lib/utils/right-sidebar';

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

const testUser = { id: ulid(), name: 'sidebaruser', email: 'sidebar@example.com' };

const mockSession = {
	user: {
		...testUser,
		emailVerified: true,
		twoFactorEnabled: false,
		createdAt: new Date(),
		updatedAt: new Date()
	} as User,
	session: {
		id: ulid(),
		userId: testUser.id,
		expiresAt: new Date(Date.now() + 1000 * 60 * 60),
		createdAt: new Date(),
		updatedAt: new Date(),
		token: 'dummy-token'
	} as Session
};

const DAY_MS = 24 * 60 * 60 * 1000;

async function addNote(seed: {
	status?: string;
	isPublic?: boolean;
	createdAt: Date;
	updatedAt: Date;
}): Promise<void> {
	const id = ulid();
	await db.insert(notes).values({
		id,
		userId: testUser.id,
		title: `Sidebar-${id}`,
		slug: `sidebar-${id.toLowerCase()}`,
		status: seed.status ?? 'box',
		isPublic: seed.isPublic ?? false,
		createdAt: seed.createdAt,
		updatedAt: seed.updatedAt
	});
}

function buildEvent(pathname = '/home'): never {
	const url = `https://sazanami.test${pathname}`;
	const request = new Request(url, { headers: new Headers() });
	return { request, url: new URL(url) } as unknown as never;
}

type LoadResult = { sidebar: Awaited<ReturnType<typeof getSidebarActivity>> | null };

beforeAll(async () => {
	await db.insert(userSchema).values({
		id: testUser.id,
		name: testUser.name,
		email: testUser.email,
		emailVerified: true
	});
});

beforeEach(async () => {
	await db.delete(userLoginDays);
	await db.delete(notes);
	await db.delete(userSettings);
	mockAuth.api.getSession.mockResolvedValue(mockSession);
});

afterAll(async () => {
	await db.delete(userLoginDays);
	await db.delete(notes);
	await db.delete(userSettings);
	await db.delete(userSchema).where(eq(userSchema.id, testUser.id));
});

describe('(app)/+layout.server.ts の sidebar load', () => {
	it('ログイン中は連続ログインと直近120日の日別件数を返す', async () => {
		const now = new Date();
		const today = todayKeyAt(now.getTime());
		await recordLoginDay(testUser.id, now);
		await recordLoginDay(testUser.id, new Date(now.getTime() - DAY_MS));
		await addNote({ createdAt: now, updatedAt: now });
		// 120日の範囲外（200日前）は日別件数に含めない
		const old = new Date(now.getTime() - 200 * DAY_MS);
		await addNote({ createdAt: old, updatedAt: old });

		const result = (await load(buildEvent())) as LoadResult;

		expect(result.sidebar).not.toBeNull();
		expect(result.sidebar?.today).toBe(today);
		expect(result.sidebar?.streak).toEqual({ count: 2, loggedInToday: true });
		expect(result.sidebar?.dailyCounts).toEqual({ [today]: 1 });
		expect(Object.keys(result.sidebar?.dailyCounts ?? {})).toHaveLength(1);
	});

	it('配信モードONでは公開ノートだけを数える', async () => {
		const now = new Date();
		const today = todayKeyAt(now.getTime());
		await db.insert(userSettings).values({ userId: testUser.id, broadcastMode: true });
		await addNote({ isPublic: true, createdAt: now, updatedAt: now });
		await addNote({ isPublic: false, createdAt: now, updatedAt: now });

		const result = (await load(buildEvent())) as LoadResult;

		expect(result.sidebar?.dailyCounts).toEqual({ [today]: 1 });
	});

	it('未ログインならsidebarはnull', async () => {
		mockAuth.api.getSession.mockResolvedValue(null);

		const result = (await load(buildEvent())) as LoadResult;

		expect(result.sidebar).toBeNull();
	});

	it('/home/activity はページ側のactivityを再利用するため取得しない', async () => {
		const now = new Date();
		await addNote({ createdAt: now, updatedAt: now });

		const result = (await load(buildEvent('/home/activity'))) as LoadResult;

		expect(result.sidebar).toBeNull();
	});

	it('getSidebarActivityは指定日数の範囲だけを返す', async () => {
		const now = new Date();
		const today = todayKeyAt(now.getTime());
		const inRange = new Date(now.getTime() - (RIGHT_SIDEBAR_HEATMAP_DAYS - 1) * DAY_MS);
		const outOfRange = new Date(now.getTime() - RIGHT_SIDEBAR_HEATMAP_DAYS * DAY_MS);
		// 日付キーがずれないよう境界はJSTの日付で比較する
		const inKey = addDaysToDateKey(today, -(RIGHT_SIDEBAR_HEATMAP_DAYS - 1));
		const outKey = addDaysToDateKey(today, -RIGHT_SIDEBAR_HEATMAP_DAYS);
		expect(todayKeyAt(inRange.getTime())).toBe(inKey);
		expect(todayKeyAt(outOfRange.getTime())).toBe(outKey);
		await addNote({ createdAt: inRange, updatedAt: inRange });
		await addNote({ createdAt: outOfRange, updatedAt: outOfRange });

		const sidebar = await getSidebarActivity(testUser.id, now);

		expect(sidebar.dailyCounts[inKey]).toBe(1);
		expect(sidebar.dailyCounts[outKey]).toBeUndefined();
	});
});
