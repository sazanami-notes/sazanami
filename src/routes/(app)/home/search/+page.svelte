<script lang="ts">
	import type { Component } from 'svelte';
	import TimelinePost from '$lib/components/TimelinePost.svelte';
	import type { Note } from '$lib/types';
	import SortSelector from '$lib/components/SortSelector.svelte';
	import { sortNotes, type SortKey } from '$lib/utils/note-utils';
	import { SvelteURLSearchParams } from 'svelte/reactivity';

	type SearchMode = 'keyword' | 'semantic' | 'hybrid';

	type SearchPageData = {
		notes: Note[];
		q: string;
		mode?: SearchMode;
		semanticAvailable?: boolean;
		pagination: {
			page: number;
			total: number;
			totalPages: number;
		};
	};

	type SearchApiResponse = {
		q: string;
		mode: SearchMode;
		semanticAvailable: boolean;
		notes: Note[];
		pagination: SearchPageData['pagination'];
	};

	let { data }: { data: SearchPageData } = $props();

	let editingNoteId: string | null = $state(null);
	let sortKey: SortKey = $state('updatedAt_desc');

	// 現在のクエリ・モード。データが差し替わったら非同期取得の結果を捨てる
	const currentMode = $derived<SearchMode>(data.mode ?? 'hybrid');
	const requestKey = $derived(`${data.q}\u0000${currentMode}`);

	// 非同期に取得したハイブリッド／ベクトル検索の結果（キーが一致する時だけ使う）
	let rankedResult = $state<{ key: string; result: SearchApiResponse } | null>(null);
	let loadingKey = $state<string | null>(null);
	let requestSeq = 0;

	$effect(() => {
		const q = data.q;
		const mode = currentMode;
		const key = requestKey;
		const semanticAvailable = data.semanticAvailable ?? false;

		const seq = ++requestSeq;
		loadingKey = null;

		// キーワード検索は SSR の load で取得済みなので非同期取得は不要
		if (!q.trim() || mode === 'keyword' || !semanticAvailable) return;

		loadingKey = key;
		const controller = new AbortController();
		(async () => {
			try {
				const params = new URLSearchParams({ q, mode });
				const response = await fetch(`/api/search?${params.toString()}`, {
					signal: controller.signal
				});
				if (!response.ok) throw new Error(`search request failed: ${response.status}`);
				const result = (await response.json()) as SearchApiResponse;
				if (seq !== requestSeq) return;
				rankedResult = { key, result };
				loadingKey = null;
			} catch {
				if (seq !== requestSeq) return;
				// 失敗しても静かに無視して、キーワード検索の結果を表示したままにする
				loadingKey = null;
			}
		})();

		return () => controller.abort();
	});

	const ranked = $derived(
		rankedResult && rankedResult.key === requestKey ? rankedResult.result : null
	);
	const loadingRanked = $derived(loadingKey === requestKey && ranked === null);

	const rawNotes = $derived(ranked?.notes ?? data.notes ?? []);
	// 意味・ハイブリッドの並びはスコア順なので、クライアント側で並べ替えない
	const isRanked = $derived(currentMode === 'semantic' || currentMode === 'hybrid');
	const notes = $derived(isRanked ? rawNotes : sortNotes(rawNotes, sortKey));
	const pagination = $derived(ranked?.pagination ?? data.pagination);
	const hasQuery = $derived(data.q.trim().length > 0);
	const hasPrev = $derived(pagination.page > 1);
	const hasNext = $derived(pagination.page < pagination.totalPages);

	function handleEdit(event: CustomEvent<Note>) {
		editingNoteId = event.detail.id;
	}

	function handleCloseEdit() {
		editingNoteId = null;
	}

	function handleSort(event: CustomEvent<SortKey>) {
		sortKey = event.detail;
	}

	function modeLink(mode: SearchMode) {
		const params = new SvelteURLSearchParams();
		if (data.q) params.set('q', data.q);
		params.set('mode', mode);
		return `/home/search?${params.toString()}`;
	}

	function buildPageLink(nextPage: number) {
		const params = new SvelteURLSearchParams();
		if (data.q) {
			params.set('q', data.q);
		}
		if (data.mode) {
			params.set('mode', data.mode);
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
						「{data.q}」の検索結果: {pagination.total}件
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
							class:btn-active={data.mode === 'keyword'}
							href={modeLink('keyword')}>キーワード</a
						>
						<a
							class="btn btn-xs join-item"
							class:btn-active={data.mode === 'hybrid'}
							href={modeLink('hybrid')}>ハイブリッド</a
						>
						<a
							class="btn btn-xs join-item"
							class:btn-active={data.mode === 'semantic'}
							href={modeLink('semantic')}>ベクトル</a
						>
					</div>
				{/if}
				{#if !isRanked}
					<SortSelector bind:value={sortKey} on:sort={handleSort} />
				{/if}
			</div>
		</div>

		{#if hasQuery && loadingRanked}
			<div
				class="text-base-content/70 mb-3 flex items-center justify-center gap-2 text-sm"
				role="status"
				aria-live="polite"
			>
				<span class="loading loading-spinner loading-sm"></span>
				<span>{currentMode === 'semantic' ? 'ベクトル検索中…' : 'ハイブリッド検索中…'}</span>
			</div>
		{/if}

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

		{#if hasQuery && !isRanked && pagination.totalPages > 1}
			<div class="mt-6 flex items-center justify-center gap-2">
				{#if hasPrev}
					<a class="btn btn-sm" href={buildPageLink(pagination.page - 1)}>前へ</a>
				{/if}
				<span class="text-base-content/70 text-sm">
					{pagination.page} / {pagination.totalPages}
				</span>
				{#if hasNext}
					<a class="btn btn-sm" href={buildPageLink(pagination.page + 1)}>次へ</a>
				{/if}
			</div>
		{/if}
	</div>
</div>

{#if NoteModalComponent}
	<NoteModalComponent noteId={editingNoteId} onclose={handleCloseEdit} />
{/if}
