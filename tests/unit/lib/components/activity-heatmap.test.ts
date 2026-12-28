import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import ActivityHeatmap from '$lib/components/ActivityHeatmap.svelte';

// プロフィール等でも再利用する想定のヒートマップ単体をSSRで検証する。
type HeatmapProps = {
	today: string;
	dailyCounts: Record<string, number>;
	days?: number;
	title?: string;
	metricLabel?: string;
	totalText?: string;
	ariaLabel?: string;
	compact?: boolean;
};

function ssr(props: HeatmapProps) {
	return render(ActivityHeatmap, { props }).body;
}

describe('ActivityHeatmap（再利用コンポーネント）', () => {
	it('日付→件数マップとtodayからグリッド・合計・凡例を描画する', () => {
		const html = ssr({
			today: '2026-12-26',
			dailyCounts: { '2026-12-26': 4, '2026-12-25': 1 }
		});

		expect(html).toContain('アクティビティ（過去1年）');
		expect(html).toContain('作成・更新したノート数');
		expect(html).toContain('過去1年の合計: 5件');
		expect(html).toContain('活動した日: 2日');
		expect(html).toContain('aria-label="2026-12-26: 4件"');
		expect(html).toContain('aria-label="2026-12-25: 1件"');
		expect(html).toMatch(/data-date="2026-12-26"[^>]*data-count="4"[^>]*data-level="3"/);
		expect(html).toContain('role="group"');
		expect(html).toContain('少ない');
		expect(html).toContain('多い');
		// 365日分のセル
		expect(html.match(/data-date="/g)).toHaveLength(365);
	});

	it('daysで表示日数を変えられ、見出し・合計文言を差し替えられる', () => {
		const html = ssr({
			today: '2026-12-26',
			days: 14,
			dailyCounts: { '2026-12-20': 2 },
			title: '今週の記録',
			metricLabel: '書いたノート',
			totalText: '合計 2件'
		});

		expect(html).toContain('今週の記録');
		expect(html).toContain('書いたノート');
		expect(html).toContain('合計 2件');
		expect(html.match(/data-date="/g)).toHaveLength(14);
		expect(html).toContain('data-date="2026-12-13"');
		expect(html).toContain('data-date="2026-12-26"');
		expect(html).toContain('aria-label="2026-12-20: 2件"');
	});

	it('件数0の日もセルを描画する（空マップ）', () => {
		const html = ssr({ today: '2026-12-26', dailyCounts: {} });
		expect(html.match(/data-date="/g)).toHaveLength(365);
		expect(html).toContain('過去1年の合計: 0件');
		expect(html).toContain('活動した日: 0日');
	});

	it('compactは説明文と曜日ラベルを省いて狭い場所向けに描画する', () => {
		const html = ssr({
			today: '2026-12-26',
			days: 120,
			dailyCounts: { '2026-12-26': 2 },
			title: 'アクティビティ',
			ariaLabel: '直近120日のアクティビティ',
			totalText: '直近120日: 2件',
			compact: true
		});

		expect(html).toContain('aria-label="直近120日のアクティビティ"');
		expect(html).toContain('直近120日: 2件');
		expect(html.match(/data-date="/g)).toHaveLength(120);
		// 非compactの説明文・曜日ラベル列は出さない
		expect(html).not.toContain('作成・更新したノート数');
		expect(html).not.toContain('pr-1');
		expect(html).toContain('p-3');
		expect(html).not.toContain('p-4');
	});
});
