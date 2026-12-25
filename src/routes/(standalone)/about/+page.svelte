<script lang="ts">
	import { ogLocale } from '$lib/i18n';
	import { currentLocale, t } from '$lib/i18n/t.svelte';

	// Sazanami について（/about）。未ログインでも見える単独ページ。
	// 置き場はランディングページ（/）と同じ (standalone) レイアウトグループ。
	const description = $derived(t('auth.about.description'));

	const gitlabProject = 'https://gitlab.com/sazanami-notes/sazanami';
	const gitlabLinks = $derived([
		{
			label: t('auth.about.gitlabProjectLabel'),
			note: t('auth.about.gitlabProjectNote'),
			href: gitlabProject
		},
		{
			label: t('auth.about.gitlabIssuesLabel'),
			note: t('auth.about.gitlabIssuesNote'),
			href: `${gitlabProject}/-/issues`
		},
		{
			label: t('auth.about.gitlabNewIssueLabel'),
			note: t('auth.about.gitlabNewIssueNote'),
			href: `${gitlabProject}/-/issues/new`
		}
	]);
</script>

<svelte:head>
	<title>{t('auth.about.title')}</title>
	<meta name="description" content={description} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Sazanami" />
	<meta property="og:locale" content={ogLocale(currentLocale())} />
	<meta property="og:title" content={t('auth.about.heading')} />
	<meta property="og:description" content={description} />
	<meta name="twitter:card" content="summary" />
	<meta name="twitter:title" content={t('auth.about.heading')} />
	<meta name="twitter:description" content={description} />
</svelte:head>

