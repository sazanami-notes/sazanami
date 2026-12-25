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

<div class="card bg-base-100 border-base-200/70 rounded-box mt-4 border shadow">
	<div class="card-body p-4">
		<div class="mb-2 flex flex-wrap items-center gap-2">
			<span class="badge badge-secondary badge-sm whitespace-nowrap"
				>📝 {t('note.context.badge')}</span
			>
			<span class="text-base-content/50 text-xs">{t('note.context.hint')}</span>
		</div>
		{#if context?.trim()}
			<div class="prose max-w-none text-sm break-words">
				<!-- eslint-disable-next-line svelte/no-at-html-tags -->
				{@html rendered}
			</div>
		{:else}
			<p class="text-base-content/50 text-sm">{t('note.context.empty')}</p>
		{/if}
	</div>
</div>
