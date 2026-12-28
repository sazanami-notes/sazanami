<script lang="ts">
	import MemoCard from '$lib/components/MemoCard.svelte';
	import type { Note } from '$lib/types';
	import SortSelector from '$lib/components/SortSelector.svelte';
	import { sortNotes, type SortKey } from '$lib/utils/note-utils';
	import { afterNavigate, beforeNavigate } from '$app/navigation';
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import { t } from '$lib/i18n/t.svelte';
	import { getRememberedScrollPosition, rememberScrollPosition } from '$lib/utils/scroll-memory';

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

	let sortKey: SortKey = $state('updatedAt_desc');

	// 現在のクエリ・モード。データが差し替わったら非同期取得の結果を捨てる
	const currentMode = $derived<SearchMode>(data.mode ?? 'keyword');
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

	function handleSort(event: CustomEvent<SortKey>) {
		sortKey = event.detail;
	}

	// --- 戻ってきた時のスクロール位置の復元 ---
	// SvelteKit が「戻る／進む」で復元するのは window のスクロールだけ。アプリの主スクロールは
	// レイアウトの <main>（overflow-y-auto）なので、検索結果からノートを開いて戻ると先頭に戻る。
	// URL ごとに位置を覚えておき、結果が描画された後に戻す。
	let scrollRestoreTarget = $state(0);
	let scrollRestoreApplied = $state(-1);

	function scrollKey(): string {
		return `${window.location.pathname}${window.location.search}`;
	}

	function mainScroller(): HTMLElement | null {
		return typeof document === 'undefined' ? null : document.querySelector('main');
	}

	beforeNavigate(() => {
		if (typeof window === 'undefined') return;
		rememberScrollPosition(scrollKey(), mainScroller()?.scrollTop ?? 0);
	});

	afterNavigate((navigation) => {
		if (typeof window === 'undefined') return;
		// 別ページへ遷移する時にも呼ばれるので、検索ページにいるときだけ
		if (navigation.to?.url.pathname !== '/home/search') return;
		scrollRestoreTarget = getRememberedScrollPosition(scrollKey()) ?? 0;
		scrollRestoreApplied = -1;
	});

	// 結果（notes）が描画されたタイミングで位置を戻す。ハイブリッド／ベクトル検索は
	// キーワード検索の結果（SSR）から非同期結果へ差し替わるので、差し替わった後にもう一度戻す。
	// 高さが足りない時はブラウザが末尾に丸めてくれる。
	$effect(() => {
		const count = notes.length;
		if (scrollRestoreTarget <= 0 || count === 0 || scrollRestoreApplied === count) return;
		const scroller = mainScroller();
		if (!scroller) return;
		scrollRestoreApplied = count;
		scroller.scrollTo({ top: scrollRestoreTarget });
	});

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
</script>

<div class="container mx-auto px-4 pt-8 pb-24 lg:pb-8">
	<div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
		<div>
			<h1 class="text-2xl font-bold">{t('browse.search.title')}</h1>
			{#if hasQuery}
				<p class="text-base-content/70 mt-1 text-sm">
					{t('browse.search.summary', { q: data.q, count: pagination.total })}
				</p>
			{:else}
				<p class="text-base-content/70 mt-1 text-sm">{t('browse.search.prompt')}</p>
			{/if}
		</div>
		<div class="flex flex-wrap items-center gap-2">
			{#if data.semanticAvailable}
				<div class="join">
					<a
						class="btn btn-xs join-item"
						class:btn-active={data.mode === 'keyword'}
						href={modeLink('keyword')}>{t('browse.search.modeKeyword')}</a
					>
					<a
						class="btn btn-xs join-item"
						class:btn-active={data.mode === 'hybrid'}
						href={modeLink('hybrid')}>{t('browse.search.modeHybrid')}</a
					>
					<a
						class="btn btn-xs join-item"
						class:btn-active={data.mode === 'semantic'}
						href={modeLink('semantic')}>{t('browse.search.modeSemantic')}</a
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
			<span
				>{currentMode === 'semantic'
					? t('browse.search.searchingSemantic')
					: t('browse.search.searchingHybrid')}</span
			>
		</div>
	{/if}

	{#if !hasQuery}
		<p class="text-base-content text-opacity-60 text-center">
			{t('browse.search.hint')}
		</p>
	{:else if notes.length === 0}
		<p class="text-base-content text-opacity-60 text-center">
			{t('browse.search.empty')}
		</p>
	{:else}
		<div class="grid grid-cols-2 gap-3 md:grid-cols-3">
			{#each notes as note (note.id)}
				<MemoCard {note} linkToDetail={true} showPin />
			{/each}
		</div>
	{/if}

	{#if hasQuery && !isRanked && pagination.totalPages > 1}
		<div class="mt-6 flex items-center justify-center gap-2">
			{#if hasPrev}
				<a class="btn btn-sm" href={buildPageLink(pagination.page - 1)}>{t('browse.search.prev')}</a
				>
			{/if}
			<span class="text-base-content/70 text-sm">
				{pagination.page} / {pagination.totalPages}
			</span>
			{#if hasNext}
				<a class="btn btn-sm" href={buildPageLink(pagination.page + 1)}>{t('browse.search.next')}</a
				>
			{/if}
		</div>
	{/if}
</div>
