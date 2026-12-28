<script lang="ts">
	import type { PageData } from './$types';
	import { format } from 'date-fns';
	import { dateFnsLocale, datePattern } from '$lib/i18n/date';
	import { ogLocale } from '$lib/i18n';
	import { currentLocale, t } from '$lib/i18n/t.svelte';
	import { renderNoteHtml } from '$lib/utils/markdown-renderer';
	import {
		buildBlogPostingJsonLd,
		buildBreadcrumbListJsonLd,
		jsonLdScriptTag
	} from '$lib/utils/structured-data';

	let { data }: { data: PageData } = $props();

	const profileHref = $derived(`/${data.author.username || data.author.id}`);
	const handle = $derived(data.author.username || data.author.id);
	const dateLocale = $derived(dateFnsLocale(currentLocale()));
	// og:url はリクエストの origin から作られているので、構造化データの URL もそこから揃える。
	const origin = $derived.by(() => {
		try {
			return new URL(data.ogp.url).origin;
		} catch {
			return '';
		}
	});
	const profileUrl = $derived(origin ? `${origin}${profileHref}` : profileHref);
	const blogPostingJsonLd = $derived(
		buildBlogPostingJsonLd({
			title: data.ogp.title,
			description: data.ogp.description,
			datePublished: data.note.createdAt,
			dateModified: data.note.updatedAt,
			authorName: data.author.name,
			authorUrl: profileUrl,
			image: data.ogp.image,
			url: data.ogp.url
		})
	);
	// パンくず: Home → 著者プロフィール → このノート
	const breadcrumbJsonLd = $derived(
		buildBreadcrumbListJsonLd([
			{ name: 'Home', url: `${origin}/` },
			{ name: data.author.name, url: profileUrl },
			{ name: data.ogp.title, url: data.ogp.url }
		])
	);
	const updatedAt = $derived(
		format(new Date(data.note.updatedAt), datePattern(currentLocale(), 'dateTime'), {
			locale: dateLocale
		})
	);
	const renderedContent = $derived(
		renderNoteHtml(data.note.content || '', data.wikiLinks, {
			// 公開ページのWikiLinkは公開ノートの /p/<id> へ。未解決・非公開はカッコを外した素のテキスト。
			resolveHref: (id) => `/p/${id}`,
			unresolved: 'plain',
			alias: true
		}).html
	);
</script>

<svelte:head>
	<title>{data.ogp.title} - {data.author.name} - Sazanami</title>
	<meta name="description" content={data.ogp.description} />

	<!-- OGP: SNSでカード表示させるためのメタ情報（公開ノートのみ到達できる） -->
	<meta property="og:type" content={data.ogp.type} />
	<meta property="og:site_name" content={data.ogp.siteName} />
	<meta property="og:locale" content={ogLocale(currentLocale())} />
	<meta property="og:title" content={data.ogp.title} />
	<meta property="og:description" content={data.ogp.description} />
	<meta property="og:url" content={data.ogp.url} />
	<meta property="og:image" content={data.ogp.image} />
	<meta property="og:image:alt" content={data.ogp.imageAlt} />
	{#if !data.ogp.hasImage}
		<meta property="og:image:type" content="image/png" />
	{/if}
	{#if data.ogp.imageWidth && data.ogp.imageHeight}
		<meta property="og:image:width" content={String(data.ogp.imageWidth)} />
		<meta property="og:image:height" content={String(data.ogp.imageHeight)} />
	{/if}

	<meta name="twitter:card" content={data.ogp.twitterCard} />
	<meta name="twitter:title" content={data.ogp.title} />
	<meta name="twitter:description" content={data.ogp.description} />
	<meta name="twitter:image" content={data.ogp.image} />

	<!-- 構造化データ: 公開ノート（BlogPosting）とパンくず（Home → 著者 → ノート） -->
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html jsonLdScriptTag(blogPostingJsonLd)}
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html jsonLdScriptTag(breadcrumbJsonLd)}
</svelte:head>

