<script>
	import { page } from '$app/stores';
	import { t } from '$lib/i18n/t.svelte';

	const tabs = [
		{ href: '/settings/account', key: 'settings.tabs.account' },
		{ href: '/settings/appearance', key: 'settings.tabs.appearance' },
		{ href: '/settings/language', key: 'settings.tabs.language' },
		{ href: '/settings/webhooks', key: 'settings.tabs.notifications' },
		{ href: '/settings/import', key: 'settings.tabs.importExport' },
		{ href: '/settings/feedback', key: 'settings.tabs.feedback' }
	];

	const links = [{ key: 'settings.tabs.about', href: '/about' }];
</script>

<!-- モバイルでは下タブナビに隠れないよう下部に余白を取る -->
<div class="p-4 pb-24 lg:pb-8">
	<!-- タブ: 幅が足りない時は折り返さず横スクロール -->
	<div class="border-base-200 mb-6 flex gap-1 overflow-x-auto border-b">
		{#each tabs as tab (tab.href)}
			{@const active = $page.url.pathname.includes(tab.href)}
			<a
				href={tab.href}
				class="shrink-0 border-b-2 px-3 py-2 text-sm whitespace-nowrap transition-colors sm:text-base {active
					? 'border-primary font-bold'
					: 'hover:border-base-300 border-transparent'}"
			>
				{t(tab.key)}
			</a>
		{/each}
	</div>
	<div class="mt-4">
		<slot />
	</div>

	<!-- 設定ページ共通のリンク -->
	<section class="bg-base-200 mt-10 space-y-2 rounded-lg p-4 text-sm">
		<h2 class="text-base-content/70 font-bold">{t('settings.tabs.links')}</h2>
		<ul class="space-y-1">
			{#each links as link (link.href)}
				<li>
					<a class="link link-hover" href={link.href}>
						{t(link.key)}
					</a>
				</li>
			{/each}
		</ul>
	</section>
</div>
