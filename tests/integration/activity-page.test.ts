import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { ulid } from 'ulid';
import { eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { notes, user as userSchema, userLoginDays, userSettings } from '$lib/server/db/schema';
import type { User, Session } from 'better-auth';
import { load } from '../../src/routes/(app)/home/activity/+page.server';
import { getActivityData } from '$lib/server/activity';
import { getLoginStreak, recordLoginDay } from '$lib/server/login-days';
import { addDaysToDateKey, lastMonthKeys } from '$lib/utils/activity';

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

const testUser = { id: ulid(), name: 'activityuser', email: 'activity@example.com' };
const otherUser = { id: ulid(), name: 'otheractivity', email: 'otheractivity@example.com' };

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

const NOW = new Date('2026-12-26T03:00:00Z'); // JST 2026-12-26 12:00
const TODAY = '2026-12-26';

function at(dateKey: string, hour = 12): Date {
	return new Date(`${dateKey}T${String(hour).padStart(2, '0')}:00:00+09:00`);
}

function daysAgo(n: number, hour = 12): Date {
	return at(addDaysToDateKey(TODAY, -n), hour);
}

async function addNote(seed: {
	userId?: string;
	status?: string;
	isPublic?: boolean;
	createdAt: Date;
	updatedAt: Date;
}): Promise<string> {
	const id = ulid();
	await db.insert(notes).values({
		id,
		userId: seed.userId ?? testUser.id,
		title: `Act-${id}`,
		slug: `act-${id.toLowerCase()}`,
		status: seed.status ?? 'box',
		isPublic: seed.isPublic ?? false,
		createdAt: seed.createdAt,
		updatedAt: seed.updatedAt
	});
	return id;
}

beforeAll(async () => {
	for (const u of [testUser, otherUser]) {
		await db.insert(userSchema).values({
			id: u.id,
			name: u.name,
			email: u.email,
			emailVerified: true
		});
	}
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
	for (const u of [testUser, otherUser]) {
		await db.delete(userSchema).where(eq(userSchema.id, u.id));
	}
});

describe('getActivityData（アクティビティ集計）', () => {
	it('日別の作成・更新件数（重複排除）・鮮度・月別・連続ログインを返す', async () => {
		await addNote({ createdAt: daysAgo(2), updatedAt: daysAgo(2) }); // A: 作成=更新=2日前
		await addNote({ createdAt: daysAgo(10), updatedAt: daysAgo(0) }); // B: 10日前作成・今日更新
		await addNote({ status: 'trash', createdAt: daysAgo(0), updatedAt: daysAgo(0) }); // C: ゴミ箱
		await addNote({ status: 'box-deleted', createdAt: daysAgo(0), updatedAt: daysAgo(0) }); // D: 削除済み
		await addNote({
			userId: otherUser.id,
			createdAt: daysAgo(0),
			updatedAt: daysAgo(0)
		}); // E: 他人
		await addNote({ status: 'archived', createdAt: daysAgo(400), updatedAt: daysAgo(400) }); // F
		await addNote({ createdAt: daysAgo(40), updatedAt: daysAgo(40) }); // G
		await addNote({ createdAt: daysAgo(200), updatedAt: daysAgo(200) }); // H
		await addNote({ createdAt: daysAgo(300), updatedAt: daysAgo(5) }); // I
		await addNote({ createdAt: daysAgo(500), updatedAt: daysAgo(0) }); // J: 古い作成・今日更新

		await recordLoginDay(testUser.id, daysAgo(2));
		await recordLoginDay(testUser.id, daysAgo(1));
		await recordLoginDay(testUser.id, daysAgo(0));

		const activity = await getActivityData(testUser.id, NOW);

		expect(activity.today).toBe(TODAY);

		// 同じ日の作成+更新は1件に数え、ゴミ箱・削除済み・他人・期間外の作成は含めない
		expect(activity.dailyCounts).toEqual({
			[addDaysToDateKey(TODAY, -2)]: 1,
			[addDaysToDateKey(TODAY, -5)]: 1,
			[addDaysToDateKey(TODAY, -10)]: 1,
			[addDaysToDateKey(TODAY, -40)]: 1,
			[addDaysToDateKey(TODAY, -200)]: 1,
			[addDaysToDateKey(TODAY, -300)]: 1,
			[TODAY]: 2 // B（更新）と J（更新）
		});

		// 現在のノート7件（A,B,F,G,H,I,J）の鮮度
		expect(activity.freshness.buckets).toEqual([
			{ key: 'today', count: 2 },
			{ key: 'days1to7', count: 2 },
			{ key: 'days8to30', count: 0 },
			{ key: 'days31to90', count: 1 },
			{ key: 'days91to365', count: 1 },
			{ key: 'older', count: 1 }
		]);
		expect(activity.freshness.total).toBe(7);

		const monthKeys = lastMonthKeys('2026-12', 12);
		expect(activity.monthly.months.map((m) => m.month)).toEqual(monthKeys);
		const monthCounts = Object.fromEntries(activity.monthly.months.map((m) => [m.month, m.count]));
		expect(monthCounts['2026-12']).toBe(4); // A, B, I, J
		expect(monthCounts['2026-11']).toBe(1); // G
		expect(monthCounts['2026-06']).toBe(1); // H
		expect(activity.monthly.total).toBe(6);

		expect(activity.streak).toEqual({ count: 3, loggedInToday: true });
	});

	it('今日まだログインしていない場合は昨日までの連続日数を返す', async () => {
		await recordLoginDay(testUser.id, daysAgo(3));
		await recordLoginDay(testUser.id, daysAgo(2));
		await recordLoginDay(testUser.id, daysAgo(1));

		const activity = await getActivityData(testUser.id, NOW);

		expect(activity.streak).toEqual({ count: 3, loggedInToday: false });
		expect(activity.dailyCounts).toEqual({});
		expect(activity.freshness.buckets.map((b) => b.count)).toEqual([0, 0, 0, 0, 0, 0]);
		expect(activity.freshness.total).toBe(0);
		expect(activity.monthly.months).toHaveLength(12);
		expect(activity.monthly.total).toBe(0);
	});

	it('ゴミ箱・削除済み・他人のノートは数えない', async () => {
		await addNote({ status: 'trash', createdAt: daysAgo(0), updatedAt: daysAgo(0) });
		await addNote({ status: 'box-deleted', createdAt: daysAgo(0), updatedAt: daysAgo(0) });
		await addNote({
			userId: otherUser.id,
			createdAt: daysAgo(0),
			updatedAt: daysAgo(0)
		});
		await addNote({ createdAt: daysAgo(0), updatedAt: daysAgo(0) });

		const activity = await getActivityData(testUser.id, NOW);

		expect(activity.dailyCounts).toEqual({ [TODAY]: 1 });
		expect(activity.freshness.buckets[0]).toEqual({ key: 'today', count: 1 });
		expect(activity.freshness.total).toBe(1);
		expect(activity.monthly.total).toBe(1);
	});

	it('配信モードONでは公開ノートだけを集計する', async () => {
		await db.insert(userSettings).values({ userId: testUser.id, broadcastMode: true });
		await addNote({ isPublic: true, createdAt: daysAgo(0), updatedAt: daysAgo(0) });
		await addNote({ isPublic: false, createdAt: daysAgo(0), updatedAt: daysAgo(0) });

		const activity = await getActivityData(testUser.id, NOW);

		expect(activity.dailyCounts).toEqual({ [TODAY]: 1 });
		expect(activity.freshness.total).toBe(1);
		expect(activity.monthly.total).toBe(1);
	});
});

describe('ログイン日の記録（user_login_days）', () => {
	it('JSTの日付で1日1行だけ記録する（冪等）', async () => {
		// UTC 12/25 16:00 = JST 12/26 01:00
		await recordLoginDay(testUser.id, new Date('2026-12-25T16:00:00Z'));
		await recordLoginDay(testUser.id, new Date('2026-12-26T03:00:00Z'));
		// UTC 12/26 14:59:59 = JST 12/26 23:59:59（まだ同じ日）
		await recordLoginDay(testUser.id, new Date('2026-12-26T14:59:59Z'));

		const rows = await db
			.select({ date: userLoginDays.date })
			.from(userLoginDays)
			.where(eq(userLoginDays.userId, testUser.id));
		expect(rows.map((row) => row.date)).toEqual(['2026-12-26']);

		// UTC 12/26 15:00:00 = JST 12/27 00:00:00（翌日）
		await recordLoginDay(testUser.id, new Date('2026-12-26T15:00:00Z'));
		expect(await getLoginStreak(testUser.id, '2026-12-27')).toEqual({
			count: 2,
			loggedInToday: true
		});
		expect(await getLoginStreak(testUser.id, '2026-12-28')).toEqual({
			count: 2,
			loggedInToday: false
		});
		expect(await getLoginStreak(testUser.id, '2026-12-29')).toEqual({
			count: 0,
			loggedInToday: false
		});
	});
});

describe('GET /home/activity load', () => {
	function buildEvent() {
		return {
			request: new Request('http://localhost/home/activity', { headers: new Headers() })
		} as unknown as Parameters<typeof load>[0];
	}

	it('ログイン中ならアクティビティ集計を返す', async () => {
		const result = (await load(buildEvent())) as {
			activity: Awaited<ReturnType<typeof getActivityData>>;
		};

		expect(result.activity.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
		expect(result.activity.freshness.buckets.map((b) => b.key)).toEqual([
			'today',
			'days1to7',
			'days8to30',
			'days31to90',
			'days91to365',
			'older'
		]);
		expect(result.activity.monthly.months).toHaveLength(12);
		expect(result.activity.streak).toEqual({ count: 0, loggedInToday: false });
	});

	it('未ログインなら /login へリダイレクトする', async () => {
		mockAuth.api.getSession.mockResolvedValue(null);
		await expect(load(buildEvent())).rejects.toMatchObject({ status: 302, location: '/login' });
	});
});
