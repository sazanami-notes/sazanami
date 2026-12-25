// アクティビティページ（/home/activity）の集計・表示用の純粋関数。
// 日付の境界は日本時間（UTC+9）固定。SQL側（date(... + 32400, 'unixepoch')）と
// ここでの計算を一致させるため、オフセットは ACTIVITY_TZ_OFFSET_SECONDS を使う。
export const ACTIVITY_TZ_OFFSET_SECONDS = 9 * 60 * 60;

const DAY_MS = 24 * 60 * 60 * 1000;

/** エポックms → JSTの日付キー（YYYY-MM-DD） */
export function jstDateKey(ms: number): string {
	return new Date(ms + ACTIVITY_TZ_OFFSET_SECONDS * 1000).toISOString().slice(0, 10);
}

/** エポックms → JSTの月キー（YYYY-MM） */
export function jstMonthKey(ms: number): string {
	return jstDateKey(ms).slice(0, 7);
}

/** 現在時刻（ms）のJST日付キー */
export function todayKeyAt(nowMs: number): string {
	return jstDateKey(nowMs);
}

/** YYYY-MM-DD を UTC 0時のmsに変換（日付計算専用） */
export function parseDateKey(dateKey: string): number {
	return Date.parse(`${dateKey}T00:00:00Z`);
}

/** YYYY-MM-DD に日数を加算する（負数で過去へ） */
export function addDaysToDateKey(dateKey: string, days: number): string {
	return new Date(parseDateKey(dateKey) + days * DAY_MS).toISOString().slice(0, 10);
}

/** JSTのその日 00:00 のエポックms */
export function startOfJstDayMs(dateKey: string): number {
	return parseDateKey(dateKey) - ACTIVITY_TZ_OFFSET_SECONDS * 1000;
}

/** JSTのその月 1日 00:00 のエポックms */
export function startOfJstMonthMs(monthKey: string): number {
	return parseDateKey(`${monthKey}-01`) - ACTIVITY_TZ_OFFSET_SECONDS * 1000;
}

/** 日付キーの曜日（0=日曜） */
export function weekdayOfDateKey(dateKey: string): number {
	return new Date(parseDateKey(dateKey)).getUTCDay();
}

export type ActivityLevel = 0 | 1 | 2 | 3 | 4;

/** 1日あたりの件数 → ヒートマップのレベル（0〜4） */
export function activityLevel(count: number): ActivityLevel {
	if (count <= 0) return 0;
	if (count === 1) return 1;
	if (count <= 3) return 2;
	if (count <= 7) return 3;
	return 4;
}

export type ActivityCell = {
	date: string;
	count: number;
	level: ActivityLevel;
};

export type ActivityWeek = {
	/** この週の最初に現れる月が前の週と変わった時だけ YYYY-MM が入る */
	monthKey: string | null;
	/** 日曜〜土曜の7日分。表示期間外は null */
	cells: (ActivityCell | null)[];
};

export type ActivityGrid = {
	weeks: ActivityWeek[];
	startDate: string;
	endDate: string;
	total: number;
	activeDays: number;
	maxCount: number;
};

/**
 * 直近 days 日分のヒートマップグリッドを組む。
 * 列=週（日曜始まり）、行=曜日。期間外のマスは null。
 */
export function buildActivityGrid(
	todayKey: string,
	dailyCounts: Record<string, number>,
	days = 365
): ActivityGrid {
	const span = Math.max(1, Math.floor(days));
	const endDate = todayKey;
	const startDate = addDaysToDateKey(endDate, -(span - 1));
	// 日曜始まりの週に揃える
	const gridStart = addDaysToDateKey(startDate, -weekdayOfDateKey(startDate));
	const gridEnd = addDaysToDateKey(endDate, 6 - weekdayOfDateKey(endDate));
	const totalGridDays = Math.round((parseDateKey(gridEnd) - parseDateKey(gridStart)) / DAY_MS) + 1;
	const weekCount = totalGridDays / 7;

	const weeks: ActivityWeek[] = [];
	let total = 0;
	let activeDays = 0;
	let maxCount = 0;
	let lastMonth: string | null = null;

	for (let w = 0; w < weekCount; w++) {
		const cells: (ActivityCell | null)[] = [];
		let weekMonth: string | null = null;
		for (let d = 0; d < 7; d++) {
			const date = addDaysToDateKey(gridStart, w * 7 + d);
			if (date < startDate || date > endDate) {
				cells.push(null);
				continue;
			}
			const raw = dailyCounts[date] ?? 0;
			const count = Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
			cells.push({ date, count, level: activityLevel(count) });
			if (weekMonth === null) weekMonth = date.slice(0, 7);
			total += count;
			if (count > 0) activeDays++;
			if (count > maxCount) maxCount = count;
		}
		const monthKey: string | null =
			weekMonth !== null && weekMonth !== lastMonth ? weekMonth : null;
		if (monthKey) lastMonth = monthKey;
		weeks.push({ monthKey, cells });
	}

	return { weeks, startDate, endDate, total, activeDays, maxCount };
}

