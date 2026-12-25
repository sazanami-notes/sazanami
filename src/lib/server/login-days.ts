// ログインした日（JSTの YYYY-MM-DD）の記録と連続ログイン日数の取得。
import { and, desc, eq, lte } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { userLoginDays } from '$lib/server/db/schema';
import { todayKeyAt } from '$lib/utils/activity';
import { computeLoginStreak, type LoginStreak } from '$lib/utils/login-streak';

/** その日のログインを記録する（同じ日は1行だけ＝冪等） */
export async function recordLoginDay(userId: string, now: Date = new Date()): Promise<void> {
	const date = todayKeyAt(now.getTime());
	await db.insert(userLoginDays).values({ userId, date, createdAt: now }).onConflictDoNothing();
}

/**
 * 連続ログイン日数を取得する。
 * 今日ログイン済みなら今日までの連続、まだなら昨日までの連続（昨日も無ければ0）。
 * テーブル未作成（マイグレーション前）でもページを壊さないよう失敗時は0にフォールバック。
 */
export async function getLoginStreak(userId: string, todayKey: string): Promise<LoginStreak> {
	try {
		// 連続日数の走査に必要な直近分だけ取る（1日1行・最大1000日分）
		const rows = await db
			.select({ date: userLoginDays.date })
			.from(userLoginDays)
			.where(and(eq(userLoginDays.userId, userId), lte(userLoginDays.date, todayKey)))
			.orderBy(desc(userLoginDays.date))
			.limit(1000);

		return computeLoginStreak(
			rows.map((row) => row.date),
			todayKey
		);
	} catch (error) {
		console.error('Failed to load login days:', error);
		return { count: 0, loggedInToday: false };
	}
}
