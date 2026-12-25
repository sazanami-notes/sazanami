<script lang="ts">
	import { LOCALES, LOCALE_ENGLISH_NAMES, LOCALE_NATIVE_NAMES, type Locale } from '$lib/i18n';
	import { setLocale } from '$lib/i18n/client';
	import { currentLocale, t } from '$lib/i18n/t.svelte';

	// 言語切替メニュー（設定の言語タブ /settings/language）。
	// 選んだ言語を setLocale() で保存し、このページに留まって表示を切り替える。
	let pending = $state<Locale | null>(null);
	let failed = $state(false);

	/** 現在の表示言語か（テンプレートから呼ぶので page.data.locale の変化に追従する）。 */
	function isCurrent(locale: Locale): boolean {
		return currentLocale() === locale;
	}

	async function choose(locale: Locale) {
		if (pending || locale === currentLocale()) return;
		pending = locale;
		failed = false;
		try {
			const ok = await setLocale(locale);
			if (!ok) failed = true;
		} finally {
			pending = null;
		}
	}
</script>

<svelte:head>
	<title>{t('settings.language.title')} - Sazanami</title>
</svelte:head>

<h1 class="mb-2 text-2xl font-bold">{t('settings.language.title')}</h1>
<p class="text-base-content/70 mb-6 text-sm">{t('settings.language.description')}</p>

{#if failed}
	<div class="alert alert-error mb-6" role="alert">
		<span>{t('settings.language.error')}</span>
	</div>
{/if}

<ul class="grid grid-cols-1 gap-3 sm:grid-cols-2" data-testid="language-list">
	{#each LOCALES as locale (locale)}
		<li>
			<button
				type="button"
				class="card bg-base-100 border-base-200/70 rounded-box flex w-full flex-row items-center justify-between gap-3 border px-4 py-3 text-left shadow transition-colors {isCurrent(
					locale
				)
					? 'border-primary ring-primary ring-2'
					: 'hover:border-primary/60 hover:bg-base-200/60'} {pending !== null
					? 'cursor-progress'
					: 'cursor-pointer'}"
				lang={locale}
				aria-pressed={isCurrent(locale)}
				aria-label={t('settings.language.switchTo', { language: LOCALE_NATIVE_NAMES[locale] })}
				disabled={pending !== null}
				onclick={() => choose(locale)}
				data-locale={locale}
			>
				<span class="flex flex-col">
					<span class="text-base font-bold">{LOCALE_NATIVE_NAMES[locale]}</span>
					<span class="text-base-content/60 text-xs">{LOCALE_ENGLISH_NAMES[locale]}</span>
				</span>
				{#if isCurrent(locale)}
					<span class="badge badge-primary badge-sm shrink-0"
						>{t('settings.language.currentBadge')}</span
					>
				{:else if pending === locale}
					<span class="loading loading-spinner loading-xs" aria-hidden="true"></span>
				{/if}
			</button>
		</li>
	{/each}
</ul>
