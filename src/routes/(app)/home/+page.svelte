<script lang="ts">
	import type { Component } from 'svelte';
	import TimelinePost from '$lib/components/TimelinePost.svelte';
	import type { Note } from '$lib/types';
	import SortSelector from '$lib/components/SortSelector.svelte';
	import QuickCapture from '$lib/components/QuickCapture.svelte';
	import { sortNotes, type SortKey } from '$lib/utils/note-utils';
	import { t } from '$lib/i18n/t.svelte';

	type HomePageData = {
		notes: Note[];
		repliesByParent?: Record<string, (Note & { tags: string[] })[]>;
	};

	let { data }: { data: HomePageData } = $props();

	let editingNoteId: string | null = $state(null);
	let sortKey: SortKey = $state('updatedAt_desc');
	// クイックキャプチャ直後の楽観的反映用（invalidate完了でサーバー値に置き換わる）
	let optimisticNotes = $state<(Note & { tags: string[] })[]>([]);

	const rawNotes = $derived(data.notes || []);
	const notes = $derived([
		...optimisticNotes.filter((o) => !rawNotes.some((r) => r.id === o.id)),
		...sortNotes(rawNotes, sortKey)
	]);
	const repliesByParent = $derived(data.repliesByParent || {});

	function handleCreated(note: Note) {
		// トップレベルの投稿のみ即時追加（リプライは親ツリー側で表示）
		if (!note.parentId) {
			optimisticNotes = [{ ...note, tags: [] }, ...optimisticNotes];
		}
	}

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

{#snippet replyTree(parentId: string)}
	{#if repliesByParent[parentId]?.length}
		<div class="border-base-300 mt-1 ml-4 space-y-2 border-l-2 pl-3">
			{#each repliesByParent[parentId] as reply (reply.id)}
				<TimelinePost note={reply} on:edit={handleEdit} compact />
				{@render replyTree(reply.id)}
			{/each}
		</div>
	{/if}
{/snippet}

<div class="container mx-auto px-4 pt-8 pb-24 lg:pb-8">
	<!-- Timeline Feed -->
	<div class="mx-auto max-w-2xl">
		<div class="mb-4 flex items-center justify-between">
			<h1 class="text-2xl font-bold">{t('home.timeline.title')}</h1>
			<SortSelector bind:value={sortKey} on:sort={handleSort} />
		</div>

		<!-- 取るUI: クイックキャプチャ -->
		<div class="mb-4">
			<QuickCapture oncreated={handleCreated} />
		</div>

		<div class="flex flex-col space-y-4">
			{#each notes as note (note.id)}
				<div>
					<TimelinePost {note} on:edit={handleEdit} />
					{@render replyTree(note.id)}
				</div>
			{:else}
				<p class="text-base-content text-opacity-60 text-center">
					{t('home.timeline.empty')}
				</p>
			{/each}
		</div>
	</div>
</div>

{#if NoteModalComponent}
	<NoteModalComponent noteId={editingNoteId} onclose={handleCloseEdit} />
{/if}
