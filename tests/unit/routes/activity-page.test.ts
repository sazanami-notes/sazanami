import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import type { Component } from 'svelte';
// ルートコンポーネントを直接 SSR して、表示される HTML を検証する。
import ActivityPage from '../../../src/routes/(app)/home/activity/+page.svelte';

const Page = ActivityPage as unknown as Component<{ data: Record<string, unknown> }>;

const months = Array.from({ length: 12 }, (_, i) => ({
	month: `2026-${String(i + 1).padStart(2, '0')}`,
	count: i === 11 ? 2 : i === 10 ? 1 : i === 5 ? 1 : 0
}));

function buildActivity(overrides: Record<string, unknown> = {}) {
	return {
		today: '2026-12-26',
		dailyCounts: { '2026-12-26': 3, '2026-12-25': 1 },
		freshness: {
			buckets: [
				{ key: 'today', count: 5 },
				{ key: 'days1to7', count: 2 },
				{ key: 'days8to30', count: 1 },
				{ key: 'days31to90', count: 1 },
				{ key: 'days91to365', count: 1 },
				{ key: 'older', count: 0 }
			],
			total: 10
		},
		monthly: { months, total: 4 },
		streak: { count: 3, loggedInToday: true },
		...overrides
	};
}

function ssr(activity = buildActivity()) {
	return render(Page, { props: { data: { activity } } });
}

/** 指定した鮮度バケットの列のHTML断片を取り出す（次のバケットまで）。 */
function bucketMarkup(body: string, key: string): string {
	const segments = body.split('data-bucket="').slice(1);
	return segments.find((segment) => segment.startsWith(`${key}"`)) ?? '';
}

