<script lang="ts">
	import { page } from '$app/state';
	import { ogLocale } from '$lib/i18n';
	import { currentLocale, t } from '$lib/i18n/t.svelte';
	import {
		buildSoftwareApplicationJsonLd,
		buildWebSiteJsonLd,
		jsonLdScriptTag
	} from '$lib/utils/structured-data';

	// ランディングページのOGP。画像は既定のブランド画像を使う。
	const description = $derived(t('auth.landing.description'));
	const origin = $derived(page.url.origin);
	const image = $derived(`${origin}/ogp-default.png`);
	const siteUrl = $derived(`${origin}/`);

	// 構造化データ: WebSite と、無料のWebアプリであることを示す SoftwareApplication。
	const websiteJsonLd = $derived(
		buildWebSiteJsonLd({
			name: 'Sazanami',
			url: siteUrl,
			description,
			inLanguage: currentLocale()
		})
	);
	const softwareApplicationJsonLd = $derived(
		buildSoftwareApplicationJsonLd({
			name: 'Sazanami',
			description,
			url: siteUrl
		})
	);

	// FAQ。表示と FAQPage 構造化データで同じ文言を使う。
	const faqItems = $derived([
		{ question: t('auth.landing.faqFreeQ'), answer: t('auth.landing.faqFreeA') },
		{ question: t('auth.landing.faqMarkdownQ'), answer: t('auth.landing.faqMarkdownA') },
		{ question: t('auth.landing.faqCompareQ'), answer: t('auth.landing.faqCompareA') },
		{ question: t('auth.landing.faqPublicQ'), answer: t('auth.landing.faqPublicA') },
		{ question: t('auth.landing.faqAiQ'), answer: t('auth.landing.faqAiA') },
		{ question: t('auth.landing.faqExportQ'), answer: t('auth.landing.faqExportA') }
	]);

	// FAQPage JSON-LD。`<` をエスケープして script タグを閉じられないようにする。
	const faqJsonLd = $derived(
		JSON.stringify({
			'@context': 'https://schema.org',
			'@type': 'FAQPage',
			mainEntity: faqItems.map((item) => ({
				'@type': 'Question',
				name: item.question,
				acceptedAnswer: { '@type': 'Answer', text: item.answer }
			}))
		}).replace(/</g, '\\u003c')
	);

	// svelte:head に {@html} で差し込む script タグ全文。
	// ソース中に script タグの開始・終了を直書きすると ESLint の Svelte パーサが
	// コンポーネントの script ブロックと誤認するため、文字列を分割して組み立てる。
	const faqJsonLdScript = $derived(
		`<scr${'ipt'} type="application/ld+json">${faqJsonLd}</scr${'ipt'}>`
	);
</script>

<svelte:head>
	<title>{t('auth.landing.title')}</title>
	<meta name="description" content={description} />

	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Sazanami" />
	<meta property="og:locale" content={ogLocale(currentLocale())} />
	<meta property="og:title" content="Sazanami" />
	<meta property="og:description" content={description} />
	<meta property="og:url" content={`${origin}/`} />
	<meta property="og:image" content={image} />
	<meta property="og:image:alt" content="Sazanami" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />

	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="Sazanami" />
	<meta name="twitter:description" content={description} />
	<meta name="twitter:image" content={image} />

	<!-- 構造化データ: WebSite / SoftwareApplication -->
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html jsonLdScriptTag(websiteJsonLd)}
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html jsonLdScriptTag(softwareApplicationJsonLd)}
	<!-- FAQPage 構造化データ（表示と同じ文言を i18n から生成） -->
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html faqJsonLdScript}
</svelte:head>