export const FRESHNESS_BUCKET_KEYS = [
	'today',
	'days1to7',
	'days8to30',
	'days31to90',
	'days91to365',
	'older'
] as const;

export type FreshnessBucketKey = (typeof FRESHNESS_BUCKET_KEYS)[number];

export type FreshnessThresholds = {
	todayStartMs: number;
	days1to7StartMs: number;
	days8to30StartMs: number;
	days31to90StartMs: number;
	days91to365StartMs: number;
};

/**
 * 鮮度バケットの境界（JSTの日付単位）。
 * 今日 / 1〜7日 / 8〜30日 / 31〜90日 / 91〜365日 / 1年以上
 */
export function freshnessThresholds(todayKey: string): FreshnessThresholds {
	const todayStartMs = startOfJstDayMs(todayKey);
	return {
		todayStartMs,
		days1to7StartMs: todayStartMs - 7 * DAY_MS,
		days8to30StartMs: todayStartMs - 30 * DAY_MS,
		days31to90StartMs: todayStartMs - 90 * DAY_MS,
		days91to365StartMs: todayStartMs - 365 * DAY_MS
	};
}

/** 最終更新日時（ms）→ 鮮度バケット（SQLのCASEと同じ境界） */
export function freshnessBucketFor(updatedAtMs: number, todayKey: string): FreshnessBucketKey {
	const t = freshnessThresholds(todayKey);
	if (updatedAtMs >= t.todayStartMs) return 'today';
	if (updatedAtMs >= t.days1to7StartMs) return 'days1to7';
	if (updatedAtMs >= t.days8to30StartMs) return 'days8to30';
	if (updatedAtMs >= t.days31to90StartMs) return 'days31to90';
	if (updatedAtMs >= t.days91to365StartMs) return 'days91to365';
	return 'older';
}

export function emptyFreshnessCounts(): Record<FreshnessBucketKey, number> {
	return {
		today: 0,
		days1to7: 0,
		days8to30: 0,
		days31to90: 0,
		days91to365: 0,
		older: 0
	};
}

/** 更新日時の配列から鮮度バケット別の件数を数える（テスト・小規模データ用） */
export function bucketFreshness(
	updatedAtMsList: number[],
	todayKey: string
): Record<FreshnessBucketKey, number> {
	const counts = emptyFreshnessCounts();
	for (const ts of updatedAtMsList) {
		counts[freshnessBucketFor(ts, todayKey)]++;
	}
	return counts;
}

/**
 * 鮮度バーチャートの棒の高さ（%、0〜100）。見た目だけの対数スケール。
 * 件数の少ないバケットも見えるよう、高さは log1p(count) / log1p(max) に比例させる。
 * 0件は0（棒を描かず線だけ）、1件以上は最低 minPercent% を確保する。
 * 件数・割合の表示やツールチップは実数のまま（スケールは高さだけ）。
 */
export function freshnessBarHeight(count: number, max: number, minPercent = 4): number {
	if (!(count > 0)) return 0;
	const safeMax = Math.max(1, max);
	const ratio = Math.log1p(count) / Math.log1p(safeMax);
	return Math.min(100, Math.max(minPercent, Math.round(ratio * 100)));
}

/** 指定した月を含む直近 count ヶ月の月キー（古い順） */
export function lastMonthKeys(monthKey: string, count = 12): string[] {
	const [year, month] = monthKey.split('-').map(Number);
	const out: string[] = [];
	for (let i = count - 1; i >= 0; i--) {
		const d = new Date(Date.UTC(year, month - 1 - i, 1));
		out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
	}
	return out;
}
