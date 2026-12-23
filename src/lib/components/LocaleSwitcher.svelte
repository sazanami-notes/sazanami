<script lang="ts">
	import { currentLocale, t } from '$lib/i18n/t.svelte';
	import { setLocale } from '$lib/i18n/client';
	import type { Locale } from '$lib/i18n';

	// 表示言語の切替ボタン（日本語 / English）。現在の言語は page.data.locale から。
	// collapsed: PCサイドバーを折りたたんだ時（lg幅で80px）に短いラベルの小型ボタンへ切り替える。
	let {
		size = 'xs',
		class: className = '',
		collapsed = false
	}: { size?: 'xs' | 'sm' | 'md'; class?: string; collapsed?: boolean } = $props();

	let pending = $state<Locale | null>(null);

	async function choose(locale: Locale) {
		if (pending || locale === currentLocale()) return;
		pending = locale;
		try {
			await setLocale(locale);
		} finally {
			pending = null;
		}
	}
</script>

<div
	class="join {className}"
	role="group"
	aria-label={t('core.locale.label')}
	data-testid="locale-switcher"
>
	<button
		type="button"
		class="btn join-item btn-{size} {currentLocale() === 'ja'
			? 'btn-primary'
			: 'btn-ghost'} {collapsed ? 'lg:btn-sm lg:min-w-0 lg:flex-1 lg:px-0' : ''}"
		aria-pressed={currentLocale() === 'ja'}
		aria-label={t('core.locale.japanese')}
		title={t('core.locale.japanese')}
		disabled={pending !== null}
		onclick={() => choose('ja')}
	>
		<span class={collapsed ? 'lg:hidden' : ''}>{t('core.locale.japanese')}</span>
		{#if collapsed}
			<span class="hidden lg:inline" aria-hidden="true">{t('core.locale.japaneseShort')}</span>
		{/if}
	</button>
	<button
		type="button"
		class="btn join-item btn-{size} {currentLocale() === 'en'
			? 'btn-primary'
			: 'btn-ghost'} {collapsed ? 'lg:btn-sm lg:min-w-0 lg:flex-1 lg:px-0' : ''}"
		aria-pressed={currentLocale() === 'en'}
		aria-label={t('core.locale.english')}
		title={t('core.locale.english')}
		disabled={pending !== null}
		onclick={() => choose('en')}
	>
		<span class={collapsed ? 'lg:hidden' : ''}>{t('core.locale.english')}</span>
		{#if collapsed}
			<span class="hidden lg:inline" aria-hidden="true">{t('core.locale.englishShort')}</span>
		{/if}
	</button>
</div>
