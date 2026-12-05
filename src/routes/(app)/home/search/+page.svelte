<script lang="ts">
	import type { Component } from 'svelte';
	import TimelinePost from '$lib/components/TimelinePost.svelte';
	import type { Note } from '$lib/types';
	import SortSelector from '$lib/components/SortSelector.svelte';
	import { sortNotes, type SortKey } from '$lib/utils/note-utils';
	import { SvelteURLSearchParams } from 'svelte/reactivity';

	type SearchPageData = {
		notes: Note[];
		q: string;
		mode?: 'keyword' | 'semantic';
		semanticAvailable?: boolean;
		pagination: {
			page: number;
			total: number;
			totalPages: number;
		};
	};

	let { data }: { data: SearchPageData } = $props();

	let editingNoteId: string | null = $state(null);
	let sortKey: SortKey = $state('updatedAt_desc');

	const rawNotes = $derived(data.notes || []);
	const isSemantic = $derived(data.mode === 'semantic');
	// 意味検索の並びはスコア順なので、クライアント側で並べ替えない
	const notes = $derived(isSemantic ? rawNotes : sortNotes(rawNotes, sortKey));
	const hasQuery = $derived(data.q.trim().length > 0);
	const hasPrev = $derived(data.pagination.page > 1);
	const hasNext = $derived(data.pagination.page < data.pagination.totalPages);

	function handleEdit(event: CustomEvent<Note>) {
		editingNoteId = event.detail.id;
	}

	function handleCloseEdit() {
		editingNoteId = null;
	}

	function handleSort(event: CustomEvent<SortKey>) {
		sortKey = event.detail;
	}

	function modeLink(mode: 'keyword' | 'semantic') {
		const params = new SvelteURLSearchParams();
		if (data.q) params.set('q', data.q);
		if (mode === 'semantic') params.set('mode', 'semantic');
		return `/home/search?${params.toString()}`;
	}

	function buildPageLink(nextPage: number) {
		const params = new SvelteURLSearchParams();
		if (data.q) {
			params.set('q', data.q);
		}
		params.set('page', String(nextPage));
		return `/home/search?${params.toString()}`;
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
		<div class="mb-4 flex items-center justify-between gap-4">
			<div>
				<h1 class="text-2xl font-bold">検索結果</h1>
				{#if hasQuery}
					<p class="text-base-content/70 mt-1 text-sm">
						「{data.q}」の検索結果: {data.pagination.total}件
					</p>
				{:else}
					<p class="text-base-content/70 mt-1 text-sm">検索キーワードを入力してください。</p>
				{/if}
			</div>
			<div class="flex items-center gap-2">
				{#if data.semanticAvailable}
					<div class="join">
						<a
							class="btn btn-xs join-item"
							class:btn-active={data.mode !== 'semantic'}
							href={modeLink('keyword')}>キーワード</a
						>
						<a
							class="btn btn-xs join-item"
							class:btn-active={data.mode === 'semantic'}
							href={modeLink('semantic')}>意味</a
						>
					</div>
				{/if}
				{#if !isSemantic}
					<SortSelector bind:value={sortKey} on:sort={handleSort} />
				{/if}
			</div>
		</div>

		<div class="flex flex-col space-y-4">
			{#if !hasQuery}
				<p class="text-base-content text-opacity-60 text-center">
					ヘッダーの検索バーからキーワードを入力すると結果が表示されます。
				</p>
			{:else}
				{#each notes as note (note.id)}
					<TimelinePost {note} on:edit={handleEdit} />
				{:else}
					<p class="text-base-content text-opacity-60 text-center">
						一致するメモは見つかりませんでした。
					</p>
				{/each}
			{/if}
		</div>

		{#if hasQuery && data.pagination.totalPages > 1}
			<div class="mt-6 flex items-center justify-center gap-2">
				{#if hasPrev}
					<a class="btn btn-sm" href={buildPageLink(data.pagination.page - 1)}>前へ</a>
				{/if}
				<span class="text-base-content/70 text-sm">
					{data.pagination.page} / {data.pagination.totalPages}
				</span>
				{#if hasNext}
					<a class="btn btn-sm" href={buildPageLink(data.pagination.page + 1)}>次へ</a>
				{/if}
			</div>
		{/if}
	</div>
</div>

{#if NoteModalComponent}
	<NoteModalComponent noteId={editingNoteId} onclose={handleCloseEdit} />
{/if}
