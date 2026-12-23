<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import type { Note } from '$lib/types';
	import MemoCard from '$lib/components/MemoCard.svelte';
	import TagFilter from '$lib/components/TagFilter.svelte';
	import SortSelector from '$lib/components/SortSelector.svelte';
	import type { SortKey } from '$lib/utils/note-utils';
	import { rememberBoxListQuery } from '$lib/utils/box-list-return';
	import { ulid } from 'ulid';
	import { t } from '$lib/i18n/t.svelte';

	type Visibility = 'all' | 'public' | 'private';

	// 並び替え・タグ・公開範囲は URL のクエリに持つ。
	// ノートを開いて戻っても URL がそのままなので状態が復元される。
	// 並び替え・絞り込みはサーバーが全件に対して行う（読み込み済みの60件だけを並べ替えない）。
	$: sortKey = (($page.data.sort as SortKey | undefined) ?? 'updatedAt_desc') as SortKey;
	$: selectedTags = (($page.data.filterTags as string[] | undefined) ?? []) as string[];
	$: visibilityFilter = (($page.data.visibility as Visibility | undefined) ?? 'all') as Visibility;
	let isCreating = false;
	// 追加読み込み分（1ページ60件）
	let extraNotes: Note[] = [];
	let isLoadingMore = false;
	let loadMoreError = '';

	$: allTags = ($page.data.allTags || []) as string[];
	// 詳細画面の「一覧に戻る」や削除後の遷移でクエリが失われないよう控えておく
	$: rememberBoxListQuery($page.url);
	$: total = (($page.data.total ?? 0) as number) || 0;
	$: loadedCount = ((($page.data.notes || []) as Note[]).length || 0) + extraNotes.length;
	$: hasMore = loadedCount < total;
	$: displayedNotes = [...((($page.data.notes || []) as Note[]) ?? []), ...extraNotes];

	function updateQuery(mutate: (params: URLSearchParams) => void) {
		const target = new URL($page.url);
		mutate(target.searchParams);
		// 遷移の完了を待たずに控える（直後にノートを開かれても戻り先を失わない）
		rememberBoxListQuery(target);
		extraNotes = [];
		loadMoreError = '';
		goto(target, { keepFocus: true, noScroll: true, replaceState: true });
	}

	function handleTagSelect(event: CustomEvent<string[]>) {
		const tags = event.detail;
		updateQuery((params) => {
			params.delete('tag');
			for (const tag of tags) params.append('tag', tag);
		});
	}

	function handleSort(event: CustomEvent<SortKey>) {
		const next = event.detail;
		updateQuery((params) => {
			if (next === 'updatedAt_desc') params.delete('sort');
			else params.set('sort', next);
		});
	}

	function handleVisibility(next: Visibility) {
		updateQuery((params) => {
			if (next === 'all') params.delete('vis');
			else params.set('vis', next);
		});
	}

	async function loadMore() {
		if (isLoadingMore || !hasMore) return;
		isLoadingMore = true;
		loadMoreError = '';
		try {
			const pageSize = (($page.data.pageSize ?? 60) as number) || 60;
			const nextPage = Math.floor(loadedCount / pageSize) + 1;
			// サーバー側の並び順・絞り込み条件と揃える
			const params = new URLSearchParams({
				status: 'box',
				page: String(nextPage),
				limit: String(pageSize)
			});
			if (sortKey !== 'updatedAt_desc') params.set('sort', sortKey);
			for (const tag of selectedTags) params.append('tag', tag);
			if (visibilityFilter !== 'all') params.set('vis', visibilityFilter);
			const res = await fetch(`/api/notes?${params.toString()}`, {
				credentials: 'same-origin'
			});
			if (!res.ok) throw new Error(`status ${res.status}`);
			const data = (await res.json()) as { notes?: Note[] };
			const seen = new Set([
				...((($page.data.notes || []) as Note[]) || []).map((n) => n.id),
				...extraNotes.map((n) => n.id)
			]);
			const fetched = (data.notes ?? []).filter((note) => !seen.has(note.id));
			if (fetched.length === 0) {
				loadMoreError = t('home.box.noMoreNotes');
			}
			extraNotes = [...extraNotes, ...fetched];
		} catch (error) {
			console.error('Failed to load more notes', error);
			loadMoreError = t('home.box.loadMoreFailed');
		} finally {
			isLoadingMore = false;
		}
	}

	async function createNewNote() {
		isCreating = true;
		try {
			const randomId = ulid().toLowerCase().substring(0, 8);
			const title = t('home.box.untitledTitle', { id: randomId });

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
			alert(t('home.box.createFailed'));
		} finally {
			isCreating = false;
		}
	}
</script>

<div class="container mx-auto px-4 pt-8 pb-24 lg:pb-8">
	<div class="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
		<h1 class="text-2xl font-bold">{t('home.box.title')}</h1>
		<div class="flex flex-wrap gap-2">
			<a href="/home/box/archived" class="btn btn-ghost btn-sm"> {t('home.box.archivedLink')} </a>
			<a href="/home/box/deleted" class="btn btn-ghost btn-sm"> {t('home.box.deletedLink')} </a>
			<button
				onclick={createNewNote}
				disabled={isCreating}
				class:loading={isCreating}
				class="btn btn-primary btn-sm"
			>
				{#if isCreating}
					{t('home.box.creating')}
				{:else}
					{t('home.box.newNote')}
				{/if}
			</button>
		</div>
	</div>

	<div class="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
		<div class="flex-1">
			<TagFilter {allTags} {selectedTags} on:filter={handleTagSelect} />
		</div>
		<div class="flex shrink-0 items-center gap-2">
			<div class="join" role="group" aria-label={t('home.box.visibilityFilterLabel')}>
				<button
					class="btn btn-sm join-item"
					class:btn-active={visibilityFilter === 'all'}
					aria-pressed={visibilityFilter === 'all'}
					onclick={() => handleVisibility('all')}
				>
					{t('home.box.visibilityAll')}
				</button>
				<button
					class="btn btn-sm join-item"
					class:btn-active={visibilityFilter === 'public'}
					aria-pressed={visibilityFilter === 'public'}
					title={t('home.box.visibilityPublicTitle')}
					onclick={() => handleVisibility('public')}
				>
					{t('home.box.visibilityPublic')}
				</button>
				<button
					class="btn btn-sm join-item"
					class:btn-active={visibilityFilter === 'private'}
					aria-pressed={visibilityFilter === 'private'}
					title={t('home.box.visibilityPrivateTitle')}
					onclick={() => handleVisibility('private')}
				>
					{t('home.box.visibilityPrivate')}
				</button>
			</div>
			<SortSelector value={sortKey} on:sort={handleSort} />
		</div>
	</div>

	<div class="grid grid-cols-2 gap-3 md:grid-cols-3">
		{#each displayedNotes as note (note.id)}
			<MemoCard {note} linkToDetail={true} showPin />
		{/each}
	</div>

	{#if displayedNotes.length === 0}
		<div class="py-12 text-center">
			<p class="opacity-50">{t('home.box.empty')}</p>
		</div>
	{/if}

	{#if total > 0}
		<div class="mt-6 flex flex-col items-center gap-2">
			<p class="text-base-content/50 text-xs">
				{displayedNotes.length === total
					? t('home.box.totalAll', { total })
					: t('home.box.showing', { loaded: loadedCount, total })}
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
						{t('home.box.loading')}
					{:else}
						{t('home.box.loadMore')}
					{/if}
				</button>
			{/if}
			{#if loadMoreError}
				<p class="text-error text-xs">{loadMoreError}</p>
			{/if}
		</div>
	{/if}
</div>