<div class="bg-base-100 flex min-h-[100dvh] w-full flex-col">
	<header class="border-base-200 bg-base-100/95 sticky top-0 z-20 border-b backdrop-blur">
		<div class="flex w-full items-center justify-between gap-3 px-4 py-2.5">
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
			<a href="/login" class="btn btn-ghost btn-sm shrink-0">{t('auth.common.login')}</a>
		</div>
	</header>

	<main class="flex-1">
		<!-- Hero -->
		<section
			class="from-primary/10 to-base-100 relative flex flex-col items-center overflow-hidden bg-gradient-to-b px-4 pt-10 pb-12 text-center"
		>
			<div class="pointer-events-none absolute inset-0 z-0 opacity-20">
				<div
					class="border-primary animate-ripple absolute top-1/2 left-1/2 h-[600px] w-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full border"
				></div>
				<div
					class="border-primary animate-ripple absolute top-1/2 left-1/2 h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-full border [animation-delay:1s]"
				></div>
			</div>

			<div class="relative z-10">
				<div class="mb-5 flex justify-center">
					<div
						class="bg-primary flex h-16 w-16 rotate-12 transform items-center justify-center rounded-2xl shadow-lg"
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							height="36"
							viewBox="0 0 24 24"
							width="36"
							fill="white"
							aria-hidden="true"
						>
							<path d="M0 0h24v24H0V0z" fill="none" />
							<path
								d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15.5L6.5 13l1.41-1.41L11 14.67l6.09-6.09L18.5 10 11 17.5z"
							/>
						</svg>
					</div>
				</div>
				<h1 class="mb-3 text-4xl font-extrabold tracking-tight">{t('auth.about.heading')}</h1>
				<p class="text-base-content/70 text-lg">{t('auth.about.tagline')}</p>
			</div>
		</section>

		<!-- Sazanamiとは -->
		<section class="bg-base-100 w-full px-4 py-10">
			<div class="mx-auto max-w-xl">
				<h2 class="mb-4 text-2xl font-bold">{t('auth.about.whatIsHeading')}</h2>
				<p class="text-base-content/70 text-sm leading-relaxed">
					{t('auth.about.whatIsBefore')}
					<span class="font-mono">{t('auth.about.whatIsLink')}</span>
					{t('auth.about.whatIsAfter')}
				</p>
				<p class="text-base-content/70 mt-3 text-sm leading-relaxed">
					{t('auth.about.markdownNote')}
				</p>
			</div>
		</section>

		<!-- GitLab -->
		<section class="bg-base-200 w-full px-4 py-10">
			<div class="mx-auto max-w-xl">
				<h2 class="mb-2 text-2xl font-bold">GitLab</h2>
				<p class="text-base-content/60 mb-5 text-sm leading-relaxed">
					{t('auth.about.gitlabDescription')}
				</p>
				<ul class="space-y-3">
					{#each gitlabLinks as link (link.href)}
						<li>
							<a
								href={link.href}
								target="_blank"
								rel="noopener noreferrer"
								class="card bg-base-100 border-base-300 hover:border-primary rounded-box border shadow-sm transition-colors"
							>
								<div class="card-body flex-row items-center gap-3 p-4">
									<span
										class="bg-primary/20 text-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
										aria-hidden="true"
									>
										<svg
											xmlns="http://www.w3.org/2000/svg"
											fill="none"
											viewBox="0 0 24 24"
											stroke-width="1.5"
											stroke="currentColor"
											class="h-5 w-5"
										>
											<path
												stroke-linecap="round"
												stroke-linejoin="round"
												d="M17.25 6.75L22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3l-4.5 16.5"
											/>
										</svg>
									</span>
									<span class="min-w-0 flex-1">
										<span class="block text-sm font-bold break-words">{link.label}</span>
										<span class="text-base-content/60 block text-xs">{link.note}</span>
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
										<path
											stroke-linecap="round"
											stroke-linejoin="round"
											d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
										/>
									</svg>
								</div>
							</a>
						</li>
					{/each}
				</ul>
			</div>
		</section>

		<!-- 利用規約・プライバシー -->
		<section class="bg-base-100 w-full px-4 py-10">
			<div class="mx-auto max-w-xl">
				<h2 class="mb-2 text-2xl font-bold">{t('auth.about.termsHeading')}</h2>
				<p class="text-base-content/60 mb-5 text-sm leading-relaxed">
					{t('auth.about.termsBody')}
				</p>
				<ul class="space-y-3">
					<li>
						<a
							href="/terms"
							class="card bg-base-200 border-base-300 hover:border-primary rounded-box border shadow-sm transition-colors"
						>
							<div class="card-body flex-row items-center gap-3 p-4">
								<span class="min-w-0 flex-1">
									<span class="block text-sm font-bold">{t('auth.terms.heading')}</span>
									<span class="text-base-content/60 block text-xs"
										>{t('auth.about.termsLinkNote')}</span
									>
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
									<path
										stroke-linecap="round"
										stroke-linejoin="round"
										d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
									/>
								</svg>
							</div>
						</a>
					</li>
					<li>
						<a
							href="/privacy"
							class="card bg-base-200 border-base-300 hover:border-primary rounded-box border shadow-sm transition-colors"
						>
							<div class="card-body flex-row items-center gap-3 p-4">
								<span class="min-w-0 flex-1">
									<span class="block text-sm font-bold">{t('auth.privacy.heading')}</span>
									<span class="text-base-content/60 block text-xs"
										>{t('auth.about.privacyLinkNote')}</span
									>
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
									<path
										stroke-linecap="round"
										stroke-linejoin="round"
										d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
									/>
								</svg>
							</div>
						</a>
					</li>
				</ul>
			</div>
		</section>

		<!-- Footer -->
		<footer class="bg-base-100 w-full px-4 pt-4 pb-10 text-center">
			<div class="flex flex-col justify-center gap-3 sm:flex-row">
				<a href="/login?mode=register" class="btn btn-primary">{t('auth.landing.startFree')}</a>
				<a href="/login" class="btn btn-outline">{t('auth.common.login')}</a>
			</div>
			<p class="text-base-content/50 mt-8 text-xs">© 2024 Sazanami. All rights reserved.</p>
		</footer>
	</main>
</div>

<style>
	@keyframes ripple {
		0% {
			transform: translate(-50%, -50%) scale(0.8);
			opacity: 0.5;
		}
		100% {
			transform: translate(-50%, -50%) scale(1.2);
			opacity: 0;
		}
	}
	.animate-ripple {
		animation: ripple 3s infinite linear;
	}
</style>
