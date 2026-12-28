// 右サイドバーのウィジェットID → コンポーネントの対応表。
// 表示するかどうか・並び順は utils/right-sidebar.ts の配列で決める。
import type { Component } from 'svelte';
import type { RightSidebarWidgetId, SidebarActivity } from '$lib/utils/right-sidebar';
import SidebarClock from './SidebarClock.svelte';
import SidebarHeatmap from './SidebarHeatmap.svelte';
import SidebarStreak from './SidebarStreak.svelte';

export type SidebarWidgetProps = {
	data: SidebarActivity | null;
};

export const SIDEBAR_WIDGET_COMPONENTS: Record<
	RightSidebarWidgetId,
	Component<SidebarWidgetProps>
> = {
	streak: SidebarStreak,
	heatmap: SidebarHeatmap,
	clock: SidebarClock
};
