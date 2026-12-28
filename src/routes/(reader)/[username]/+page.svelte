<script lang="ts">
	import type { PageData } from './$types';
	import { format } from 'date-fns';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import SortSelector from '$lib/components/SortSelector.svelte';
	import type { SortKey } from '$lib/utils/note-utils';
	import { dateFnsLocale, datePattern } from '$lib/i18n/date';
	import { ogLocale } from '$lib/i18n';
	import { currentLocale, t } from '$lib/i18n/t.svelte';
	import { buildProfilePageJsonLd, jsonLdScriptTag } from '$lib/utils/structured-data';

	let { data }: { data: PageData } = $props();

	const handle = $derived(data.profile.username || data.profile.id);
	const profileJsonLd = $derived(
		buildProfilePageJsonLd({
			name: data.profile.name,
			url: data.ogp.url,
			description: data.ogp.description
		})
	);
	const dateLocale = $derived(dateFnsLocale(currentLocale()));
	const sortKey = $derived<SortKey>(data.sort ?? 'updatedAt_desc');
	const PIN_ICON = 'M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z';

	// 公開ノート一覧の並び順はURLクエリ（?sort=）で保持する（一覧のSortSelectorと同じ値）。
	// 既定（更新日降順）の時はクエリを付けない。
	function handleSort(next: SortKey) {
		const target = new URL(page.url);
		if (next === 'updatedAt_desc') target.searchParams.delete('sort');
		else target.searchParams.set('sort', next);
		goto(target, { keepFocus: true, noScroll: true, replaceState: true });
	}
</script>

<svelte:head>
	<title>{data.profile.name} (@{handle}) - Sazanami</title>
	<meta name="description" content={data.ogp.description} />

	<!-- OGP: プロフィールをSNSでカード表示させる -->
	<meta property="og:type" content={data.ogp.type} />
	<meta property="og:site_name" content={data.ogp.siteName} />
	<meta property="og:locale" content={ogLocale(currentLocale())} />
	<meta property="og:title" content={data.ogp.title} />
	<meta property="og:description" content={data.ogp.description} />
	<meta property="og:url" content={data.ogp.url} />
	<meta property="og:image" content={data.ogp.image} />
	<meta property="og:image:alt" content={data.ogp.imageAlt} />
	<meta property="og:image:width" content={String(data.ogp.imageWidth)} />
	<meta property="og:image:height" content={String(data.ogp.imageHeight)} />

	<meta name="twitter:card" content={data.ogp.twitterCard} />
	<meta name="twitter:title" content={data.ogp.title} />
	<meta name="twitter:description" content={data.ogp.description} />
	<meta name="twitter:image" content={data.ogp.image} />

	<!-- 構造化データ: プロフィール（ProfilePage / mainEntity: Person） -->
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html jsonLdScriptTag(profileJsonLd)}
</svelte:head>

<div>
	<!-- Profile Header -->
	<header class="card bg-base-100 border-base-200/70 rounded-box border shadow">
		<div class="card-body flex-col items-start gap-5 sm:flex-row sm:items-center">
			<div class="avatar">
				<div class="ring-primary ring-offset-base-100 h-20 w-20 rounded-full ring ring-offset-2">
					{#if data.profile.image}
						<img src={data.profile.image} alt={data.profile.name} />
					{:else}
						<div
							class="bg-primary/15 text-primary flex h-full w-full items-center justify-center text-2xl font-bold"
						>
							{data.profile.name?.charAt(0) || '?'}
						</div>
					{/if}
				</div>
			</div>

			<div class="min-w-0 flex-1 space-y-2">
				<div class="flex flex-wrap items-start justify-between gap-3">
					<div class="min-w-0">
						<h1 class="truncate text-2xl font-bold">{data.profile.name}</h1>
						<p class="text-primary font-mono text-sm">@{handle}</p>
					</div>
					{#if data.isOwner}
						<a href="/{handle}/edit" class="btn btn-outline btn-sm gap-1">
							<svg
								xmlns="http://www.w3.org/2000/svg"
								width="16"
								height="16"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
								><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path
									d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"
								></path></svg
							>
							{t('auth.profile.editProfile')}
						</a>
					{/if}
				</div>

				<p class="text-base-content/70 text-sm whitespace-pre-wrap">
					{data.profile.bio || t('auth.profile.noBio')}
				</p>
			</div>
		</div>
	</header>

	<!-- Notes Section -->
	<section class="mt-8">
		<div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
			<div class="flex items-baseline gap-3">
				<h2 class="text-xl font-bold">
					{t('auth.profile.publicNotes')}
				</h2>
				<span class="text-base-content/50 text-xs"
					>{t('auth.profile.noteCount', { count: data.notes.length })}</span
				>
			</div>
			{#if data.notes.length > 0}
				<SortSelector value={sortKey} onsort={handleSort} />
			{/if}
		</div>

		{#if data.notes.length === 0}
			<div class="card bg-base-100 border-base-200/70 rounded-box border shadow">
				<div class="card-body items-center gap-2 py-12 text-center">
					<svg
						xmlns="http://www.w3.org/2000/svg"
						fill="none"
						viewBox="0 0 24 24"
						stroke-width="1.5"
						stroke="currentColor"
						class="text-base-content/30 h-10 w-10"
						aria-hidden="true"
					>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
						/>
					</svg>
					<p class="font-bold">
						{#if data.isOwner}
							{t('auth.profile.noPublicNotesOwner')}
						{:else}
							{t('auth.profile.noPublicNotesVisitor')}
						{/if}
					</p>
					<p class="text-base-content/60 text-sm">
						{#if data.isOwner}
							{t('auth.profile.noPublicNotesOwnerHint')}
						{:else}
							{t('auth.profile.noPublicNotesVisitorHint')}
						{/if}
					</p>
					{#if data.isOwner}
						<a href="/home/box" class="btn btn-primary btn-sm mt-2">{t('auth.profile.openBox')}</a>
					{/if}
				</div>
			</div>
		{:else}
			<ul class="grid grid-cols-2 gap-3 md:grid-cols-3">
				{#each data.notes as note (note.id)}
					<li class="min-w-0">
						<a
							href={`/p/${note.id}`}
							class="card bg-base-100 border-base-200/70 rounded-box focus-visible:ring-primary relative h-full border p-3 shadow transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:outline-none md:p-4"
							aria-label={note.title || t('auth.common.untitled')}
						>
							{#if note.isPinned}
								<span
									class="text-primary pointer-events-none absolute top-1.5 right-1.5 z-10"
									title={t('home.card.pinned')}
									aria-label={t('home.card.pinned')}
								>
									<svg
										xmlns="http://www.w3.org/2000/svg"
										viewBox="0 0 24 24"
										class="h-4 w-4"
										fill="currentColor"
									>
										<path d={PIN_ICON} />
									</svg>
								</span>
							{/if}
							<h3
								class="line-clamp-2 text-sm leading-snug font-bold break-words {note.isPinned
									? 'pr-6'
									: ''}"
							>
								{note.title || t('auth.common.untitled')}
							</h3>
							<p class="text-base-content/70 mt-2 line-clamp-4 flex-1 text-xs leading-relaxed">
								{note.excerpt || t('auth.common.emptyBody')}
							</p>
							<time
								class="text-base-content/60 mt-3 block text-xs"
								datetime={new Date(note.updatedAt).toISOString()}
							>
								{format(new Date(note.updatedAt), datePattern(currentLocale(), 'date'), {
									locale: dateLocale
								})}
							</time>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</div>
