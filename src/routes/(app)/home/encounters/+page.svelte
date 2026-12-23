<script lang="ts">
	import EncounterCard from '$lib/components/EncounterCard.svelte';
	import type { EncounterNote } from '$lib/components/EncounterCard.svelte';
	import { t } from '$lib/i18n/t.svelte';

	let { data }: { data: { encounter: EncounterNote | null } } = $props();
</script>

<div class="container mx-auto px-4 pt-8 pb-24 lg:pb-8">
	<div class="mx-auto max-w-2xl">
		<h1 class="mb-4 text-2xl font-bold">🔮 {t('browse.encounters.title')}</h1>
		<p class="mb-4 text-sm opacity-60">
			{t('browse.encounters.description')}
		</p>
		<EncounterCard initial={data.encounter} />
	</div>
</div>
