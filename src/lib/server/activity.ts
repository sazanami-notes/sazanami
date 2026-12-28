// アクティビティページ（/home/activity）のDB集計。
// ノート全件は取得せず、SQLのGROUP BY / SUMで日付・バケット・月ごとの件数だけを取る。
import { sql } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { notes } from '$lib/server/db/schema';
import { publicOnlyForUser } from '$lib/server/broadcast-mode';
import { getLoginStreak } from '$lib/server/login-days';
import type { LoginStreak } from '$lib/utils/login-streak';
import { RIGHT_SIDEBAR_HEATMAP_DAYS, type SidebarActivity } from '$lib/utils/right-sidebar';
import {
	ACTIVITY_TZ_OFFSET_SECONDS,
	FRESHNESS_BUCKET_KEYS,
	addDaysToDateKey,
	freshnessThresholds,
	jstMonthKey,
	lastMonthKeys,
	startOfJstDayMs,
	startOfJstMonthMs,
	todayKeyAt,
	type FreshnessBucketKey
} from '$lib/utils/activity';

export type ActivityData = {
	/** 集計の基準日（JSTの YYYY-MM-DD） */
	today: string;
	/** 直近365日の日付（YYYY-MM-DD）→ 作成・更新したノート数（重複なし） */
	dailyCounts: Record<string, number>;
	freshness: {
		buckets: { key: FreshnessBucketKey; count: number }[];
		total: number;
	};
	monthly: {
		months: { month: string; count: number }[];
		total: number;
	};
	streak: LoginStreak;
};

type DailyRow = { day: string | null; count: number | string | null };
type FreshnessRow = {
	today: number | string | null;
	days1to7: number | string | null;
	days8to30: number | string | null;
	days31to90: number | string | null;
	days91to365: number | string | null;
	older: number | string | null;
};
type MonthlyRow = { month: string | null; count: number | string | null };

const toCount = (value: number | string | null | undefined): number => {
	const n = Number(value ?? 0);
	return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};

/**
 * 指定期間の日別ノート数（作成 or 更新した日の DISTINCT 件数）を1本の GROUP BY で返す。
 * アクティビティページ（365日）と右サイドバー（120日）で共用する。
 */
async function fetchDailyCounts(
	userId: string,
	today: string,
	days: number
): Promise<Record<string, number>> {
	const startKey = addDaysToDateKey(today, -(days - 1));
	const startMs = startOfJstDayMs(startKey);
	const offset = ACTIVITY_TZ_OFFSET_SECONDS;

	const rows = await db.all<DailyRow>(sql`
		WITH activity_events AS (
			SELECT ${notes.id} AS id,
				date(${notes.createdAt} / 1000 + ${offset}, 'unixepoch') AS day
			FROM ${notes}
			WHERE ${notes.userId} = ${userId}
				AND ${notes.status} NOT IN ('trash', 'box-deleted')
				AND ${notes.createdAt} >= ${startMs}
				AND ${publicOnlyForUser(userId)}
			UNION ALL
			SELECT ${notes.id} AS id,
				date(${notes.updatedAt} / 1000 + ${offset}, 'unixepoch') AS day
			FROM ${notes}
			WHERE ${notes.userId} = ${userId}
				AND ${notes.status} NOT IN ('trash', 'box-deleted')
				AND ${notes.updatedAt} >= ${startMs}
				AND ${publicOnlyForUser(userId)}
		)
		SELECT day AS day, COUNT(DISTINCT id) AS count
		FROM activity_events
		WHERE day >= ${startKey} AND day <= ${today}
		GROUP BY day
	`);

	const dailyCounts: Record<string, number> = {};
	for (const row of rows) {
		if (!row.day) continue;
		dailyCounts[row.day] = toCount(row.count);
	}
	return dailyCounts;
}

