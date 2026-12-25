import { describe, expect, it } from 'vitest';
import {
	ACTIVITY_TZ_OFFSET_SECONDS,
	activityLevel,
	addDaysToDateKey,
	bucketFreshness,
	buildActivityGrid,
	freshnessBucketFor,
	freshnessBarHeight,
	freshnessThresholds,
	jstDateKey,
	jstMonthKey,
	lastMonthKeys,
	startOfJstDayMs,
	todayKeyAt,
	weekdayOfDateKey,
	type ActivityCell
} from '$lib/utils/activity';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('activity の日付ヘルパー（JST固定）', () => {
	it('JSTの日付境界で日付キーを切り替える', () => {
		expect(jstDateKey(Date.parse('2026-01-01T14:59:59Z'))).toBe('2026-01-01');
		expect(jstDateKey(Date.parse('2026-01-01T15:00:00Z'))).toBe('2026-01-02');
		expect(todayKeyAt(Date.parse('2026-12-26T03:00:00Z'))).toBe('2026-12-26');
		expect(jstMonthKey(Date.parse('2026-12-31T15:00:00Z'))).toBe('2027-01');
		expect(ACTIVITY_TZ_OFFSET_SECONDS).toBe(9 * 60 * 60);
		expect(startOfJstDayMs('2026-12-26')).toBe(Date.parse('2026-12-25T15:00:00Z'));
		expect(addDaysToDateKey('2026-12-26', -1)).toBe('2026-12-25');
		expect(addDaysToDateKey('2026-12-31', 1)).toBe('2027-01-01');
		expect(weekdayOfDateKey('2026-12-26')).toBe(6); // 土曜
	});
});

describe('buildActivityGrid', () => {
	it('365日分・週列×曜日行のグリッドを組む', () => {
		const grid = buildActivityGrid('2026-12-26', { '2026-12-26': 3, '2026-12-25': 1 });

		expect(grid.startDate).toBe('2025-12-27');
		expect(grid.endDate).toBe('2026-12-26');

		const cells = grid.weeks.flatMap((week) =>
			week.cells.filter((cell): cell is ActivityCell => cell !== null)
		);
		expect(cells).toHaveLength(365);
		expect(cells[0].date).toBe('2025-12-27');
		expect(cells[cells.length - 1].date).toBe('2026-12-26');
		expect(cells[cells.length - 1]).toMatchObject({ count: 3, level: 2 });
		expect(cells[cells.length - 2]).toMatchObject({ date: '2026-12-25', count: 1, level: 1 });

		// 各列は日曜〜土曜の7日分。期間外は null
		for (const week of grid.weeks) expect(week.cells).toHaveLength(7);
		expect(grid.weeks[0].cells[0]).toBeNull(); // 2025-12-21(日) は期間外
		expect(grid.weeks[0].cells[6]?.date).toBe('2025-12-27');

		expect(grid.total).toBe(4);
		expect(grid.activeDays).toBe(2);
		expect(grid.maxCount).toBe(3);

		// 月ラベルは連続して重複しない
		const labels = grid.weeks.map((week) => week.monthKey).filter(Boolean) as string[];
		expect(labels.length).toBeGreaterThanOrEqual(12);
		expect(new Set(labels).size).toBe(labels.length);
		expect(labels[0]).toBe('2025-12');
		expect(labels[labels.length - 1]).toBe('2026-12');
	});

	it('件数に応じてレベル0〜4を割り当てる', () => {
		expect([0, 1, 2, 3, 4, 7, 8, 100].map(activityLevel)).toEqual([0, 1, 2, 2, 3, 3, 4, 4]);

		const grid = buildActivityGrid('2026-12-26', {
			'2026-12-26': 10,
			'2026-12-24': 1,
			'2026-12-23': 2
		});
		const last = grid.weeks.at(-1)?.cells.find((cell) => cell?.date === '2026-12-26');
		expect(last?.level).toBe(4);
	});

	it('表示日数を変えられる（再利用コンポーネント用）', () => {
		const grid = buildActivityGrid('2026-12-26', { '2026-12-26': 2 }, 14);
		const cells = grid.weeks.flatMap((week) =>
			week.cells.filter((cell): cell is ActivityCell => cell !== null)
		);
		expect(cells).toHaveLength(14);
		expect(cells[0].date).toBe('2026-12-13');
		expect(cells[cells.length - 1].date).toBe('2026-12-26');
		expect(grid.weeks[0].cells[0]?.date).toBe('2026-12-13'); // 開始日が日曜
		expect(grid.total).toBe(2);
	});

	it('件数マップが空でも0で描画できる', () => {
		const grid = buildActivityGrid('2026-12-26', {});
		expect(grid.total).toBe(0);
		expect(grid.activeDays).toBe(0);
		expect(grid.maxCount).toBe(0);
	});
});

