<script lang="ts">
	import { t } from '$lib/i18n/t.svelte';
	import type { LayoutData } from './$types';

	// 公開ドキュメント（/docs）の枠。
	// アプリ共通シェル（サイドバー・検索・FAB）は出さず、幅広の読み物レイアウトにする。
	// 未ログインでも閲覧できる（root の load は /docs を許可している）。
	let { data, children }: { data: LayoutData; children: import('svelte').Snippet } = $props();

	const hasSession = $derived(Boolean(data.session));
</script>

<div class="bg-base-200 flex min-h-[100dvh] flex-col">
	<header class="border-base-200 bg-base-100/95 sticky top-0 z-20 border-b backdrop-blur">
		<div class="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-2.5">
			<a
				href="/"
				class="flex shrink-0 items-center gap-2 font-bold tracking-tight"
				aria-label={t('auth.common.homeAria')}
			>
				<img
					src="/sazanami-icon-H185-dark-192x192.png"
					alt=""
					width="56"
					height="56"
					class="h-7 w-7 shrink-0"
				/>
				<span>Sazanami</span>
				<span class="text-base-content/50 hidden text-sm font-normal sm:inline">/ Docs</span>
			</a>

			{#if hasSession}
				<a href="/home" class="btn btn-ghost btn-sm shrink-0">
					{t('core.docs.backToApp')}
				</a>
			{:else}
				<a href="/" class="btn btn-ghost btn-sm shrink-0">
					{t('core.docs.backToTop')}
				</a>
			{/if}
		</div>
	</header>

	<main class="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:py-10">
		{@render children()}
	</main>
</div>
