<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import type { Note } from '$lib/types';
	import LazyTiptapEditor from '$lib/components/LazyTiptapEditor.svelte';

	let { oncreated }: { oncreated?: (note: Note) => void } = $props();

	let text = $state('');
	let busy = $state(false);

	/**
	 * エディタのMarkdownは末尾に改行を含むため、送信前に末尾の空白だけ落とす。
	 * trim() で先頭のインデントまで落とすとコードブロックが壊れるため、前後の空行だけを落とす。
	 */
	function normalizeInput(value: string) {
		return value.replace(/\r\n/g, '\n').replace(/^\n+/, '').replace(/\s+$/, '');
	}

	async function submit() {
		const value = normalizeInput(text);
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
				text = '';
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
			<span class="badge badge-neutral badge-sm">✍️ クイックキャプチャ</span>
			<span class="text-xs opacity-50">Markdown可</span>
		</div>
		<LazyTiptapEditor
			bind:content={text}
			placeholder="今の考えを書く…（**太字**、# 見出し、- リスト、`code`、[リンク](URL)）"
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
				{busy ? '保存中...' : '保存'}
			</button>
		</div>
	</div>
</div>