describe('鮮度バケット（freshness）', () => {
	const todayKey = '2026-12-26';
	const start = startOfJstDayMs(todayKey);

	it('境界: 今日 / 1〜7日 / 8〜30日 / 31〜90日 / 91〜365日 / 1年以上', () => {
		expect(freshnessBucketFor(start, todayKey)).toBe('today');
		expect(freshnessBucketFor(start - 1, todayKey)).toBe('days1to7');
		expect(freshnessBucketFor(start - 1 * DAY_MS, todayKey)).toBe('days1to7');
		expect(freshnessBucketFor(start - 7 * DAY_MS, todayKey)).toBe('days1to7');
		expect(freshnessBucketFor(start - 7 * DAY_MS - 1, todayKey)).toBe('days8to30');
		expect(freshnessBucketFor(start - 30 * DAY_MS, todayKey)).toBe('days8to30');
		expect(freshnessBucketFor(start - 30 * DAY_MS - 1, todayKey)).toBe('days31to90');
		expect(freshnessBucketFor(start - 90 * DAY_MS, todayKey)).toBe('days31to90');
		expect(freshnessBucketFor(start - 90 * DAY_MS - 1, todayKey)).toBe('days91to365');
		expect(freshnessBucketFor(start - 365 * DAY_MS, todayKey)).toBe('days91to365');
		expect(freshnessBucketFor(start - 365 * DAY_MS - 1, todayKey)).toBe('older');
		// 未来の更新（時計ズレ）も今日扱い
		expect(freshnessBucketFor(start + 2 * DAY_MS, todayKey)).toBe('today');
	});

	it('bucketFreshness がバケット別に数える', () => {
		const counts = bucketFreshness(
			[
				start,
				start - 3 * DAY_MS,
				start - 10 * DAY_MS,
				start - 40 * DAY_MS,
				start - 200 * DAY_MS,
				start - 400 * DAY_MS,
				start - 500 * DAY_MS
			],
			todayKey
		);
		expect(counts).toEqual({
			today: 1,
			days1to7: 1,
			days8to30: 1,
			days31to90: 1,
			days91to365: 1,
			older: 2
		});
	});

	it('閾値はJSTの日付境界と一致する', () => {
		expect(freshnessThresholds(todayKey)).toEqual({
			todayStartMs: start,
			days1to7StartMs: start - 7 * DAY_MS,
			days8to30StartMs: start - 30 * DAY_MS,
			days31to90StartMs: start - 90 * DAY_MS,
			days91to365StartMs: start - 365 * DAY_MS
		});
	});
});

describe('freshnessBarHeight（ログスケールの棒の高さ）', () => {
	it('0件は0、最大のバケットは100%になる', () => {
		expect(freshnessBarHeight(0, 1482)).toBe(0);
		expect(freshnessBarHeight(0, 0)).toBe(0);
		expect(freshnessBarHeight(1482, 1482)).toBe(100);
		expect(freshnessBarHeight(5, 5)).toBe(100);
		expect(freshnessBarHeight(1, 1)).toBe(100);
	});

	it('件数に対して単調増加する（同値で潰れない）', () => {
		const counts = [1, 2, 5, 16, 100, 1482];
		const heights = counts.map((count) => freshnessBarHeight(count, 1482));
		for (let i = 1; i < heights.length; i++) {
			expect(heights[i]).toBeGreaterThan(heights[i - 1]);
		}
		expect(heights[heights.length - 1]).toBe(100);
	});

	it('少件数でもログスケールで下限4%以上が見える（線形より大きい）', () => {
		// 1,482件中16件: 線形なら1%でほぼ見えないが、ログスケールでは約39%
		expect(freshnessBarHeight(16, 1482)).toBe(39);
		expect(freshnessBarHeight(16, 1482)).toBeGreaterThan(Math.round((16 / 1482) * 100));
		expect(freshnessBarHeight(1, 1482)).toBe(9);
		expect(freshnessBarHeight(1, 1482)).toBeGreaterThanOrEqual(4);
	});

	it('極端に大きい最大値でも下限4%を維持し、100%を超えない', () => {
		expect(freshnessBarHeight(1, 1_000_000_000)).toBe(4);
		// max より大きい件数（不整合）でも100%に丸める
		expect(freshnessBarHeight(100, 5)).toBe(100);
	});
});

describe('lastMonthKeys', () => {
	it('年をまたいで直近12ヶ月を古い順に返す', () => {
		expect(lastMonthKeys('2026-01', 12)).toEqual([
			'2025-02',
			'2025-03',
			'2025-04',
			'2025-05',
			'2025-06',
			'2025-07',
			'2025-08',
			'2025-09',
			'2025-10',
			'2025-11',
			'2025-12',
			'2026-01'
		]);
		expect(lastMonthKeys('2026-12', 12)).toEqual([
			'2026-01',
			'2026-02',
			'2026-03',
			'2026-04',
			'2026-05',
			'2026-06',
			'2026-07',
			'2026-08',
			'2026-09',
			'2026-10',
			'2026-11',
			'2026-12'
		]);
		expect(lastMonthKeys('2026-03', 3)).toEqual(['2026-01', '2026-02', '2026-03']);
	});
});
