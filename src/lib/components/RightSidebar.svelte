<script lang="ts">
	import type { RightSidebarWidgetId, SidebarActivity } from '$lib/utils/right-sidebar';
	import { RIGHT_SIDEBAR_WIDGET_IDS, resolveRightSidebarWidgets } from '$lib/utils/right-sidebar';
	import { SIDEBAR_WIDGET_COMPONENTS } from './right-sidebar/registry';

	type Props = {
		data: SidebarActivity;
		/** 将来はユーザー設定から渡す（未指定なら全ウィジェットを既定の順で表示） */
		widgets?: readonly RightSidebarWidgetId[];
	};

	let { data, widgets = RIGHT_SIDEBAR_WIDGET_IDS }: Props = $props();

	const visibleWidgets = $derived(
		resolveRightSidebarWidgets(widgets).map((id) => ({
			id,
			Component: SIDEBAR_WIDGET_COMPONENTS[id]
		}))
	);
</script>

<div class="flex flex-col gap-3" data-testid="right-sidebar-widgets">
	{#each visibleWidgets as { id, Component } (id)}
		<div data-widget={id}>
			<Component {data} />
		</div>
	{/each}
</div>
