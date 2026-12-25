// 連続ログイン（login streak）の純粋計算。
// 日付はJSTの YYYY-MM-DD（activity.ts と同じ固定TZ）。
// ルール:
// - 今日ログイン済みなら、今日から遡って連続している日数
// - 今日はまだでも昨日ログインしていれば、昨日から遡って連続している日数（記録は途切れていない）
// - 今日も昨日もログインしていなければ 0（連続は途切れている）
import { addDaysToDateKey } from './activity';

export type LoginStreak = {
	/** 連続日数（今日未ログインなら前日までの連続数） */
	count: number;
	/** 今日のログインが記録済みか */
	loggedInToday: boolean;
};

export function computeLoginStreak(loginDates: Iterable<string>, todayKey: string): LoginStreak {
	const days = new Set<string>();
	for (const date of loginDates) {
		if (date) days.add(date);
	}

	const loggedInToday = days.has(todayKey);
	// 今日ログイン済みなら今日が起点。まだなら昨日が起点（昨日も無ければ0）。
	let cursor = loggedInToday ? todayKey : addDaysToDateKey(todayKey, -1);
	if (!days.has(cursor)) return { count: 0, loggedInToday };

	let count = 0;
	while (days.has(cursor)) {
		count++;
		cursor = addDaysToDateKey(cursor, -1);
	}
	return { count, loggedInToday };
}
