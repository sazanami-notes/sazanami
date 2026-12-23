<script lang="ts">
	import type { Component } from 'svelte';
	import { t } from '$lib/i18n/t.svelte';

	type EditorChange = { markdown: string; html: string; doc: string };

	type EditorProps = {
		content?: string;
		doc?: string | null;
		editable?: boolean;
		placeholder?: string;
		showBlockHandle?: boolean;
		minHeightClass?: string;
		autofocus?: boolean;
		onsubmit?: () => void;
		onchange?: (event: EditorChange) => void;
	};

	type Props = EditorProps & {
		disabled?: boolean;
		hint?: string;
	};

	let {
		content = $bindable(''),
		doc = null,
		editable = true,
		placeholder,
		showBlockHandle = true,
		minHeightClass = 'min-h-[96px]',
		autofocus = true,
		onsubmit,
		onchange,
		disabled = false,
		hint
	}: Props = $props();

	// 未指定時は現在ロケールの既定文言を使う（言語切替に追従させるため $derived）
	const resolvedPlaceholder = $derived(placeholder ?? t('core.lazyEditor.placeholder'));
	const resolvedHint = $derived(hint ?? t('core.lazyEditor.hint'));

	// 初期表示は素のtextareaのまま（軽量）。クリック/フォーカス時にTiptapEditorを動的importする
	let EditorComponent = $state<Component<EditorProps, Record<string, unknown>, ''> | null>(null);
	let loading = false;

	async function loadEditor() {
		if (EditorComponent || loading) return;
		loading = true;
		try {
			const mod = await import('./TiptapEditor.svelte');
			EditorComponent = mod.default;
		} catch (error) {
			console.error('Failed to load editor:', error);
		} finally {
			loading = false;
		}
	}

	function handleChange(event: EditorChange) {
		content = event.markdown;
		onchange?.(event);
	}

	function handleTextareaKeydown(event: KeyboardEvent) {
		if (
			onsubmit &&
			!event.isComposing &&
			(event.ctrlKey || event.metaKey) &&
			!event.shiftKey &&
			!event.altKey &&
			event.key === 'Enter'
		) {
			event.preventDefault();
			onsubmit();
		}
	}
</script>

{#if EditorComponent}
	<EditorComponent
		{content}
		{doc}
		editable={editable && !disabled}
		placeholder={resolvedPlaceholder}
		{showBlockHandle}
		{minHeightClass}
		{autofocus}
		{onsubmit}
		onchange={handleChange}
	/>
{:else}
	<textarea
		class="textarea textarea-bordered bg-base-100 w-full resize-none text-sm leading-relaxed"
		rows="2"
		placeholder={resolvedPlaceholder}
		bind:value={content}
		{disabled}
		onfocus={() => void loadEditor()}
		onclick={() => void loadEditor()}
		onkeydown={handleTextareaKeydown}
	></textarea>
{/if}

{#if resolvedHint}
	<p class="text-base-content/50 mt-1 text-[11px]">{resolvedHint}</p>
{/if}
