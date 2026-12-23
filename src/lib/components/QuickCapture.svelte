<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import type { Note } from '$lib/types';
	import LazyTiptapEditor from '$lib/components/LazyTiptapEditor.svelte';
	import { normalizeQuickCaptureInput, quickCaptureTextAfterSave } from '$lib/utils/quick-capture';
	import { t } from '$lib/i18n/t.svelte';

	let { oncreated }: { oncreated?: (note: Note) => void } = $props();

	let text = $state('');
	let busy = $state(false);

	async function submit() {
		const value = normalizeQuickCaptureInput(text);
		if (!value || busy) return;
		busy = true;
		try {
			const res = await fetch('/api/notes', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ content: value })
			});
			if (res.ok) {
				const note = (await res.json()) as Note;
				// 保存成功時だけ入力欄を空にする（失敗時は残して再送できるようにする）
				text = quickCaptureTextAfterSave(text, true);
				// 親へ即時反映（楽観的更新）
				oncreated?.(note);
				// 一覧の再取得は裏で実行（体感をブロックしない）
				invalidateAll().catch(() => {});
			}
		} catch (e) {
			console.error('Quick capture error:', e);
		} finally {
			busy = false;
		}
	}
</script>

<div class="card bg-base-200 shadow-sm">
	<div class="card-body p-4">
		<div class="mb-1 flex items-center gap-2">
			<span class="badge badge-neutral badge-sm">{t('home.quickCapture.label')}</span>
			<span class="text-xs opacity-50">{t('home.quickCapture.markdownOk')}</span>
		</div>
		<LazyTiptapEditor
			bind:content={text}
			placeholder={t('home.quickCapture.placeholder')}
			minHeightClass="min-h-[72px]"
			disabled={busy}
			onsubmit={submit}
		/>
		<div class="mt-2 flex justify-end">
			<button
				type="button"
				class="btn btn-primary btn-sm"
				onclick={submit}
				disabled={busy || !text.trim()}
			>
				{busy ? t('home.quickCapture.saving') : t('home.quickCapture.save')}
			</button>
		</div>
	</div>
</div>
