<script lang="ts">
	import { tick } from 'svelte';

	let {
		value = $bindable(''),
		id,
		name,
		placeholder,
		class: className = '',
		oninput,
		onkeydown
	}: {
		value?: string;
		id?: string;
		name?: string;
		placeholder?: string;
		class?: string;
		oninput?: (event: Event) => void;
		onkeydown?: (event: KeyboardEvent) => void;
	} = $props();

	let textarea = $state<HTMLTextAreaElement>();

	function autoGrow() {
		if (!textarea) return;
		textarea.style.height = 'auto';
		textarea.style.height = `${textarea.scrollHeight}px`;
	}

	// タイトルは単一テキスト。ペースト等で混入した改行は空白に置き換える
	function normalize(value: string) {
		return value.replace(/\r\n?|\n/g, ' ');
	}

	function handleInput(event: Event) {
		const el = event.currentTarget as HTMLTextAreaElement;
		const next = normalize(el.value);
		if (next !== el.value) {
			el.value = next;
		}
		value = next;
		autoGrow();
		oninput?.(event);
	}

	function handleKeydown(event: KeyboardEvent) {
		// Enterで改行を入れない（IME変換確定のEnterは通す）
		if (event.key === 'Enter' && !event.isComposing) {
			event.preventDefault();
		}
		onkeydown?.(event);
	}

	// 詳細ページは読み込み時にタイトルがまとめてセットされるため、値の変化に合わせて高さを再計算する
	$effect(() => {
		const currentValue = value;
		if (currentValue === undefined) return;
		void tick().then(autoGrow);
	});
</script>

<textarea
	bind:this={textarea}
	{id}
	{name}
	{placeholder}
	rows="1"
	{value}
	class="block resize-none overflow-hidden {className}"
	oninput={handleInput}
	onkeydown={handleKeydown}
></textarea>
