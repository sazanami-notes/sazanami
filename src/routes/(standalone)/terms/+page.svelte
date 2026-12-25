<script lang="ts">
	import { ogLocale } from '$lib/i18n';
	import { currentLocale, t } from '$lib/i18n/t.svelte';

	// 利用規約（/terms）。未ログインでも見える単独ページ。
	// 置き場はランディングページ（/）と同じ (standalone) レイアウトグループ。
	const description = $derived(t('auth.terms.description'));

	type LegalSection = { heading: string; paragraphs: string[]; items?: string[] };

	const sections: LegalSection[] = [
		{
			heading: 'auth.terms.scopeHeading',
			paragraphs: ['auth.terms.scopeBody']
		},
		{
			heading: 'auth.terms.accountHeading',
			paragraphs: ['auth.terms.accountBody1', 'auth.terms.accountBody2']
		},
		{
			heading: 'auth.terms.contentHeading',
			paragraphs: ['auth.terms.contentBody1', 'auth.terms.contentBody2', 'auth.terms.contentBody3']
		},
		{
			heading: 'auth.terms.prohibitedHeading',
			paragraphs: ['auth.terms.prohibitedIntro'],
			items: [
				'auth.terms.prohibitedItem1',
				'auth.terms.prohibitedItem2',
				'auth.terms.prohibitedItem3',
				'auth.terms.prohibitedItem4',
				'auth.terms.prohibitedItem5',
				'auth.terms.prohibitedItem6'
			]
		},
		{
			heading: 'auth.terms.changesHeading',
			paragraphs: ['auth.terms.changesBody1', 'auth.terms.changesBody2']
		},
		{
			heading: 'auth.terms.disclaimerHeading',
			paragraphs: ['auth.terms.disclaimerBody1', 'auth.terms.disclaimerBody2']
		},
		{
			heading: 'auth.terms.modificationHeading',
			paragraphs: ['auth.terms.modificationBody']
		},
		{
			heading: 'auth.terms.governingHeading',
			paragraphs: ['auth.terms.governingBody']
		},
		{
			heading: 'auth.terms.contactHeading',
			paragraphs: ['auth.terms.contactBody', 'auth.legal.operatorLine', 'auth.legal.contactLine']
		}
	];
</script>

<svelte:head>
	<title>{t('auth.terms.title')}</title>
	<meta name="description" content={description} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Sazanami" />
	<meta property="og:locale" content={ogLocale(currentLocale())} />
	<meta property="og:title" content={t('auth.terms.heading')} />
	<meta property="og:description" content={description} />
	<meta name="twitter:card" content="summary" />
	<meta name="twitter:title" content={t('auth.terms.heading')} />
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
				<h1 class="mt-3 text-3xl font-extrabold tracking-tight">{t('auth.terms.heading')}</h1>
				<p class="text-base-content/60 mt-3 text-xs">{t('auth.terms.effectiveDate')}</p>
				<p class="text-base-content/60 text-xs">{t('auth.terms.lastUpdated')}</p>
			</div>
		</section>

		<section class="bg-base-100 w-full px-4 py-8">
			<div class="mx-auto max-w-3xl space-y-8">
				<p class="text-base-content/70 text-sm leading-relaxed">{t('auth.terms.intro')}</p>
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
