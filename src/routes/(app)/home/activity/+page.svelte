<script lang="ts">
	import type { PageData } from './$types';
	import ActivityHeatmap from '$lib/components/ActivityHeatmap.svelte';
	import { t, currentLocale } from '$lib/i18n/t.svelte';
	import { intlLocale } from '$lib/i18n';
	import { freshnessBarHeight, type FreshnessBucketKey } from '$lib/utils/activity';

	let { data }: { data: PageData } = $props();

	const activity = $derived(data.activity);
	const freshness = $derived(activity.freshness);
	// 棒グラフは左が古い→右が新しい順に表示する
	const freshnessBuckets = $derived([...freshness.buckets].reverse());
	const monthly = $derived(activity.monthly);
	const streak = $derived(activity.streak);

	const freshnessMax = $derived(Math.max(1, ...freshness.buckets.map((bucket) => bucket.count)));
	const freshnessTotal = $derived(freshness.total);
	const monthlyMax = $derived(Math.max(1, ...monthly.months.map((item) => item.count)));

	const streakStatus = $derived(
		streak.loggedInToday
			? t('home.activity.streak.loggedInToday')
			: streak.count > 0
				? t('home.activity.streak.notYetToday')
				: t('home.activity.streak.none')
	);

	function freshnessLabel(key: FreshnessBucketKey): string {
		return t(`home.activity.freshness.${key}`);
	}

	function freshnessPercent(count: number): number {
		return freshnessTotal > 0 ? Math.round((count / freshnessTotal) * 100) : 0;
	}

	function monthlyBarHeight(count: number): number {
		return count <= 0 ? 0 : Math.max(4, Math.round((count / monthlyMax) * 100));
	}

	function formatMonth(monthKey: string): string {
		const [year, month] = monthKey.split('-').map(Number);
		return new Intl.DateTimeFormat(intlLocale(currentLocale()), {
			month: 'short',
			timeZone: 'UTC'
		}).format(new Date(Date.UTC(year, month - 1, 1)));
	}
</script>

<svelte:head>
	<title>{t('home.activity.pageTitle')}</title>
</svelte:head>

<div class="mx-auto max-w-3xl px-4 pt-6 pb-24 lg:pb-8">
	<div class="mb-4">
		<h1 class="text-2xl font-bold">{t('home.activity.title')}</h1>
		<p class="text-base-content/60 mt-1 text-sm">{t('home.activity.subtitle')}</p>
	</div>

	<div class="space-y-4">
		<!-- 連続ログイン -->
		<section class="card bg-base-100 border-base-200/70 rounded-box border p-4 shadow">
			<div class="flex items-center gap-3">
				<div
					class="bg-primary/15 text-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						fill="none"
						viewBox="0 0 24 24"
						stroke-width="1.5"
						stroke="currentColor"
						class="h-5 w-5"
						aria-hidden="true"
					>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							d="M15.362 5.214A8.252 8.252 0 0112 21 8.25 8.25 0 016.038 7.048 8.287 8.287 0 009 9.6a8.983 8.983 0 013.361-6.867 8.21 8.21 0 003 2.48z"
						/>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							d="M12 18a3.75 3.75 0 00.495-7.467 5.99 5.99 0 00-1.925 3.546 5.974 5.974 0 01-2.133-1A3.75 3.75 0 0012 18z"
						/>
					</svg>
				</div>
				<div class="min-w-0">
					<p class="text-xl font-bold sm:text-2xl">
						{t('home.activity.streak.heading', { count: streak.count })}
					</p>
					<p class="text-base-content/60 mt-0.5 text-xs">{streakStatus}</p>
				</div>
			</div>
		</section>

		<!-- 草（ヒートマップ） -->
		<ActivityHeatmap dailyCounts={activity.dailyCounts} today={activity.today} />

		<!-- ノートの鮮度 -->
		<section class="card bg-base-100 border-base-200/70 rounded-box border p-4 shadow">
			<div class="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
				<div>
					<h2 class="font-bold">{t('home.activity.freshness.title')}</h2>
					<p class="text-base-content/60 text-xs">{t('home.activity.freshness.subtitle')}</p>
				</div>
				<p class="text-base-content/50 text-xs">{t('home.activity.freshness.logScaleNote')}</p>
			</div>

			<div class="mt-4 grid grid-cols-6 items-end gap-2 sm:gap-3">
				{#each freshnessBuckets as bucket (bucket.key)}
					{@const percent = freshnessPercent(bucket.count)}
					{@const aria = t('home.activity.freshness.aria', {
						label: freshnessLabel(bucket.key),
						count: bucket.count,
						percent
					})}
					<div
						class="flex min-w-0 flex-col items-center gap-1"
						role="img"
						data-bucket={bucket.key}
						data-count={bucket.count}
						aria-label={aria}
						title={aria}
					>
						<span class="h-4 text-[10px] leading-4 tabular-nums sm:text-xs">
							{bucket.count}
						</span>
						<div class="bg-base-200 flex h-28 w-full items-end rounded-t-md sm:h-36">
							{#if bucket.count > 0}
								<div
									class="bg-primary w-full rounded-t-md"
									style="height: {freshnessBarHeight(bucket.count, freshnessMax)}%"
								></div>
							{:else}
								<div class="bg-base-300 h-px w-full"></div>
							{/if}
						</div>
						<span
							class="text-base-content/70 text-center text-[10px] leading-tight break-words sm:text-xs"
						>
							{freshnessLabel(bucket.key)}
						</span>
						<span class="text-base-content/50 text-[9px] leading-none tabular-nums sm:text-[10px]">
							{percent}%
						</span>
					</div>
				{/each}
			</div>

			{#if freshness.total === 0}
				<p class="text-base-content/60 mt-2 text-xs">{t('home.activity.freshness.empty')}</p>
			{/if}
		</section>

		<!-- 更新日時の分布 -->
		<section class="card bg-base-100 border-base-200/70 rounded-box border p-4 shadow">
			<div class="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
				<div>
					<h2 class="font-bold">{t('home.activity.monthly.title')}</h2>
					<p class="text-base-content/60 text-xs">{t('home.activity.monthly.subtitle')}</p>
				</div>
				<p class="text-base-content/60 text-xs tabular-nums">
					{t('home.activity.monthly.total', { count: monthly.total })}
				</p>
			</div>

			<div class="mt-4 grid grid-cols-12 items-end gap-1 sm:gap-2">
				{#each monthly.months as item (item.month)}
					{@const label = formatMonth(item.month)}
					{@const aria = t('home.activity.monthly.barAria', {
						month: label,
						count: item.count
					})}
					<div
						class="flex min-w-0 flex-col items-center gap-1"
						role="img"
						data-month={item.month}
						data-count={item.count}
						aria-label={aria}
						title={aria}
					>
						<span class="h-4 text-[9px] leading-4 tabular-nums sm:text-[10px]">
							{item.count}
						</span>
						<div class="bg-base-200 flex h-24 w-full items-end rounded-t-md sm:h-32">
							{#if item.count > 0}
								<div
									class="bg-secondary w-full rounded-t-md"
									style="height: {monthlyBarHeight(item.count)}%"
								></div>
							{:else}
								<div class="bg-base-300 h-px w-full"></div>
							{/if}
						</div>
						<span
							class="text-base-content/60 text-[9px] leading-tight whitespace-nowrap sm:text-[10px]"
						>
							{label}
						</span>
					</div>
				{/each}
			</div>
		</section>
	</div>
</div>
