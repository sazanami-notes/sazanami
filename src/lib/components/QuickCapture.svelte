<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { tick } from 'svelte';
	import type { Note } from '$lib/types';

	let { oncreated }: { oncreated?: (note: Note) => void } = $props();

	let text = $state('');
	let busy = $state(false);
	let textarea = $state<HTMLTextAreaElement>();

	function autoGrow() {
		if (!textarea) return;
		textarea.style.height = 'auto';
		textarea.style.height = `${textarea.scrollHeight}px`;
	}

	/**
	 * 入力はそのまま（Markdownのまま）保存する。
	 * trim() で先頭のインデントまで落とすとコードブロックが壊れるため、
	 * 前後の空行だけを落とす。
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
				tick().then(autoGrow);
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

	function handleKeydown(e: KeyboardEvent) {
		// Enterで保存、Shift+Enterで改行（Markdownの見出し・リストを書けるように）
		if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
			e.preventDefault();
			submit();
		}
	}
</script>

<div class="card bg-base-200 shadow-sm">
	<div class="card-body p-4">
		<div class="mb-1 flex items-center gap-2">
			<span class="badge badge-neutral badge-sm">✍️ クイックキャプチャ</span>
			<span class="text-xs opacity-50">Markdown可・Enterで保存 / Shift+Enterで改行</span>
		</div>
		<textarea
			bind:this={textarea}
			class="textarea textarea-bordered w-full resize-none text-sm leading-relaxed"
			rows="1"
			placeholder="今の考えを書く…（**太字**、# 見出し、- リスト、`code`、[リンク](URL)）"
			bind:value={text}
			oninput={autoGrow}
			onkeydown={handleKeydown}
			disabled={busy}
		></textarea>
	</div>
</div>
