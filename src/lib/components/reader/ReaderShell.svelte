<script lang="ts">
	import { t } from '$lib/i18n/t.svelte';
	import type { ReaderAuthor } from './types';

	// 公開ページ用の読者向けシェル。
	// アプリ共通シェル（サイドバー・検索・ボトムナビ・FAB）は出さず、
	// サイト名と著者だけの軽いヘッダーに留める。
	// 利用箇所: /p/[id]（公開ノート）と /[username]（プロフィール）。
	let {
		author = null,
		showAppLink = false,
		maxWidthClass = 'max-w-3xl',
		children
	}: {
		author?: ReaderAuthor | null;
		/** ログイン済みの時だけアプリへ戻る導線を出す */
		showAppLink?: boolean;
		/** ヘッダーと本文の最大幅（プロフィールはカードグリッドのため広め） */
		maxWidthClass?: string;
		children: import('svelte').Snippet;
	} = $props();

	const profileHref = $derived(author ? `/${author.username || author.id}` : '/');
</script>

<div class="bg-base-200 flex min-h-[100dvh] flex-col">
	<header class="border-base-200 bg-base-100/95 sticky top-0 z-20 border-b backdrop-blur">
		<div class="mx-auto flex w-full {maxWidthClass} items-center justify-between gap-3 px-4 py-2.5">
			<a
				href="/"
				class="flex shrink-0 items-center gap-2 font-bold tracking-tight"
				aria-label={t('auth.common.homeAria')}
			>
				<span
					class="bg-primary text-primary-content flex h-7 w-7 items-center justify-center rounded-lg text-sm font-extrabold"
					aria-hidden="true">S</span
				>
				<span>Sazanami</span>
			</a>

			<div class="flex min-w-0 items-center gap-1">
				<a
					href="/explore"
					class="btn btn-ghost btn-sm shrink-0 gap-1"
					aria-label={t('core.nav.explore')}
					title={t('core.nav.explore')}
				>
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
							d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z"
						/>
					</svg>
					<span class="hidden sm:inline">{t('core.nav.explore')}</span>
				</a>

				{#if showAppLink}
					<a
						href="/home"
						class="btn btn-ghost btn-sm shrink-0 gap-1"
						aria-label={t('auth.readerShell.appAria')}
						title={t('auth.readerShell.appLabel')}
					>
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
								d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25"
							/>
						</svg>
						<span class="hidden sm:inline">{t('auth.readerShell.appLabel')}</span>
					</a>
				{/if}

				{#if author}
					<a
						href={profileHref}
						class="hover:bg-base-200 flex min-w-0 items-center gap-2 rounded-full py-1 pr-2 pl-1 transition-colors"
						aria-label={t('auth.readerShell.authorProfileAria', {
							name: author.name || t('auth.readerShell.authorFallback')
						})}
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
		</div>
	</header>

	<main class="mx-auto w-full {maxWidthClass} flex-1 px-4 py-6 md:py-10">
		{@render children()}
	</main>

	<footer class="text-base-content/40 pb-8 text-center text-[11px]">
		{t('auth.readerShell.footer')}
	</footer>
</div>