<div class="bg-base-100 flex min-h-screen flex-col items-center">
	<!-- Hero Section -->
	<section
		class="hero from-primary/10 to-base-100 relative flex min-h-[70vh] w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-b px-4 text-center"
	>
		<!-- Decorative Ripples (CSS Only) -->
		<div class="pointer-events-none absolute inset-0 z-0 opacity-20">
			<div
				class="border-primary animate-ripple absolute top-1/2 left-1/2 h-[800px] w-[800px] -translate-x-1/2 -translate-y-1/2 rounded-full border"
			></div>
			<div
				class="border-primary animate-ripple absolute top-1/2 left-1/2 h-[600px] w-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full border [animation-delay:1s]"
			></div>
			<div
				class="border-primary animate-ripple absolute top-1/2 left-1/2 h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-full border [animation-delay:2s]"
			></div>
		</div>

		<div class="hero-content relative z-10">
			<div class="max-w-xl">
				<div class="mb-6 flex justify-center">
					<img
						src="/sazanami-icon-H185-dark-192x192.png"
						alt=""
						width="80"
						height="80"
						class="h-20 w-20 drop-shadow-lg"
					/>
				</div>
				<h1 class="mb-4 text-6xl font-extrabold tracking-tight">Sazanami</h1>
				<p class="text-base-content/70 mb-8 text-2xl">
					{t('auth.landing.heroTitleBefore')}<span class="text-primary italic"
						>{t('auth.landing.heroTitleAccent')}</span
					>{t('auth.landing.heroTitleAfter')}
				</p>
				<p class="text-base-content/60 mx-auto mb-10 max-w-md text-lg">
					{t('auth.landing.heroSubtitle')}
				</p>
				<div class="flex flex-col justify-center gap-4 sm:flex-row">
					<a href="/login?mode=register" class="btn btn-primary btn-lg px-8"
						>{t('auth.landing.startFree')}</a
					>
					<a href="/login" class="btn btn-outline btn-lg px-8">{t('auth.common.login')}</a>
				</div>
			</div>
		</div>

		<!-- Wave bottom -->
		<div class="absolute bottom-0 left-0 w-full overflow-hidden leading-[0]">
			<svg
				viewBox="0 0 1200 120"
				preserveAspectRatio="none"
				class="fill-base-200 relative block h-20 w-[calc(100%+1.3px)]"
			>
				<path
					d="M321.39,56.44c58-10.79,114.16-30.13,172-41.86,82.39-16.72,168.19-17.73,250.45-.39C823.78,31,906.67,72,985.66,92.83c70.05,18.48,146.53,26.09,214.34,3V120H0V95.8C58.47,112.49,120.3,121.18,181.19,111.43,241.67,101.73,284.44,70.52,321.39,56.44Z"
				></path>
			</svg>
		</div>
	</section>

	<!-- Features Section -->
	<section class="bg-base-200 w-full px-4 py-20">
		<div class="mx-auto max-w-4xl">
			<h2 class="mb-16 text-center text-3xl font-bold">{t('auth.landing.featuresHeading')}</h2>
			<div class="grid grid-cols-1 gap-8 md:grid-cols-2">
				<div class="card bg-base-100 border-base-300 border shadow-sm">
					<div class="card-body items-center text-center">
						<div
							class="bg-secondary/20 text-secondary mb-4 flex h-12 w-12 items-center justify-center rounded-full"
						>
							<svg
								xmlns="http://www.w3.org/2000/svg"
								height="24"
								viewBox="0 0 24 24"
								width="24"
								fill="currentColor"
							>
								<path d="M0 0h24v24H0z" fill="none" /><path
									d="M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z"
								/>
							</svg>
						</div>
						<h3 class="card-title text-xl">{t('auth.landing.featureLinksTitle')}</h3>
						<p class="text-base-content/70">
							{t('auth.landing.featureLinksBody')}
						</p>
					</div>
				</div>
				<div class="card bg-base-100 border-base-300 border shadow-sm">
					<div class="card-body items-center text-center">
						<div
							class="bg-accent/20 text-accent mb-4 flex h-12 w-12 items-center justify-center rounded-full"
						>
							<svg
								xmlns="http://www.w3.org/2000/svg"
								height="24"
								viewBox="0 0 24 24"
								width="24"
								fill="currentColor"
							>
								<path d="M0 0h24v24H0z" fill="none" /><path
									d="M17.63 5.84C17.27 5.33 16.67 5 16 5L5 5.01C3.9 5.01 3 5.9 3 7v10c0 1.1.9 1.99 2 1.99L16 19c.67 0 1.27-.33 1.63-.84L22 12l-4.37-6.16zM16 17H5V7h11l3.55 5L16 17z"
								/>
							</svg>
						</div>
						<h3 class="card-title text-xl">{t('auth.landing.featureTagsTitle')}</h3>
						<p class="text-base-content/70">
							{t('auth.landing.featureTagsBody')}
						</p>
					</div>
				</div>
				<div class="card bg-base-100 border-base-300 border shadow-sm">
					<div class="card-body items-center text-center">
						<div
							class="bg-primary/20 text-primary mb-4 flex h-12 w-12 items-center justify-center rounded-full"
						>
							<svg
								xmlns="http://www.w3.org/2000/svg"
								height="24"
								viewBox="0 0 24 24"
								width="24"
								fill="currentColor"
							>
								<path d="M0 0h24v24H0z" fill="none" /><path
									d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"
								/>
							</svg>
						</div>
						<h3 class="card-title text-xl">{t('auth.landing.featureEditorTitle')}</h3>
						<p class="text-base-content/70">
							{t('auth.landing.featureEditorBody')}
						</p>
					</div>
				</div>
				<div class="card bg-base-100 border-base-300 border shadow-sm">
					<div class="card-body items-center text-center">
						<div
							class="bg-info/20 text-info mb-4 flex h-12 w-12 items-center justify-center rounded-full"
						>
							<svg
								xmlns="http://www.w3.org/2000/svg"
								height="24"
								viewBox="0 0 24 24"
								width="24"
								fill="currentColor"
							>
								<path d="M0 0h24v24H0z" fill="none" /><path
									d="M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"
								/>
							</svg>
						</div>
						<h3 class="card-title text-xl">{t('auth.landing.featureSearchTitle')}</h3>
						<p class="text-base-content/70">
							{t('auth.landing.featureSearchBody')}
						</p>
					</div>
				</div>
			</div>
		</div>
	</section>

	<!-- FAQ Section -->
	<section class="bg-base-100 w-full px-4 py-20" aria-labelledby="landing-faq-heading">
		<div class="mx-auto max-w-4xl">
			<h2 id="landing-faq-heading" class="mb-4 text-center text-3xl font-bold">
				{t('auth.landing.faqHeading')}
			</h2>
			<p class="text-base-content/60 mb-12 text-center">{t('auth.landing.faqIntro')}</p>
			<div class="space-y-4">
				{#each faqItems as item (item.question)}
					<details class="card bg-base-100 border-base-300 border shadow-sm">
						<summary
							class="flex cursor-pointer list-none items-start justify-between gap-4 p-5 text-left"
						>
							<span class="min-w-0 flex-1 font-bold">{item.question}</span>
							<svg
								xmlns="http://www.w3.org/2000/svg"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								class="faq-chevron mt-0.5 h-5 w-5 shrink-0 opacity-60 transition-transform"
								aria-hidden="true"
							>
								<path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7" />
							</svg>
						</summary>
						<p class="text-base-content/70 px-5 pb-5 text-sm leading-relaxed">
							{item.answer}
						</p>
					</details>
				{/each}
			</div>
		</div>
	</section>

	<!-- Footer / Call to Action -->
	<footer class="w-full px-4 py-20 text-center">
		<h2 class="mb-8 text-3xl font-bold">{t('auth.landing.ctaHeading')}</h2>
		<a href="/login?mode=register" class="btn btn-primary btn-lg px-12"
			>{t('auth.landing.ctaButton')}</a
		>
		<p class="text-base-content/50 mt-4 text-xs">{t('auth.consent.notice')}</p>
		<p class="text-base-content/50 mt-8 text-sm">
			<a href="/explore" class="link link-hover">{t('core.nav.explore')}</a>
			<span class="mx-2" aria-hidden="true">·</span>
			<a href="/about" class="link link-hover">{t('auth.landing.aboutLink')}</a>
			<span class="mx-2" aria-hidden="true">·</span>
			<a href="/terms" class="link link-hover">{t('auth.terms.heading')}</a>
			<span class="mx-2" aria-hidden="true">·</span>
			<a href="/privacy" class="link link-hover">{t('auth.privacy.heading')}</a>
		</p>
		<p class="text-base-content/50 mt-2 text-sm">{t('auth.landing.copyright')}</p>
	</footer>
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
	details > summary {
		list-style: none;
	}
	details > summary::-webkit-details-marker {
		display: none;
	}
	details[open] .faq-chevron {
		transform: rotate(180deg);
	}
</style>
