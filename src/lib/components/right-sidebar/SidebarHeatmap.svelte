<script lang="ts">
	import ActivityHeatmap from '$lib/components/ActivityHeatmap.svelte';
	import { t } from '$lib/i18n/t.svelte';
	import { buildActivityGrid } from '$lib/utils/activity';
	import { RIGHT_SIDEBAR_HEATMAP_DAYS, type SidebarActivity } from '$lib/utils/right-sidebar';

	let { data }: { data: SidebarActivity | null } = $props();

	const days = RIGHT_SIDEBAR_HEATMAP_DAYS;
	const today = $derived(data?.today ?? '');
	const dailyCounts = $derived(data?.dailyCounts ?? {});
	// 表示範囲（直近120日）の合計。activity ページの365日分が来ても範囲外は数えない
	const total = $derived(today ? buildActivityGrid(today, dailyCounts, days).total : 0);
</script>

{#if today}
	<div data-testid="widget-heatmap">
		<ActivityHeatmap
			{dailyCounts}
			{today}
			{days}
			compact
			title={t('core.sidebar.heatmapTitle')}
			ariaLabel={t('core.sidebar.heatmapAria', { days })}
			totalText={t('core.sidebar.heatmapTotal', { days, count: total })}
		/>
	</div>
{/if}
