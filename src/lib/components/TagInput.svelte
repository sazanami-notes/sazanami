<script lang="ts">
	import { t } from '$lib/i18n/t.svelte';
	import {
		canCreateTag,
		getFilteredTagSuggestions,
		getPinnedTagCandidates,
		normalizeTagQuery
	} from '$lib/utils/tag-suggestions';

	/**
	 * タグ入力UI。
	 * - チップ表示 + 入力欄 + 既存タグのサジェスト
	 * - Enter / カンマ / スペースで確定、Backspace（空欄時）で最後を削除
	 * - 値の変更は onchange で親に渡す（保存は親の責任）
	 */
	let {
		tags = [],
		suggestions = [],
		pinnedTags = [],
		placeholder,
		disabled = false,
		onchange
	}: {
		tags?: string[];
		suggestions?: string[];
		pinnedTags?: string[];
		placeholder?: string;
		disabled?: boolean;
		onchange?: (next: string[]) => void;
	} = $props();

	let inputValue = $state('');
	let isFocused = $state(false);

	const trimmedInput = $derived(normalizeTagQuery(inputValue));

	// ピン留めタグは検索文字列に関係なく候補の先頭に常設する（付与済みは除外）
	const pinnedCandidates = $derived(getPinnedTagCandidates(pinnedTags, tags));

	const filtered = $derived(
		getFilteredTagSuggestions(suggestions, { tags, pinnedTags, query: trimmedInput })
	);

	const canCreate = $derived(canCreateTag(trimmedInput, { tags, suggestions, pinnedTags }));

	const showDropdown = $derived(
		isFocused && (pinnedCandidates.length > 0 || filtered.length > 0 || canCreate)
	);

	function commit(raw: string) {
		const name = raw.trim().replace(/^#+/, '').trim();
		inputValue = '';
		if (!name || name.length > 50) return;
		if (tags.includes(name)) return;
		onchange?.([...tags, name]);
	}

	function remove(name: string) {
		onchange?.(tags.filter((t) => t !== name));
	}

	function handleKeydown(event: KeyboardEvent) {
		// 日本語入力の変換確定Enterを拾わない
		if (event.isComposing) return;

		if (event.key === 'Enter' || event.key === ',' || event.key === '、') {
			event.preventDefault();
			commit(inputValue);
			return;
		}
		if (event.key === 'Backspace' && inputValue === '' && tags.length > 0) {
			event.preventDefault();
			remove(tags[tags.length - 1]);
		}
	}

	function handleBlur() {
		// 候補クリックで blur する場合があるので、確定は次のtickに回す
		setTimeout(() => {
			isFocused = false;
			if (inputValue.trim()) commit(inputValue);
		}, 120);
	}
</script>

<div class="flex flex-wrap items-center gap-1.5">
	{#each tags as tag (tag)}
		<span
			class="bg-base-200 text-base-content/80 inline-flex items-center gap-1 rounded-full py-0.5 pr-1 pl-2.5 text-xs"
		>
			<span class="opacity-50">#</span>{tag}
			<button
				type="button"
				class="hover:bg-base-300 rounded-full p-0.5 leading-none"
				aria-label={t('editor.tag.remove', { tag })}
				{disabled}
				onclick={() => remove(tag)}
			>
				<svg class="h-3 w-3" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
					<path
						d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z"
					/>
				</svg>
			</button>
		</span>
	{/each}

	<div class="relative">
		<input
			type="text"
			bind:value={inputValue}
			placeholder={placeholder ?? t('editor.tag.placeholder')}
			{disabled}
			class="input input-ghost input-xs w-28 focus:w-40"
			onkeydown={handleKeydown}
			onfocus={() => (isFocused = true)}
			onblur={handleBlur}
		/>

		{#if showDropdown}
			<ul
				class="menu bg-base-100 border-base-200 rounded-box absolute top-full left-0 z-30 mt-1 w-48 border p-1 text-left shadow-lg"
			>
				{#if pinnedCandidates.length > 0}
					<li class="menu-title text-left text-[10px] tracking-wide">
						{t('editor.tag.pinnedHeading')}
					</li>
					{#each pinnedCandidates as pinned (pinned)}
						<li>
							<button
								type="button"
								onclick={() => commit(pinned)}
								class="text-xs"
								data-tag-suggestion="pinned"
							>
								<svg
									class="text-primary h-3 w-3 shrink-0"
									viewBox="0 0 24 24"
									fill="currentColor"
									aria-hidden="true"
								>
									<path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
								</svg>
								<span class="min-w-0 flex-1 text-left">
									<span class="opacity-50">#</span>{pinned}
								</span>
							</button>
						</li>
					{/each}
				{/if}
				{#each filtered as suggestion (suggestion)}
					<li>
						<button
							type="button"
							onclick={() => commit(suggestion)}
							class="text-xs"
							data-tag-suggestion="filtered"
						>
							<span class="min-w-0 flex-1 text-left">
								<span class="opacity-50">#</span>{suggestion}
							</span>
						</button>
					</li>
				{/each}
				{#if canCreate}
					<li>
						<button type="button" onclick={() => commit(trimmedInput)} class="text-xs">
							{t('editor.tag.create', { name: trimmedInput })}
						</button>
					</li>
				{/if}
			</ul>
		{/if}
	</div>
</div>