describe('アクティビティページ /home/activity', () => {
	it('見出し・3つのグラフ・連続ログインを出す', () => {
		const { body, head } = ssr();

		expect(head).toContain('<title>アクティビティ - Sazanami</title>');
		expect(body).toContain('アクティビティ');
		expect(body).toContain('ノートの作成・更新の記録');
		expect(body).toContain('連続ログイン 3日');
		expect(body).toContain('今日ログイン済み');
		expect(body).toContain('作成・更新したノート数');
		expect(body).toContain('過去1年の合計: 4件');
		expect(body).toContain('ノートの鮮度');
		expect(body).toContain('最終更新からの経過時間ごとのノート数');
		expect(body).toContain('更新日時の分布');
		expect(body).toContain('直近12ヶ月・月別の更新ノート数');
	});

	it('草は日ごとの件数とレベル・日付入りaria-labelを持つ', () => {
		const { body } = ssr();

		expect(body).toContain('aria-label="2026-12-26: 3件"');
		expect(body).toContain('title="2026-12-26: 3件"');
		expect(body).toContain('aria-label="2026-12-25: 1件"');
		expect(body).toMatch(/data-date="2026-12-26"[^>]*data-count="3"[^>]*data-level="2"/);
		expect(body).toContain('活動した日: 2日');
		expect(body).toContain('role="group"');
		expect(body).toContain('aria-label="過去1年のアクティビティ（作成・更新したノート数）"');
	});

	it('鮮度はバケット別の件数と割合を表示する', () => {
		const { body } = ssr();

		expect(body).toContain('data-bucket="today"');
		expect(body).toContain('aria-label="今日: 5件（50%）"');
		expect(body).toContain('aria-label="1〜7日: 2件（20%）"');
		expect(body).toContain('aria-label="8〜30日: 1件（10%）"');
		expect(body).toContain('aria-label="31〜90日: 1件（10%）"');
		expect(body).toContain('aria-label="91〜365日: 1件（10%）"');
		expect(body).toContain('aria-label="1年以上: 0件（0%）"');
	});

	it('鮮度の棒の高さはログスケールで描き、注記を出す', () => {
		const { body } = ssr();

		expect(body).toContain('棒の高さはログスケール');
		// 最大の「今日」(5件) = 100%。少件数もログスケールで見える。
		expect(bucketMarkup(body, 'today')).toContain('height: 100%');
		expect(bucketMarkup(body, 'days1to7')).toContain('height: 61%'); // 2件
		expect(bucketMarkup(body, 'days8to30')).toContain('height: 39%'); // 1件
		// 0件は棒を描かず線だけ（高さ指定なし）
		expect(bucketMarkup(body, 'older')).not.toContain('height:');
		expect(bucketMarkup(body, 'older')).toContain('h-px');
	});

	it('最大が大きくても少件数の棒が見える（ログスケール）', () => {
		const { body } = ssr(
			buildActivity({
				freshness: {
					buckets: [
						{ key: 'today', count: 16 },
						{ key: 'days1to7', count: 3 },
						{ key: 'days8to30', count: 1 },
						{ key: 'days31to90', count: 1 },
						{ key: 'days91to365', count: 300 },
						{ key: 'older', count: 1482 }
					],
					total: 1803
				}
			})
		);

		expect(bucketMarkup(body, 'older')).toContain('height: 100%');
		expect(bucketMarkup(body, 'days91to365')).toContain('height: 78%');
		expect(bucketMarkup(body, 'today')).toContain('height: 39%');
		expect(bucketMarkup(body, 'days1to7')).toContain('height: 19%');
		expect(bucketMarkup(body, 'days8to30')).toContain('height: 9%');
		// 件数・割合は実数のまま（スケールは見た目だけ）
		expect(body).toContain('aria-label="今日: 16件（1%）"');
		expect(body).toContain('aria-label="1年以上: 1482件（82%）"');
	});

	it('鮮度の並びは左が古い→右が新しい（反転を維持）', () => {
		const { body } = ssr();
		const order = ['older', 'days91to365', 'days31to90', 'days8to30', 'days1to7', 'today'];
		const positions = order.map((key) => body.indexOf(`data-bucket="${key}"`));

		expect(positions.every((position) => position >= 0)).toBe(true);
		expect([...positions].sort((a, b) => a - b)).toEqual(positions);
	});

	it('更新日時の分布は12ヶ月分の棒と合計を出す', () => {
		const { body } = ssr();

		expect(body).toContain('直近12ヶ月の合計: 4件');
		expect(body).toContain('data-month="2026-01"');
		expect(body).toContain('data-month="2026-12"');
		expect(body).toContain('data-month="2026-12" data-count="2"');
		expect(body).toContain('aria-label="12月: 2件"');
		expect(body).toMatch(/data-month="2026-11"[^>]*data-count="1"/);
	});

	it('今日まだログインしていない場合は前日までの連続数を出す', () => {
		const { body } = ssr(buildActivity({ streak: { count: 2, loggedInToday: false } }));

		expect(body).toContain('連続ログイン 2日');
		expect(body).toContain('今日は未ログイン（前日までの連続日数）');
		expect(body).not.toContain('今日ログイン済み');
	});

	it('連続記録が無い場合は0日と案内を出す', () => {
		const { body } = ssr(buildActivity({ streak: { count: 0, loggedInToday: false } }));

		expect(body).toContain('連続ログイン 0日');
		expect(body).toContain('連続記録はまだありません');
	});

	it('ノートが無くても0件で描画できる', () => {
		const { body } = ssr(
			buildActivity({
				dailyCounts: {},
				freshness: {
					buckets: [
						{ key: 'today', count: 0 },
						{ key: 'days1to7', count: 0 },
						{ key: 'days8to30', count: 0 },
						{ key: 'days31to90', count: 0 },
						{ key: 'days91to365', count: 0 },
						{ key: 'older', count: 0 }
					],
					total: 0
				},
				monthly: {
					months: months.map((m) => ({ ...m, count: 0 })),
					total: 0
				}
			})
		);

		expect(body).toContain('まだノートがありません');
		expect(body).toContain('過去1年の合計: 0件');
		expect(body).toContain('直近12ヶ月の合計: 0件');
	});
});
