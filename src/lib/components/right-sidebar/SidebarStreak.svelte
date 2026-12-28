<script lang="ts">
	import { t } from '$lib/i18n/t.svelte';
	import type { SidebarActivity } from '$lib/utils/right-sidebar';

	let { data }: { data: SidebarActivity | null } = $props();

	const streak = $derived(data?.streak ?? { count: 0, loggedInToday: false });
	const statusText = $derived(
		streak.loggedInToday
			? t('home.activity.streak.loggedInToday')
			: streak.count > 0
				? t('home.activity.streak.notYetToday')
				: t('home.activity.streak.none')
	);
</script>

<section
	class="card bg-base-100 border-base-200/70 rounded-box border p-3 shadow"
	data-testid="widget-streak"
>
	<div class="flex items-center gap-2.5">
		<div
			class="bg-primary/15 text-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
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
			<p class="text-base-content/60 text-xs">{t('core.sidebar.streakTitle')}</p>
			<p class="text-lg leading-tight font-bold">
				{t('core.sidebar.streakDays', { count: streak.count })}
			</p>
			<p class="text-base-content/60 mt-0.5 text-[11px] leading-snug">{statusText}</p>
		</div>
	</div>
</section>
