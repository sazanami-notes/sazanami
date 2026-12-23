<script lang="ts">
	import type { PageData } from './$types';
	import { format } from 'date-fns';
	import { ja } from 'date-fns/locale';

	let { data }: { data: PageData } = $props();

	const handle = $derived(data.profile.username || data.profile.id);
</script>

<svelte:head>
	<title>{data.profile.name} (@{handle}) - Sazanami</title>
	<meta name="description" content={data.ogp.description} />

	<!-- OGP: プロフィールをSNSでカード表示させる -->
	<meta property="og:type" content={data.ogp.type} />
	<meta property="og:site_name" content={data.ogp.siteName} />
	<meta property="og:locale" content="ja_JP" />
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
							プロフィールを編集
						</a>
					{/if}
				</div>

				<p class="text-base-content/70 text-sm whitespace-pre-wrap">
					{data.profile.bio || '自己紹介はまだありません。'}
				</p>
			</div>
		</div>
	</header>

	<!-- Notes Section -->
	<section class="mt-8">
		<div class="mb-4 flex items-end justify-between gap-3">
			<h2 class="text-xl font-bold">
				{data.isOwner ? 'あなたのノート' : '公開ノート'}
			</h2>
			<span class="text-base-content/50 text-xs">{data.notes.length}件</span>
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
							まだ公開しているノートがありません
						{:else}
							公開されているノートがありません
						{/if}
					</p>
					<p class="text-base-content/60 text-sm">
						{#if data.isOwner}
							ノートをBoxに移動して「公開」にすると、ここに並びます。
						{:else}
							このユーザーが公開したノートはまだありません。
						{/if}
					</p>
					{#if data.isOwner}
						<a href="/home/box" class="btn btn-primary btn-sm mt-2">Boxを開く</a>
					{/if}
				</div>
			</div>
		{:else}
			<ul class="grid grid-cols-2 gap-3 md:grid-cols-3">
				{#each data.notes as note (note.id)}
					{@const href = note.isPublic ? `/p/${note.id}` : `/home/note/${note.id}`}
					<li class="min-w-0">
						<a
							{href}
							class="card bg-base-100 border-base-200/70 rounded-box focus-visible:ring-primary h-full border p-3 shadow transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:outline-none md:p-4"
							aria-label={note.title || '無題のノート'}
						>
							<h3 class="line-clamp-2 text-sm leading-snug font-bold break-words">
								{note.title || '無題のノート'}
							</h3>
							<p class="text-base-content/70 mt-2 line-clamp-4 flex-1 text-xs leading-relaxed">
								{note.excerpt || '本文はありません。'}
							</p>
							<time
								class="text-base-content/60 mt-3 block text-xs"
								datetime={new Date(note.updatedAt).toISOString()}
							>
								{format(new Date(note.updatedAt), 'yyyy年M月d日', { locale: ja })}
							</time>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</div>
