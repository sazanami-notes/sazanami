<script>
	import { page } from '$app/stores';

	const tabs = [
		{ href: '/settings/account', ja: 'アカウント', en: 'Account' },
		{ href: '/settings/appearance', ja: '外観', en: 'Appearance' },
		{ href: '/settings/webhooks', ja: '通知', en: 'Notifications' },
		{ href: '/settings/import', ja: 'インポート', en: 'Import' },
		{ href: '/settings/export', ja: 'エクスポート', en: 'Export' }
	];

	const links = [{ label: 'Sazanami について', href: '/about' }];
</script>

<!-- モバイルでは下タブナビに隠れないよう下部に余白を取る -->
<div class="p-4 pb-24 lg:pb-8">
	<!-- タブ: 幅が足りない時は折り返さず横スクロール。英語表記は sm 以上のみ -->
	<div class="border-base-200 mb-6 flex gap-1 overflow-x-auto border-b">
		{#each tabs as tab (tab.href)}
			{@const active = $page.url.pathname.includes(tab.href)}
			<a
				href={tab.href}
				class="shrink-0 border-b-2 px-3 py-2 text-sm whitespace-nowrap transition-colors sm:text-base {active
					? 'border-primary font-bold'
					: 'hover:border-base-300 border-transparent'}"
			>
				{tab.ja}<span class="text-base-content/50 hidden sm:inline"> ({tab.en})</span>
			</a>
		{/each}
	</div>
	<div class="mt-4">
		<slot />
	</div>

	<!-- 設定ページ共通のリンク -->
	<section class="bg-base-200 mt-10 space-y-2 rounded-lg p-4 text-sm">
		<h2 class="text-base-content/70 font-semibold">リンク</h2>
		<ul class="space-y-1">
			{#each links as link (link.href)}
				<li>
					<a class="link link-hover" href={link.href}>
						{link.label}
					</a>
				</li>
			{/each}
		</ul>
	</section>
</div>
