<script lang="ts">
	import { onMount } from 'svelte';
	import { t, currentLocale } from '$lib/i18n/t.svelte';
	import { formatClockDate, formatClockTime } from '$lib/utils/clock';
	import type { SidebarActivity } from '$lib/utils/right-sidebar';

	// 他ウィジェットと共通のprops（時計はデータを使わない）
	let { data: _data }: { data: SidebarActivity | null } = $props();

	// SSRとハイドレーション直後は null（プレースホルダ）にして、マウント後に
	// クライアントのローカル時刻へ切り替える。サーバー時刻とクライアント時刻の
	// ズレによるハイドレーションエラーを避けるため。
	let now = $state<Date | null>(null);

	onMount(() => {
		now = new Date();
		const timer = setInterval(() => {
			now = new Date();
		}, 1000);
		return () => clearInterval(timer);
	});

	const timeText = $derived(now ? formatClockTime(now, currentLocale()) : '--:--:--');
	const dateText = $derived(now ? formatClockDate(now, currentLocale()) : '—');
</script>

<section
	class="card bg-base-100 border-base-200/70 rounded-box border p-3 shadow"
	data-testid="widget-clock"
	aria-label={t('core.sidebar.clockTitle')}
>
	<p class="text-base-content/60 text-xs">{t('core.sidebar.clockTitle')}</p>
	<p class="text-2xl leading-tight font-bold tabular-nums" data-testid="clock-time">{timeText}</p>
	<p class="text-base-content/60 text-xs" data-testid="clock-date">{dateText}</p>
</section>
