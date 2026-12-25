<script lang="ts">
	import { afterNavigate, beforeNavigate, replaceState } from '$app/navigation';
	import MemoCard from '$lib/components/MemoCard.svelte';
	import type { Note } from '$lib/types';
	import { t } from '$lib/i18n/t.svelte';
	import { getRememberedScrollPosition, rememberScrollPosition } from '$lib/utils/scroll-memory';
	import {
		buildEncounterUrl,
		ENCOUNTER_PAGE_PATH,
		ENCOUNTER_SET_SIZE,
		parseEncounterIds
	} from '$lib/utils/encounter-set';
	import { untrack } from 'svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	// シャッフル・フィードバックで差し替えたセット。null の間は load の結果を出す。
	let shuffled = $state<Note[] | null>(null);
	let encounters = $derived(shuffled ?? data.encounters);
	let busy = $state(false);
	let errorMessage = $state('');

	// 同一ルートへの遷移（load の再実行）で data が差し替わったら load の結果に戻す
	let lastDataRef = untrack(() => data.encounters);
	$effect(() => {
		const next = data.encounters;
		if (next !== lastDataRef) {
			lastDataRef = next;
			shuffled = null;
		}
	});

	// 表示中のセットを URL クエリ（?ids=...）に反映する。
	// ノート詳細から「戻る」で同じカード集合を再現するため。
	$effect(() => {
		if (typeof window === 'undefined') return;
		const ids = encounters.map((note) => note.id);
		const currentIds = parseEncounterIds(new URL(window.location.href).searchParams.get('ids'));
		if (ids.length === currentIds.length && ids.every((id, index) => id === currentIds[index])) {
			return;
		}
		replaceState(buildEncounterUrl(ids), {});
	});

	// 検索画面と同じく、<main> のスクロール位置を URL ごとに覚えて戻す。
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
		if (navigation.to?.url.pathname !== ENCOUNTER_PAGE_PATH) return;
		scrollRestoreTarget = getRememberedScrollPosition(scrollKey()) ?? 0;
		scrollRestoreApplied = -1;
	});

	$effect(() => {
		const count = encounters.length;
		if (scrollRestoreTarget <= 0 || count === 0 || scrollRestoreApplied === count) return;
		const scroller = mainScroller();
		if (!scroller) return;
		scrollRestoreApplied = count;
		scroller.scrollTo({ top: scrollRestoreTarget });
	});

	async function shuffle() {
		if (busy) return;
		busy = true;
		errorMessage = '';
		try {
			const params = new URLSearchParams({
				count: String(ENCOUNTER_SET_SIZE),
				exclude: encounters.map((note) => note.id).join(',')
			});
			const res = await fetch(`/api/notes/encounter?${params.toString()}`);
			if (!res.ok) throw new Error(`Failed to fetch encounters: ${res.status}`);
			const payload = (await res.json()) as { notes?: Note[] };
			shuffled = payload.notes ?? [];
			// 新しいセットは先頭から読んでもらう
			scrollRestoreTarget = 0;
			scrollRestoreApplied = -1;
			mainScroller()?.scrollTo({ top: 0 });
		} catch (e) {
			console.error('Encounter shuffle error:', e);
			errorMessage = t('browse.encounters.shuffleFailed');
		} finally {
			busy = false;
		}
	}
</script>

<div class="container mx-auto px-4 pt-8 pb-24 lg:pb-8">
	<div class="mx-auto max-w-6xl">
		<div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
			<div>
				<h1 class="text-2xl font-bold">🔮 {t('browse.encounters.title')}</h1>
				<p class="mt-1 text-sm opacity-60">{t('browse.encounters.description')}</p>
			</div>
			<button
				type="button"
				class="btn btn-primary btn-sm gap-2 self-start sm:self-auto"
				onclick={shuffle}
				disabled={busy}
			>
				{#if busy}
					<span class="loading loading-spinner loading-xs"></span>
				{:else}
					<svg
						xmlns="http://www.w3.org/2000/svg"
						fill="none"
						viewBox="0 0 24 24"
						stroke-width="1.5"
						stroke="currentColor"
						class="h-4 w-4"
						aria-hidden="true"
					>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99"
						/>
					</svg>
				{/if}
				{t('browse.encounters.shuffle')}
			</button>
		</div>

		{#if errorMessage}
			<div class="alert alert-error mb-3 text-sm" role="alert">{errorMessage}</div>
		{/if}

		{#if encounters.length > 0}
			<div class="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
				{#each encounters as note (note.id)}
					<MemoCard {note} linkToDetail={true} />
				{/each}
			</div>
		{:else}
			<div class="py-12 text-center">
				<p class="opacity-60">{t('browse.encounter.done')}</p>
			</div>
		{/if}
	</div>
</div>
