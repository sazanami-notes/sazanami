<script lang="ts">
	import type { PageData } from './$types';
	import { format } from 'date-fns';
	import { ja } from 'date-fns/locale';
	import { customMarked } from '$lib/utils/markdown-renderer';
	import { sanitizeHtml } from '$lib/utils/sanitize';

	let { data }: { data: PageData } = $props();

	const profileHref = $derived(`/${data.author.username || data.author.id}`);
	const handle = $derived(data.author.username || data.author.id);
	const updatedAt = $derived(
		format(new Date(data.note.updatedAt), 'yyyy年M月d日 HH:mm', { locale: ja })
	);
	const renderedContent = $derived(
		sanitizeHtml(customMarked.parse(data.note.content || '', { breaks: true }) as string)
	);
</script>

<svelte:head>
	<title>{data.note.title || '無題のノート'} - {data.author.name} - Sazanami</title>
	{#if data.excerpt}
		<meta name="description" content={data.excerpt} />
	{/if}
	<meta property="og:title" content={data.note.title || '無題のノート'} />
	{#if data.excerpt}
		<meta property="og:description" content={data.excerpt} />
	{/if}
</svelte:head>

<article class="mx-auto max-w-3xl p-4 pb-24 md:p-8">
	<nav class="mb-4">
		<a
			href={profileHref}
			class="btn btn-ghost btn-sm -ml-2 gap-2 font-normal"
			aria-label="{data.author.name} のプロフィールへ"
		>
			{#if data.author.image}
				<img src={data.author.image} alt="" class="bg-base-200 h-6 w-6 rounded-full object-cover" />
			{:else}
				<span
					class="bg-primary/15 text-primary flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold"
				>
					{data.author.name?.charAt(0) || '?'}
				</span>
			{/if}
			<span class="truncate text-sm">{data.author.name}</span>
		</a>
	</nav>

	<header class="mb-5">
		<h1 class="text-2xl leading-tight font-bold break-words md:text-3xl">
			{data.note.title || '無題のノート'}
		</h1>
		<p class="text-base-content/50 mt-2 text-xs">
			更新: <time datetime={new Date(data.note.updatedAt).toISOString()}>{updatedAt}</time>
		</p>
	</header>

	<div class="card bg-base-100 border-base-200/70 rounded-box border shadow">
		<div class="prose max-w-none overflow-x-auto p-4 break-words md:p-8">
			{#if data.note.content}
				<!-- eslint-disable-next-line svelte/no-at-html-tags -->
				{@html renderedContent}
			{:else}
				<p class="text-base-content/50">本文はありません。</p>
			{/if}
		</div>
	</div>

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
				<span class="text-base-content/50 block text-[11px]">このノートを書いた人</span>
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
