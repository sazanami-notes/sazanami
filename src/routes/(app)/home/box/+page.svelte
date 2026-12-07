<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { get } from 'svelte/store';
	import type { Note } from '$lib/types';
	import MemoCard from '$lib/components/MemoCard.svelte';
	import TagFilter from '$lib/components/TagFilter.svelte';
	import SortSelector from '$lib/components/SortSelector.svelte';
	import { sortNotes, type SortKey } from '$lib/utils/note-utils';
	import { ulid } from 'ulid';

	let selectedTags: string[] = [];
	let filteredNotes: Note[] = [];
	// 初期値はサーバーが返した並び順（閲覧日ソートはページングの都合でサーバー側で並べる）
	let sortKey: SortKey = (($page.data.sort as SortKey | undefined) ?? 'updatedAt_desc') as SortKey;
	let isCreating = false;
	// 追加読み込み分（1ページ60件）
	let extraNotes: Note[] = [];
	let isLoadingMore = false;
	let loadMoreError = '';

	$: allTags = ($page.data.allTags || []) as string[];
	// /home/box?tag=xxx で来たらそのタグを選択状態にする（タグ一覧ページからのリンク用）
	$: tagParam = ($page.url.searchParams.get('tag') ?? '').trim();
	$: if (tagParam && !selectedTags.includes(tagParam)) {
		selectedTags = [tagParam];
	}
	$: total = (($page.data.total ?? 0) as number) || 0;
	$: loadedCount = ((($page.data.notes || []) as Note[]).length || 0) + extraNotes.length;
	$: hasMore = loadedCount < total;

	$: {
		const notesStore = [...((get(page).data.notes || []) as Note[]), ...extraNotes];
		const filtered = notesStore.filter((note: Note) => {
			const matchesTags =
				selectedTags.length === 0 || selectedTags.every((tag) => note.tags?.includes(tag));
			return matchesTags;
		});
		filteredNotes = sortNotes(filtered, sortKey);
	}

	async function loadMore() {
		if (isLoadingMore || !hasMore) return;
		isLoadingMore = true;
		loadMoreError = '';
		try {
			const pageSize = (($page.data.pageSize ?? 60) as number) || 60;
			const nextPage = Math.floor(loadedCount / pageSize) + 1;
			// サーバー側の並び順とページを揃える（閲覧日ソートを引き継ぐ）
			const sortParam = sortKey === 'lastViewedAt_desc' ? '&sort=lastViewedAt_desc' : '';
			const res = await fetch(
				`/api/notes?status=box&page=${nextPage}&limit=${pageSize}${sortParam}`,
				{
					credentials: 'same-origin'
				}
			);
			if (!res.ok) throw new Error(`status ${res.status}`);
			const data = (await res.json()) as { notes?: Note[] };
			const seen = new Set([
				...((($page.data.notes || []) as Note[]) || []).map((n) => n.id),
				...extraNotes.map((n) => n.id)
			]);
			const fetched = (data.notes ?? []).filter((note) => !seen.has(note.id));
			if (fetched.length === 0) {
				loadMoreError = '新しいノートが見つかりませんでした';
			}
			extraNotes = [...extraNotes, ...fetched];
		} catch (error) {
			console.error('Failed to load more notes', error);
			loadMoreError = '追加の読み込みに失敗しました';
		} finally {
			isLoadingMore = false;
		}
	}

	async function createNewNote() {
		isCreating = true;
		try {
			const randomId = ulid().toLowerCase().substring(0, 8);
			const title = `無題のメモ - ${randomId}`;

			const response = await fetch('/api/notes', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({
					title,
					content: '',
					status: 'box',
					skipTimeline: true
				})
			});

			if (!response.ok) {
				const error = (await response.json()) as { message?: string };
				console.error('Failed to create note:', error);
				throw new Error(error.message || 'Failed to create note');
			}

			const newNote = (await response.json()) as { id: string };
			await goto(`/home/note/${newNote.id}`);
		} catch (error) {
			console.error('Error creating new note:', error);
			alert('メモの作成に失敗しました');
		} finally {
			isCreating = false;
		}
	}

	function handleTagSelect(event: CustomEvent<string[]>) {
		selectedTags = event.detail;
	}

	function handleSort(event: CustomEvent<SortKey>) {
		sortKey = event.detail;
		// 閲覧日ソートは「未閲覧を末尾」にした全件順序が要るので、読み込み済みの
		// 60件だけを並べ替えず、サーバーから1ページ目を取り直す。
		const target = new URL($page.url);
		if (sortKey === 'lastViewedAt_desc') {
			target.searchParams.set('sort', 'lastViewedAt_desc');
		} else {
			target.searchParams.delete('sort');
		}
		if (target.search !== $page.url.search) {
			extraNotes = [];
			loadMoreError = '';
			goto(target, { keepFocus: true, noScroll: true, replaceState: true });
		}
	}
</script>

<div class="container mx-auto px-4 pt-8 pb-24 lg:pb-8">
	<div class="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
		<h1 class="text-2xl font-bold">ノート一覧</h1>
		<div class="flex flex-wrap gap-2">
			<a href="/home/box/archived" class="btn btn-ghost btn-sm"> 📁 アーカイブ </a>
			<a href="/home/box/deleted" class="btn btn-ghost btn-sm"> 🗑️ 削除済み </a>
			<button
				onclick={createNewNote}
				disabled={isCreating}
				class:loading={isCreating}
				class="btn btn-primary btn-sm"
			>
				{#if isCreating}
					作成中...
				{:else}
					新規ノート作成
				{/if}
			</button>
		</div>
	</div>

	<div class="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
		<div class="flex-1">
			<TagFilter {allTags} on:filter={handleTagSelect} />
		</div>
		<div class="shrink-0">
			<SortSelector bind:value={sortKey} on:sort={handleSort} />
		</div>
	</div>

	<div class="grid grid-cols-2 gap-3 md:grid-cols-3">
		{#each filteredNotes as note (note.id)}
			<MemoCard {note} linkToDetail={true} />
		{/each}
	</div>

	{#if filteredNotes.length === 0}
		<div class="py-12 text-center">
			<p class="opacity-50">メモが見つかりません</p>
		</div>
	{/if}

	{#if total > 0}
		<div class="mt-6 flex flex-col items-center gap-2">
			<p class="text-base-content/50 text-xs">
				{filteredNotes.length === total ? `全${total}件` : `${loadedCount} / ${total}件を表示`}
			</p>
			{#if hasMore}
				<button
					class="btn btn-outline btn-sm"
					onclick={loadMore}
					disabled={isLoadingMore}
					type="button"
				>
					{#if isLoadingMore}
						<span class="loading loading-spinner loading-xs"></span>
						読み込み中…
					{:else}
						さらに読み込む
					{/if}
				</button>
			{/if}
			{#if loadMoreError}
				<p class="text-error text-xs">{loadMoreError}</p>
			{/if}
		</div>
	{/if}
</div>
