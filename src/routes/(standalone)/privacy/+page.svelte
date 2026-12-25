<script lang="ts">
	import { ogLocale } from '$lib/i18n';
	import { currentLocale, t } from '$lib/i18n/t.svelte';

	// プライバシーポリシー（/privacy）。未ログインでも見える単独ページ。
	// 置き場はランディングページ（/）と同じ (standalone) レイアウトグループ。
	const description = $derived(t('auth.privacy.description'));

	type LegalSection = { heading: string; paragraphs: string[]; items?: string[] };

	const sections: LegalSection[] = [
		{
			heading: 'auth.privacy.collectHeading',
			paragraphs: ['auth.privacy.collectIntro'],
			items: [
				'auth.privacy.collectItem1',
				'auth.privacy.collectItem2',
				'auth.privacy.collectItem3',
				'auth.privacy.collectItem4',
				'auth.privacy.collectItem5'
			]
		},
		{
			heading: 'auth.privacy.purposeHeading',
			paragraphs: ['auth.privacy.purposeIntro'],
			items: [
				'auth.privacy.purposeItem1',
				'auth.privacy.purposeItem2',
				'auth.privacy.purposeItem3',
				'auth.privacy.purposeItem4',
				'auth.privacy.purposeItem5'
			]
		},
		{
			heading: 'auth.privacy.providersHeading',
			paragraphs: ['auth.privacy.providersIntro'],
			items: [
				'auth.privacy.providerItem1',
				'auth.privacy.providerItem2',
				'auth.privacy.providerItem3',
				'auth.privacy.providerItem4',
				'auth.privacy.providerItem5',
				'auth.privacy.providerItem6'
			]
		},
		{
			heading: 'auth.privacy.thirdPartyHeading',
			paragraphs: ['auth.privacy.thirdPartyBody']
		},
		{
			heading: 'auth.privacy.securityHeading',
			paragraphs: ['auth.privacy.securityBody']
		},
		{
			heading: 'auth.privacy.retentionHeading',
			paragraphs: ['auth.privacy.retentionBody1', 'auth.privacy.retentionBody2']
		},
		{
			heading: 'auth.privacy.requestsHeading',
			paragraphs: ['auth.privacy.requestsBody']
		},
		{
			heading: 'auth.privacy.cookiesHeading',
			paragraphs: ['auth.privacy.cookiesBody']
		},
		{
			heading: 'auth.privacy.changesHeading',
			paragraphs: ['auth.privacy.changesBody']
		},
		{
			heading: 'auth.privacy.contactHeading',
			paragraphs: ['auth.privacy.contactBody', 'auth.legal.operatorLine', 'auth.legal.contactLine']
		}
	];
</script>

<svelte:head>
	<title>{t('auth.privacy.title')}</title>
	<meta name="description" content={description} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Sazanami" />
	<meta property="og:locale" content={ogLocale(currentLocale())} />
	<meta property="og:title" content={t('auth.privacy.heading')} />
	<meta property="og:description" content={description} />
	<meta name="twitter:card" content="summary" />
	<meta name="twitter:title" content={t('auth.privacy.heading')} />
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
		<section
			class="from-primary/10 to-base-100 relative overflow-hidden bg-gradient-to-b px-4 pt-8 pb-10"
		>
			<div class="mx-auto max-w-3xl">
				<a
					href="/about"
					class="text-base-content/60 hover:text-base-content inline-flex items-center gap-1 text-xs"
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
							d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18"
						/>
					</svg>
					{t('auth.legal.backToAbout')}
				</a>
				<h1 class="mt-3 text-3xl font-extrabold tracking-tight">{t('auth.privacy.heading')}</h1>
				<p class="text-base-content/60 mt-3 text-xs">{t('auth.privacy.effectiveDate')}</p>
				<p class="text-base-content/60 text-xs">{t('auth.privacy.lastUpdated')}</p>
			</div>
		</section>

		<section class="bg-base-100 w-full px-4 py-8">
			<div class="mx-auto max-w-3xl space-y-8">
				<p class="text-base-content/70 text-sm leading-relaxed">{t('auth.privacy.intro')}</p>
				{#each sections as section (section.heading)}
					<section>
						<h2 class="mb-3 text-lg font-bold">{t(section.heading)}</h2>
						{#each section.paragraphs as key (key)}
							<p class="text-base-content/70 mt-2 text-sm leading-relaxed">{t(key)}</p>
						{/each}
						{#if section.items}
							<ul
								class="text-base-content/70 mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed"
							>
								{#each section.items as key (key)}
									<li>{t(key)}</li>
								{/each}
							</ul>
						{/if}
					</section>
				{/each}
			</div>
		</section>

		<footer class="border-base-200 bg-base-100 w-full border-t px-4 py-8">
			<div class="mx-auto flex max-w-3xl flex-col items-center gap-3 text-center">
				<div class="flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm">
					<a href="/about" class="link link-hover">{t('auth.landing.aboutLink')}</a>
					<a href="/terms" class="link link-hover">{t('auth.terms.heading')}</a>
					<a href="/privacy" class="link link-hover">{t('auth.privacy.heading')}</a>
				</div>
				<p class="text-base-content/50 text-xs">{t('auth.landing.copyright')}</p>
			</div>
		</footer>
	</main>
</div>
