<script lang="ts">
	// GitHub風の草（ヒートマップ）。日ごとの件数マップを受け取って描画する。
	// アクティビティページ以外（プロフィール等）でも再利用できるよう、DBやページに依存しない。
	import { t, currentLocale } from '$lib/i18n/t.svelte';
	import { intlLocale } from '$lib/i18n';
	import { buildActivityGrid, type ActivityLevel } from '$lib/utils/activity';

	type Props = {
		/** 日付（YYYY-MM-DD・JST）→ その日の件数。無い日は0件扱い */
		dailyCounts: Record<string, number>;
		/** グリッドの最終日（YYYY-MM-DD・JST）。通常はサーバーで求めた「今日」 */
		today: string;
		/** 表示日数（既定365日＝約53週） */
		days?: number;
		/** カード見出し（省略時は既定の文言） */
		title?: string;
		/** 件数の説明（省略時は既定の文言） */
		metricLabel?: string;
		/** 合計の文言（省略時は既定の文言） */
		totalText?: string;
		/** グリッドのaria-label（省略時は既定の文言） */
		ariaLabel?: string;
		/** 右サイドバーなど狭い場所向けのコンパクト表示（説明文・曜日ラベルを省く） */
		compact?: boolean;
	};

	let {
		dailyCounts,
		today,
		days = 365,
		title,
		metricLabel,
		totalText,
		ariaLabel,
		compact = false
	}: Props = $props();

	// レベルごとの色（daisyUIのテーマ変数を使うのでライト/ダーク両方で馴染む）
	const LEVEL_CLASS: Record<ActivityLevel, string> = {
		0: 'bg-base-200',
		1: 'bg-primary/25',
		2: 'bg-primary/45',
		3: 'bg-primary/70',
		4: 'bg-primary'
	};
	const LEVELS: ActivityLevel[] = [0, 1, 2, 3, 4];

	const grid = $derived(buildActivityGrid(today, dailyCounts, days));

	// 曜日ラベル（日曜始まり・ロケールに追従）
	const weekdayLabels = $derived(
		Array.from({ length: 7 }, (_, i) =>
			new Intl.DateTimeFormat(intlLocale(currentLocale()), {
				weekday: 'short',
				timeZone: 'UTC'
			}).format(new Date(Date.UTC(2024, 0, 7 + i)))
		)
	);

	function formatMonth(monthKey: string): string {
		const [year, month] = monthKey.split('-').map(Number);
		return new Intl.DateTimeFormat(intlLocale(currentLocale()), {
			month: 'short',
			timeZone: 'UTC'
		}).format(new Date(Date.UTC(year, month - 1, 1)));
	}
</script>

<section
	class="card bg-base-100 border-base-200/70 rounded-box border shadow {compact ? 'p-3' : 'p-4'}"
>
	<div class="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
		<div class="min-w-0">
			<h2 class={compact ? 'text-sm font-bold' : 'font-bold'}>
				{title ?? t('home.activity.heatmap.title')}
			</h2>
			{#if !compact}
				<p class="text-base-content/60 text-xs">
					{metricLabel ?? t('home.activity.heatmap.metric')}
				</p>
			{/if}
		</div>
		<p class="text-base-content/60 text-xs tabular-nums">
			{totalText ?? t('home.activity.heatmap.total', { count: grid.total })}
		</p>
	</div>

	<div class={compact ? 'pb-0.5' : 'pb-1'}>
		<div
			class="flex w-full {compact ? 'gap-[1.5px]' : 'gap-[2px]'}"
			role="group"
			aria-label={ariaLabel ?? t('home.activity.heatmap.aria')}
		>
			<!-- 曜日ラベル（行） -->{#if !compact}
				<div class="flex shrink-0 flex-col gap-[2px] pr-1">
					<div class="h-4" aria-hidden="true"></div>
					{#each weekdayLabels as label, labelIndex (labelIndex)}
						<span
							class="text-base-content/50 flex h-2.5 items-center text-[10px] leading-none"
							aria-hidden="true">{label}</span
						>
					{/each}
				</div>
			{/if}

			<!-- 週ごとの列 -->
			{#each grid.weeks as week, weekIndex (weekIndex)}
				<div class="flex min-w-0 flex-1 flex-col {compact ? 'gap-[1.5px]' : 'gap-[2px]'}">
					<div
						class="text-base-content/50 relative h-4 leading-none whitespace-nowrap {compact
							? 'text-[9px]'
							: 'text-[10px]'}"
					>
						{#if week.monthKey}
							<span class="absolute top-0 left-0">{formatMonth(week.monthKey)}</span>
						{/if}
					</div>
					{#each week.cells as cell, dayIndex (dayIndex)}
						{#if cell}
							<span
								class="block aspect-square w-full rounded-[2px] {LEVEL_CLASS[cell.level]}"
								data-date={cell.date}
								data-count={cell.count}
								data-level={cell.level}
								role="img"
								aria-label={t('home.activity.heatmap.cellLabel', {
									date: cell.date,
									count: cell.count
								})}
								title={t('home.activity.heatmap.cellLabel', {
									date: cell.date,
									count: cell.count
								})}
							></span>
						{:else}
							<span class="block aspect-square w-full" aria-hidden="true"></span>
						{/if}
					{/each}
				</div>
			{/each}
		</div>
	</div>

	<div
		class="text-base-content/60 mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 {compact
			? 'text-[10px]'
			: 'text-xs'}"
	>
		<span>{t('home.activity.heatmap.activeDays', { count: grid.activeDays })}</span>
		<div class="flex items-center gap-1" aria-hidden="true">
			<span>{t('home.activity.legend.less')}</span>
			{#each LEVELS as level (level)}
				<span class="block {compact ? 'h-2 w-2' : 'h-2.5 w-2.5'} rounded-[2px] {LEVEL_CLASS[level]}"
				></span>
			{/each}
			<span>{t('home.activity.legend.more')}</span>
		</div>
	</div>
</section>
