<script lang="ts">
	// Layer 1: AIメモ（Markdownをそのまま保存・表示する読み取り専用領域。編集はAPI / MCPから）
	import { t } from '$lib/i18n/t.svelte';
	import { renderNoteHtml } from '$lib/utils/markdown-renderer';

	let {
		context,
		resolvedLinks
	}: {
		context: string | null;
		resolvedLinks?: string | Record<string, string> | null;
	} = $props();

	const rendered = $derived(context?.trim() ? renderNoteHtml(context, resolvedLinks).html : '');
</script>

<section class="mt-8">
	<div class="mb-2 flex flex-wrap items-center gap-2">
		<h2 class="text-base-content/60 flex items-center gap-1.5 text-sm font-bold">
			📝 {t('note.context.badge')}
		</h2>
		<span class="text-base-content/40 text-xs">{t('note.context.hint')}</span>
	</div>
	<div class="bg-base-300/40 rounded-lg p-4">
		{#if context?.trim()}
			<div class="prose max-w-none text-sm break-words">
				<!-- eslint-disable-next-line svelte/no-at-html-tags -->
				{@html rendered}
			</div>
		{:else}
			<p class="text-base-content/50 text-sm">{t('note.context.empty')}</p>
		{/if}
	</div>
</section>
