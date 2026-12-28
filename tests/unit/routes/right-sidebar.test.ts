import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import RightSidebar from '../../../src/lib/components/RightSidebar.svelte';
import SidebarClock from '../../../src/lib/components/right-sidebar/SidebarClock.svelte';
import { SIDEBAR_WIDGET_COMPONENTS } from '../../../src/lib/components/right-sidebar/registry';
import {
	RIGHT_SIDEBAR_HEATMAP_DAYS,
	RIGHT_SIDEBAR_WIDGET_IDS,
	isRightSidebarWidgetId,
	resolveRightSidebarWidgets,
	type RightSidebarWidgetId,
	type SidebarActivity
} from '$lib/utils/right-sidebar';
import { formatClockDate, formatClockTime } from '$lib/utils/clock';

const activity: SidebarActivity = {
	today: '2026-12-26',
	dailyCounts: { '2026-12-26': 3, '2026-12-25': 1 },
	streak: { count: 3, loggedInToday: true }
};

function renderSidebar(props: {
	data: SidebarActivity;
	widgets?: readonly RightSidebarWidgetId[];
}): string {
	return render(RightSidebar, { props }).body;
}

describe('右サイドバー（ウィジェット）', () => {
	it('時計・連続ログイン・ヒートマップを既定の順でSSR描画する', () => {
		const html = renderSidebar({ data: activity });

		const streakIndex = html.indexOf('data-widget="streak"');
		const heatmapIndex = html.indexOf('data-widget="heatmap"');
		const clockIndex = html.indexOf('data-widget="clock"');
		expect(streakIndex).toBeGreaterThan(-1);
		expect(streakIndex).toBeGreaterThan(clockIndex);
		expect(heatmapIndex).toBeGreaterThan(streakIndex);

		// 連続ログイン（今日ログイン済み）
		expect(html).toContain('連続ログイン');
		expect(html).toContain('3日');
		expect(html).toContain('今日ログイン済み');

		// ヒートマップは直近120日のコンパクト表示
		expect(html).toContain('aria-label="直近120日のアクティビティ（作成・更新したノート数）"');
		expect(html).toContain('直近120日: 4件');
		expect(html.match(/data-date="/g)).toHaveLength(RIGHT_SIDEBAR_HEATMAP_DAYS);
		expect(html).toContain('data-date="2026-12-26"');

		// 時計はSSRではプレースホルダ（クライアントでマウント後に実時刻へ）
		expect(html).toContain('data-testid="clock-time"');
		expect(html).toContain('--:--:--');
		expect(html).not.toMatch(/\d{2}:\d{2}:\d{2}/);
	});

	it('今日未ログインなら前日までの連続日数と状態を出す', () => {
		const html = renderSidebar({
			data: { ...activity, streak: { count: 2, loggedInToday: false } }
		});

		expect(html).toContain('2日');
		expect(html).toContain('今日は未ログイン（前日までの連続日数）');
		expect(html).not.toContain('今日ログイン済み');
	});

	it('連続記録が無い時は0日と案内を出す', () => {
		const html = renderSidebar({
			data: { ...activity, streak: { count: 0, loggedInToday: false } }
		});

		expect(html).toContain('0日');
		expect(html).toContain('連続記録はまだありません');
	});

	it('widgetsを指定すると表示するウィジェットと並び順を変えられる', () => {
		const html = renderSidebar({ data: activity, widgets: ['clock', 'streak'] });

		expect(html).toContain('data-widget="clock"');
		expect(html).toContain('data-widget="streak"');
		expect(html).not.toContain('data-widget="heatmap"');
		expect(html.indexOf('data-widget="clock"')).toBeLessThan(html.indexOf('data-widget="streak"'));
	});

	it('ヒートマップの合計は表示範囲（120日）の分だけ数える', () => {
		const html = renderSidebar({
			data: {
				...activity,
				// 120日の範囲外（2026-01-01）は合計に含めない
				dailyCounts: { ...activity.dailyCounts, '2026-01-01': 100 }
			}
		});

		expect(html).toContain('直近120日: 4件');
		expect(html).not.toContain('104件');
	});
});

describe('右サイドバーのウィジェット構成', () => {
	it('全ウィジェットIDにコンポーネントが1つずつ登録されている', () => {
		expect(Object.keys(SIDEBAR_WIDGET_COMPONENTS).sort()).toEqual(
			[...RIGHT_SIDEBAR_WIDGET_IDS].sort()
		);
		for (const id of RIGHT_SIDEBAR_WIDGET_IDS) {
			expect(typeof SIDEBAR_WIDGET_COMPONENTS[id]).toBe('function');
		}
	});

	it('既定の並びは clock → streak → heatmap', () => {
		expect(RIGHT_SIDEBAR_WIDGET_IDS).toEqual(['clock', 'streak', 'heatmap']);
	});

	it('resolveRightSidebarWidgetsは未指定で全件、指定時は未知IDと重複を落とす', () => {
		expect(resolveRightSidebarWidgets()).toEqual([...RIGHT_SIDEBAR_WIDGET_IDS]);
		expect(resolveRightSidebarWidgets(null)).toEqual([...RIGHT_SIDEBAR_WIDGET_IDS]);
		expect(resolveRightSidebarWidgets(['clock'])).toEqual(['clock']);
		expect(resolveRightSidebarWidgets(['bogus', 'clock', 'clock', 'streak'])).toEqual([
			'clock',
			'streak'
		]);
		expect(resolveRightSidebarWidgets([])).toEqual([]);
	});

	it('isRightSidebarWidgetIdは既知IDだけ許可する', () => {
		expect(isRightSidebarWidgetId('streak')).toBe(true);
		expect(isRightSidebarWidgetId('clock')).toBe(true);
		expect(isRightSidebarWidgetId('weather')).toBe(false);
		expect(isRightSidebarWidgetId(1)).toBe(false);
	});
});

describe('時計の表示', () => {
	it('SSRでは実時刻を出さずプレースホルダを描画する（ハイドレーション一致）', () => {
		const html = render(SidebarClock, { props: { data: null } }).body;

		expect(html).toContain('data-testid="widget-clock"');
		expect(html).toContain('現在時刻');
		expect(html).toContain('--:--:--');
		expect(html).toContain('—');
		expect(html).not.toMatch(/\d{2}:\d{2}:\d{2}/);
	});

	it('時刻はロケールに合わせて24時間・2桁で整形する', () => {
		const date = new Date('2026-12-27T03:04:05Z');

		expect(formatClockTime(date, 'ja', 'Asia/Tokyo')).toBe('12:04:05');
		expect(formatClockTime(date, 'en', 'Asia/Tokyo')).toBe('12:04:05');
		expect(formatClockTime(date, 'ja', 'UTC')).toBe('03:04:05');
	});

	it('日付もロケールに合わせて整形する', () => {
		const date = new Date('2026-12-27T03:04:05Z');

		const ja = formatClockDate(date, 'ja', 'Asia/Tokyo');
		const en = formatClockDate(date, 'en', 'Asia/Tokyo');
		expect(ja).toContain('2026');
		expect(ja).toContain('12');
		expect(ja).toContain('27');
		expect(en).toContain('2026');
		expect(en).toContain('Dec');
		expect(en).toContain('27');
		expect(en).not.toBe(ja);
	});
});
