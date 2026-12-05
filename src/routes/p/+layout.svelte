<script lang="ts">
	import { page } from '$app/state';

	// 公開ノート（/p/*）の読者向けレイアウト。
	// アプリ共通シェル（サイドバー・検索・ボトムナビ・FAB）は出さず、
	// サイト名と著者だけの軽いヘッダーに留める。
	let { children }: { children: import('svelte').Snippet } = $props();

	type ReaderAuthor = {
		id: string;
		name: string | null;
		username: string | null;
		image: string | null;
	};

	// 著者情報はページの load が返す（このレイアウト配下は /p/[id] のみ）。
	const author = $derived((page.data as { author?: ReaderAuthor }).author);
	const profileHref = $derived(author ? `/${author.username || author.id}` : '/');
</script>

<div class="bg-base-200 flex min-h-[100dvh] flex-col">
	<header class="border-base-200 bg-base-100/95 sticky top-0 z-20 border-b backdrop-blur">
		<div class="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-4 py-2.5">
			<a
				href="/"
				class="flex shrink-0 items-center gap-2 font-bold tracking-tight"
				aria-label="Sazanami のトップへ"
			>
				<span
					class="bg-primary text-primary-content flex h-7 w-7 items-center justify-center rounded-lg text-sm font-black"
					aria-hidden="true">S</span
				>
				<span>Sazanami</span>
			</a>

			{#if author}
				<a
					href={profileHref}
					class="hover:bg-base-200 flex min-w-0 items-center gap-2 rounded-full py-1 pr-2 pl-1 transition-colors"
					aria-label="{author.name || '著者'} のプロフィールへ"
				>
					{#if author.image}
						<img
							src={author.image}
							alt=""
							class="bg-base-300 h-7 w-7 shrink-0 rounded-full object-cover"
						/>
					{:else}
						<span
							class="bg-primary/15 text-primary flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold"
						>
							{author.name?.charAt(0) || '?'}
						</span>
					{/if}
					<span class="text-base-content/70 truncate text-sm">{author.name || '?'}</span>
				</a>
			{/if}
		</div>
	</header>

	<main class="mx-auto w-full max-w-3xl flex-1 px-4 py-6 md:py-10">
		{@render children()}
	</main>

	<footer class="text-base-content/40 pb-8 text-center text-[11px]">
		Sazanami — 思考のさざなみを書き留める
	</footer>
</div>
