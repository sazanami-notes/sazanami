<script lang="ts">
	// Layer 1: 人間が後から追記するコンテキスト（生メモ content とは分離・不変の原則）
	import { t } from '$lib/i18n/t.svelte';

	let { noteId, initialContext }: { noteId: string; initialContext: string | null } = $props();

	let contextText = $state(initialContext ?? '');
	let busy = $state(false);
	let saved = $state(false);

	async function save() {
		busy = true;
		try {
			const res = await fetch(`/api/notes/${noteId}`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ context: contextText })
			});
			if (!res.ok) throw new Error('Failed to save context');
			saved = true;
			setTimeout(() => (saved = false), 2000);
		} catch (e) {
			console.error('Context save error:', e);
			alert(t('note.context.saveFailed'));
		} finally {
			busy = false;
		}
	}
</script>

<div class="card bg-base-100 border-base-200/70 rounded-box mt-4 border shadow">
	<div class="card-body p-4">
		<div class="mb-2 flex flex-wrap items-center gap-2">
			<span class="badge badge-secondary badge-sm whitespace-nowrap"
				>🧠 {t('note.context.badge')}</span
			>
			<span class="text-base-content/50 text-xs">{t('note.context.hint')}</span>
		</div>
		<textarea
			class="textarea textarea-bordered w-full text-sm"
			rows={3}
			bind:value={contextText}
			placeholder={t('note.context.placeholder')}
		></textarea>
		<div class="card-actions justify-end">
			{#if saved}
				<span class="text-base-content/60 text-xs">{t('note.context.saved')}</span>
			{/if}
			<button class="btn btn-outline btn-sm" onclick={save} disabled={busy}>
				{busy ? t('note.context.saving') : t('note.context.save')}
			</button>
		</div>
	</div>
</div>