/** ログイン中ユーザーのアクティビティ集計を返す */
export async function getActivityData(
	userId: string,
	now: Date = new Date()
): Promise<ActivityData> {
	const today = todayKeyAt(now.getTime());
	const monthKeys = lastMonthKeys(jstMonthKey(now.getTime()), 12);
	const monthlyStartMs = startOfJstMonthMs(monthKeys[0]);
	const f = freshnessThresholds(today);
	const offset = ACTIVITY_TZ_OFFSET_SECONDS;

	// 3つの集計クエリと連続ログインは独立なので並行に投げる
	const [dailyCounts, freshnessRows, monthlyRows, streak] = await Promise.all([
		// その日に作成 or 更新されたノート数。同じノートの同日2イベントは DISTINCT で1件に数える
		fetchDailyCounts(userId, today, 365),
		// 現在のノート（trash / box-deleted を除く）の鮮度バケット
		db.all<FreshnessRow>(sql`
			SELECT
				COALESCE(SUM(CASE WHEN ${notes.updatedAt} >= ${f.todayStartMs} THEN 1 ELSE 0 END), 0) AS today,
				COALESCE(SUM(CASE WHEN ${notes.updatedAt} >= ${f.days1to7StartMs} AND ${notes.updatedAt} < ${f.todayStartMs} THEN 1 ELSE 0 END), 0) AS days1to7,
				COALESCE(SUM(CASE WHEN ${notes.updatedAt} >= ${f.days8to30StartMs} AND ${notes.updatedAt} < ${f.days1to7StartMs} THEN 1 ELSE 0 END), 0) AS days8to30,
				COALESCE(SUM(CASE WHEN ${notes.updatedAt} >= ${f.days31to90StartMs} AND ${notes.updatedAt} < ${f.days8to30StartMs} THEN 1 ELSE 0 END), 0) AS days31to90,
				COALESCE(SUM(CASE WHEN ${notes.updatedAt} >= ${f.days91to365StartMs} AND ${notes.updatedAt} < ${f.days31to90StartMs} THEN 1 ELSE 0 END), 0) AS days91to365,
				COALESCE(SUM(CASE WHEN ${notes.updatedAt} < ${f.days91to365StartMs} THEN 1 ELSE 0 END), 0) AS older
			FROM ${notes}
			WHERE ${notes.userId} = ${userId}
				AND ${notes.status} NOT IN ('trash', 'box-deleted')
				AND ${publicOnlyForUser(userId)}
		`),
		// 直近12ヶ月の月別・更新ノート数
		db.all<MonthlyRow>(sql`
			SELECT strftime('%Y-%m', ${notes.updatedAt} / 1000 + ${offset}, 'unixepoch') AS month,
				COUNT(*) AS count
			FROM ${notes}
			WHERE ${notes.userId} = ${userId}
				AND ${notes.status} NOT IN ('trash', 'box-deleted')
				AND ${notes.updatedAt} >= ${monthlyStartMs}
				AND ${publicOnlyForUser(userId)}
			GROUP BY month
			ORDER BY month
		`),
		getLoginStreak(userId, today)
	]);

	const freshnessRow = freshnessRows[0];
	const freshnessCounts: Record<FreshnessBucketKey, number> = {
		today: toCount(freshnessRow?.today),
		days1to7: toCount(freshnessRow?.days1to7),
		days8to30: toCount(freshnessRow?.days8to30),
		days31to90: toCount(freshnessRow?.days31to90),
		days91to365: toCount(freshnessRow?.days91to365),
		older: toCount(freshnessRow?.older)
	};
	const freshnessBuckets = FRESHNESS_BUCKET_KEYS.map((key) => ({
		key,
		count: freshnessCounts[key]
	}));
	const freshnessTotal = freshnessBuckets.reduce((sum, bucket) => sum + bucket.count, 0);

	const monthlyCounts: Record<string, number> = {};
	for (const row of monthlyRows) {
		if (!row.month) continue;
		monthlyCounts[row.month] = toCount(row.count);
	}
	const months = monthKeys.map((month) => ({ month, count: monthlyCounts[month] ?? 0 }));
	const monthlyTotal = months.reduce((sum, item) => sum + item.count, 0);

	return {
		today,
		dailyCounts,
		freshness: { buckets: freshnessBuckets, total: freshnessTotal },
		monthly: { months, total: monthlyTotal },
		streak
	};
}

/**
 * 右サイドバー用の軽量な集計（連続ログイン＋直近120日の日別件数）。
 * 全ページのレイアウトloadから呼ばれるので、鮮度・月別は取らない。
 */
export async function getSidebarActivity(
	userId: string,
	now: Date = new Date()
): Promise<SidebarActivity> {
	const today = todayKeyAt(now.getTime());
	const [dailyCounts, streak] = await Promise.all([
		fetchDailyCounts(userId, today, RIGHT_SIDEBAR_HEATMAP_DAYS),
		getLoginStreak(userId, today)
	]);
	return { today, dailyCounts, streak };
}