<article>
	<header class="mb-5">
		<h1 class="text-2xl leading-tight font-bold break-words md:text-3xl">
			{data.note.title || t('auth.common.untitled')}
		</h1>
		<p class="text-base-content/50 mt-2 text-xs">
			{t('auth.publicNote.updated')}
			<time datetime={new Date(data.note.updatedAt).toISOString()}>{updatedAt}</time>
		</p>
	</header>

	<div class="card bg-base-100 border-base-200/70 rounded-box border shadow">
		<div class="prose max-w-none overflow-x-auto p-4 break-words md:p-8">
			{#if data.note.content}
				<!-- eslint-disable-next-line svelte/no-at-html-tags -->
				{@html renderedContent}
			{:else}
				<p class="text-base-content/50">{t('auth.common.emptyBody')}</p>
			{/if}
		</div>
	</div>

	{#snippet relatedCard(item: (typeof data.related.linked)[number], showAuthor: boolean)}
		<a
			href={`/p/${item.id}`}
			class="card bg-base-100 border-base-200/70 rounded-box block border p-3 shadow transition-shadow hover:shadow-md"
		>
			<h3 class="line-clamp-2 text-sm font-bold">
				{item.title || t('auth.common.untitled')}
			</h3>
			{#if item.excerpt}
				<p class="text-base-content/60 mt-1 line-clamp-2 text-xs">{item.excerpt}</p>
			{/if}
			<div class="text-base-content/40 mt-2 flex items-center gap-2 text-[11px]">
				{#if showAuthor}
					<span class="truncate">@{item.authorUsername || item.authorName}</span>
				{/if}
				<span class="ml-auto shrink-0">
					{format(new Date(item.updatedAt), datePattern(currentLocale(), 'short'), {
						locale: dateLocale
					})}
				</span>
			</div>
		</a>
	{/snippet}

	{#if data.related.linked.length > 0}
		<section class="mt-8">
			<h2 class="text-base-content/60 mb-3 text-sm font-bold">
				🔗 {t('auth.publicNote.linkedNotes')}
				<span class="text-base-content/40 font-normal">{data.related.linked.length}</span>
			</h2>
			<div class="grid grid-cols-2 gap-3 md:grid-cols-3">
				{#each data.related.linked as item (item.id)}
					{@render relatedCard(item, false)}
				{/each}
			</div>
		</section>
	{/if}

	{#if data.related.backlinks.length > 0}
		<section class="mt-8">
			<h2 class="text-base-content/60 mb-3 text-sm font-bold">
				↩️ {t('auth.publicNote.backlinks')}
				<span class="text-base-content/40 font-normal">{data.related.backlinks.length}</span>
			</h2>
			<div class="grid grid-cols-2 gap-3 md:grid-cols-3">
				{#each data.related.backlinks as item (item.id)}
					{@render relatedCard(item, true)}
				{/each}
			</div>
		</section>
	{/if}

	{#if data.related.twoHop.length > 0}
		<section class="mt-8">
			<h2 class="text-base-content/60 mb-3 text-sm font-bold">
				🔁 {t('auth.publicNote.twoHop')}
				<span class="text-base-content/40 font-normal">{data.related.twoHop.length}</span>
			</h2>
			<div class="grid grid-cols-2 gap-3 md:grid-cols-3">
				{#each data.related.twoHop as item (item.id)}
					{@render relatedCard(item, true)}
				{/each}
			</div>
		</section>
	{/if}

	{#if data.related.sameAuthor.length > 0}
		<section class="mt-8">
			<h2 class="text-base-content/60 mb-3 text-sm font-bold">
				🧭 {t('auth.publicNote.sameAuthor')}
				<span class="text-base-content/40 font-normal">{data.related.sameAuthor.length}</span>
			</h2>
			<div class="grid grid-cols-2 gap-3 md:grid-cols-3">
				{#each data.related.sameAuthor as item (item.id)}
					{@render relatedCard(item, false)}
				{/each}
			</div>
		</section>
	{/if}

	{#if data.related.otherAuthors.length > 0}
		<section class="mt-8">
			<h2 class="text-base-content/60 mb-3 text-sm font-bold">
				🌐 {t('auth.publicNote.otherAuthors')}
				<span class="text-base-content/40 font-normal">{data.related.otherAuthors.length}</span>
			</h2>
			<div class="grid grid-cols-2 gap-3 md:grid-cols-3">
				{#each data.related.otherAuthors as item (item.id)}
					{@render relatedCard(item, true)}
				{/each}
			</div>
		</section>
	{/if}

	<footer class="mt-8">
		<a
			href={profileHref}
			class="card bg-base-100 border-base-200/70 rounded-box flex-row items-center gap-3 border p-3 shadow transition-shadow hover:shadow-md"
		>
			{#if data.author.image}
				<img
					src={data.author.image}
					alt=""
					class="bg-base-200 h-10 w-10 rounded-full object-cover"
				/>
			{:else}
				<span
					class="bg-primary/15 text-primary flex h-10 w-10 items-center justify-center rounded-full text-base font-bold"
				>
					{data.author.name?.charAt(0) || '?'}
				</span>
			{/if}
			<span class="min-w-0 flex-1">
				<span class="text-base-content/50 block text-[11px]"
					>{t('auth.publicNote.authorHeading')}</span
				>
				<span class="block truncate text-sm font-bold">
					{data.author.name}
					<span class="text-base-content/50 font-mono font-normal">@{handle}</span>
				</span>
			</span>
			<svg
				xmlns="http://www.w3.org/2000/svg"
				fill="none"
				viewBox="0 0 24 24"
				stroke-width="1.5"
				stroke="currentColor"
				class="text-base-content/40 h-4 w-4 shrink-0"
				aria-hidden="true"
			>
				<path stroke-linecap="round" stroke-linejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
			</svg>
		</a>
	</footer>
</article>
