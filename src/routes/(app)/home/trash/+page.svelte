<script lang="ts">
	import type { Component } from 'svelte';
	import TimelinePost from '$lib/components/TimelinePost.svelte';
	import type { Note } from '$lib/types';
	import { invalidateAll } from '$app/navigation';
	import SortSelector from '$lib/components/SortSelector.svelte';
	import { sortNotes, type SortKey } from '$lib/utils/note-utils';
	import { t } from '$lib/i18n/t.svelte';

	let { data } = $props();

	let editingNoteId: string | null = $state(null);
	let sortKey: SortKey = $state('updatedAt_desc');

	const rawNotes = $derived(data.notes || []);
	const notes = $derived(sortNotes(rawNotes, sortKey));

	function handleEdit(event: CustomEvent<Note>) {
		editingNoteId = event.detail.id;
	}

	function handleCloseEdit() {
		editingNoteId = null;
	}

	function handleSort(event: CustomEvent<SortKey>) {
		sortKey = event.detail;
	}

	// NoteModal（Tiptap入り・約1.6MB）は開く時だけ読み込む
	let NoteModalComponent = $state<Component<{ noteId: string | null; onclose: () => void }> | null>(
		null
	);
	$effect(() => {
		if (editingNoteId && !NoteModalComponent) {
			import('$lib/components/NoteModal.svelte').then((m) => (NoteModalComponent = m.default));
		}
	});
</script>

<div class="container mx-auto px-4 pt-8 pb-24 lg:pb-8">
	<div class="mx-auto max-w-2xl">
		<div class="mb-4 flex items-center justify-between">
			<h1 class="text-2xl font-bold">{t('home.trash.title')}</h1>
			<SortSelector bind:value={sortKey} on:sort={handleSort} />
		</div>
		<div class="flex flex-col space-y-4">
			{#each notes as note (note.id)}
				<TimelinePost {note} mode="trash" on:edit={handleEdit} on:delete={() => invalidateAll()} />
			{:else}
				<p class="text-base-content text-opacity-60 text-center">{t('home.trash.empty')}</p>
			{/each}
		</div>
	</div>
</div>

{#if NoteModalComponent}
	<NoteModalComponent noteId={editingNoteId} onclose={handleCloseEdit} />
{/if}
