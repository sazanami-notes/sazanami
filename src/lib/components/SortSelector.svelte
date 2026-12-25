<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import type { SortKey } from '$lib/utils/note-utils';
	import { t } from '$lib/i18n/t.svelte';

	const dispatch = createEventDispatcher<{ sort: SortKey }>();

	export let value: SortKey = 'updatedAt_desc';
	// イベント（on:sort）に加えてコールバックでも受けられるようにする（runes モードの親から使う時用）。
	export let onsort: ((value: SortKey) => void) | null = null;

	// 選択肢はテンプレート側で呼び、表示言語の切替に追従させる
	function sortOptions(): { value: SortKey; label: string }[] {
		return [
			{ value: 'updatedAt_desc', label: t('home.sort.updatedDesc') },
			{ value: 'updatedAt_asc', label: t('home.sort.updatedAsc') },
			{ value: 'createdAt_desc', label: t('home.sort.createdDesc') },
			{ value: 'createdAt_asc', label: t('home.sort.createdAsc') },
			{ value: 'lastViewedAt_desc', label: t('home.sort.viewedDesc') },
			{ value: 'title_asc', label: t('home.sort.titleAsc') },
			{ value: 'title_desc', label: t('home.sort.titleDesc') }
		];
	}

	function handleChange(event: Event) {
		const target = event.target as HTMLSelectElement;
		value = target.value as SortKey;
		dispatch('sort', value);
		onsort?.(value);
	}
</script>

<div class="flex items-center gap-2">
	<label for="sort-select" class="text-sm whitespace-nowrap opacity-70">
		{t('home.sort.label')}
	</label>
	<select
		id="sort-select"
		class="select select-bordered select-sm w-full max-w-xs"
		bind:value
		on:change={handleChange}
	>
		{#each sortOptions() as option (option.value)}
			<option value={option.value}>{option.label}</option>
		{/each}
	</select>
</div>
