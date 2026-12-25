<script lang="ts">
	import type { PageData } from './$types';
	import { t } from '$lib/i18n/t.svelte';

	let { data }: { data: PageData } = $props();

	/** プロフィールURL（/[username]）に使うハンドル。username が無ければ id。 */
	function handleOf(entry: { id: string; username: string | null }): string {
		return entry.username || entry.id;
	}

	/** 検索語を保ったままページ送りのリンクを作る。 */
	function pageHref(targetPage: number): string {
		const parts: string[] = [];
		if (data.q) parts.push(`q=${encodeURIComponent(data.q)}`);
		if (targetPage > 1) parts.push(`page=${targetPage}`);
		return parts.length ? `/explore?${parts.join('&')}` : '/explore';
	}
</script>

<svelte:head>
	<title>{t('browse.explore.pageTitle')}</title>
	<meta name="description" content={t('browse.explore.description')} />
</svelte:head>

<div>
	<header class="mb-6">
		<h1 class="text-2xl font-bold">{t('browse.explore.title')}</h1>
		<p class="text-base-content/60 mt-1 text-sm">{t('browse.explore.description')}</p>
	</header>

	<form method="GET" action="/explore" class="mb-4 flex flex-wrap items-center gap-2" role="search">
		<label for="explore-search" class="sr-only">{t('browse.explore.searchLabel')}</label>
		<input
			id="explore-search"
			type="search"
			name="q"
			value={data.q}
			placeholder={t('browse.explore.searchPlaceholder')}
			class="input input-bordered input-sm w-full max-w-md flex-1"
		/>
		<button type="submit" class="btn btn-primary btn-sm">
			{t('browse.explore.searchButton')}
		</button>
		{#if data.q}
			<a href="/explore" class="btn btn-ghost btn-sm">{t('browse.explore.clearSearch')}</a>
		{/if}
	</form>

	<p class="text-base-content/60 mb-4 text-xs">
		{#if data.q}
			{t('browse.explore.summaryQuery', { q: data.q, count: data.total })}
		{:else}
			{t('browse.explore.summary', { count: data.total })}
		{/if}
	</p>

	{#if data.users.length === 0}
		<div class="card bg-base-100 border-base-200/70 rounded-box border shadow">
			<div class="card-body items-center gap-2 py-12 text-center">
				<p class="font-bold">
					{data.q ? t('browse.explore.noMatch') : t('browse.explore.empty')}
				</p>
			</div>
		</div>
	{:else}
		<ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
			{#each data.users as entry (entry.id)}
				<li class="min-w-0">
					<a
						href={`/${handleOf(entry)}`}
						class="card bg-base-100 border-base-200/70 rounded-box focus-visible:ring-primary flex h-full flex-row items-start gap-3 border p-3 shadow transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:outline-none md:p-4"
						aria-label={t('browse.explore.viewProfile', {
							name: entry.name || handleOf(entry)
						})}
					>
						{#if entry.image}
							<img
								src={entry.image}
								alt=""
								class="bg-base-300 h-12 w-12 shrink-0 rounded-full object-cover"
								loading="lazy"
							/>
						{:else}
							<span
								class="bg-primary/15 text-primary flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-lg font-bold"
								aria-hidden="true"
							>
								{entry.name?.charAt(0) || '?'}
							</span>
						{/if}
						<div class="min-w-0 flex-1">
							<p class="truncate font-bold">{entry.name || handleOf(entry)}</p>
							<p class="text-primary truncate font-mono text-xs">@{handleOf(entry)}</p>
							{#if entry.bio}
								<p class="text-base-content/70 mt-1 line-clamp-2 text-xs leading-relaxed">
									{entry.bio}
								</p>
							{/if}
							<p class="text-base-content/60 mt-2 text-xs">
								{t('browse.explore.publicNoteCount', { count: entry.publicNoteCount })}
							</p>
						</div>
					</a>
				</li>
			{/each}
		</ul>

		{#if data.totalPages > 1}
			<nav
				class="mt-6 flex items-center justify-center gap-2"
				aria-label={t('browse.explore.paginationLabel')}
			>
				{#if data.hasPrev}
					<a href={pageHref(data.page - 1)} class="btn btn-outline btn-sm">
						{t('browse.explore.prev')}
					</a>
				{/if}
				<span class="text-base-content/60 text-xs">
					{t('browse.explore.pageOf', { page: data.page, total: data.totalPages })}
				</span>
				{#if data.hasNext}
					<a href={pageHref(data.page + 1)} class="btn btn-outline btn-sm">
						{t('browse.explore.next')}
					</a>
				{/if}
			</nav>
		{/if}
	{/if}
</div>
