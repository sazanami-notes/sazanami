<script lang="ts">
	import { page } from '$app/stores';
	import { get } from 'svelte/store';
	import type { Note } from '$lib/types';
	import MemoCard from '$lib/components/MemoCard.svelte';
	import TagFilter from '$lib/components/TagFilter.svelte';
	import SortSelector from '$lib/components/SortSelector.svelte';
	import { sortNotes, type SortKey } from '$lib/utils/note-utils';
	import { t } from '$lib/i18n/t.svelte';

	let selectedTags: string[] = [];
	let filteredNotes: Note[] = [];
	let sortKey: SortKey = 'updatedAt_desc';

	$: allTags = ($page.data.allTags || []) as string[];

	$: {
		const notesStore = (get(page).data.notes || []) as Note[];
		const filtered = notesStore.filter((note: Note) => {
			const matchesTags =
				selectedTags.length === 0 || selectedTags.every((tag) => note.tags?.includes(tag));
			return matchesTags;
		});
		filteredNotes = sortNotes(filtered, sortKey);
	}

	function handleTagSelect(event: CustomEvent<string[]>) {
		selectedTags = event.detail;
	}

	function handleSort(event: CustomEvent<SortKey>) {
		sortKey = event.detail;
	}
</script>

<div class="container mx-auto px-4 py-8">
	<div class="mb-6 flex items-center justify-between">
		<h1 class="text-3xl font-bold">{t('home.boxArchived.title')}</h1>
		<a href="/home/box" class="btn btn-ghost btn-sm">{t('home.box.back')}</a>
	</div>

	<div class="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
		<div class="flex-1">
			<TagFilter {allTags} on:filter={handleTagSelect} />
		</div>
		<div class="shrink-0">
			<SortSelector bind:value={sortKey} on:sort={handleSort} />
		</div>
	</div>

	<div class="grid grid-cols-1 gap-4 md:grid-cols-2">
		{#each filteredNotes as note (note.id)}
			<MemoCard {note} linkToDetail={true} />
		{/each}
	</div>

	{#if filteredNotes.length === 0}
		<div class="py-12 text-center">
			<p class="opacity-50">{t('home.boxArchived.empty')}</p>
		</div>
	{/if}
</div>
