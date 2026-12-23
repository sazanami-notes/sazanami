<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import type { PageData } from './$types';
	import { t } from '$lib/i18n/t.svelte';

	let { data }: { data: PageData } = $props();

	let filter = $state('');
	let editingName = $state<string | null>(null);
	let editValue = $state('');
	let busy = $state(false);
	let pinBusy = $state<string | null>(null);
	let message = $state('');
	let error = $state('');

	// ピンのアイコン（Heroicons の pin 相当）。outline は線画、solid は塗りつぶしで描く
	const PIN_PATH =
		'M8.25 3h7.5v1.5h-1.5v6.75l2.25 2.25v1.5h-3.75V21h-1.5v-6H7.5v-1.5l2.25-2.25V4.5h-1.5V3Z';

	// 楽観更新用の上書き（APIが成功したらデータ再取得に任せて消す）
	let pinOverrides = $state<Record<string, boolean>>({});

	const tags = $derived.by(() => {
		const list = (data.tags ?? []).map((tag) => ({
			...tag,
			pinned: pinOverrides[tag.name] ?? Boolean(tag.pinned)
		}));
		// ピン留めを先頭に、その中は件数降順
		return list.sort(
			(a, b) =>
				Number(b.pinned) - Number(a.pinned) || b.count - a.count || a.name.localeCompare(b.name)
		);
	});
	const filtered = $derived(
		filter.trim() === ''
			? tags
			: tags.filter((tag) => tag.name.toLowerCase().includes(filter.trim().toLowerCase()))
	);
	const totalTags = $derived(tags.length);
	const totalLinks = $derived(tags.reduce((sum, tag) => sum + tag.count, 0));

	function startEdit(name: string) {
		editingName = name;
		editValue = name;
		message = '';
		error = '';
	}

	function cancelEdit() {
		editingName = null;
		editValue = '';
	}

	async function saveRename() {
		if (!editingName) return;
		const from = editingName;
		const to = editValue.trim();
		if (!to || to === from) {
			cancelEdit();
			return;
		}
		busy = true;
		error = '';
		message = '';
		try {
			const res = await fetch('/api/tags', {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ from, to })
			});
			const body = (await res.json().catch(() => ({}))) as { message?: string; merged?: boolean };
			if (!res.ok) throw new Error(body.message || t('browse.tags.renameFailed'));
			message = body.merged
				? t('browse.tags.merged', { from, to })
				: t('browse.tags.renamed', { from, to });
			editingName = null;
			await invalidateAll();
		} catch (e) {
			error = e instanceof Error ? e.message : t('browse.tags.renameFailed');
		} finally {
			busy = false;
		}
	}

	async function togglePin(name: string, pinned: boolean) {
		if (pinBusy) return;
		const next = !pinned;
		pinBusy = name;
		message = '';
		error = '';
		// 楽観更新: 先にUIを切り替え、失敗したら元に戻す
		pinOverrides = { ...pinOverrides, [name]: next };
		try {
			const res = await fetch('/api/tags', {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ name, pinned: next })
			});
			if (!res.ok) {
				const body = (await res.json().catch(() => ({}))) as { message?: string };
				throw new Error(body.message || t('browse.tags.pinFailed'));
			}
			await invalidateAll();
			const rest = { ...pinOverrides };
			delete rest[name];
			pinOverrides = rest;
			message = next ? t('browse.tags.pinned', { name }) : t('browse.tags.unpinned', { name });
		} catch (e) {
			const rest = { ...pinOverrides };
			delete rest[name];
			pinOverrides = rest;
			error = e instanceof Error ? e.message : t('browse.tags.pinFailed');
		} finally {
			pinBusy = null;
		}
	}

	async function removeTag(name: string) {
		if (!confirm(t('browse.tags.deleteConfirm', { name }))) {
			return;
		}
		busy = true;
		error = '';
		message = '';
		try {
			const res = await fetch(`/api/tags?name=${encodeURIComponent(name)}`, { method: 'DELETE' });
			if (!res.ok) {
				const body = (await res.json().catch(() => ({}))) as { message?: string };
				throw new Error(body.message || t('browse.tags.deleteFailed'));
			}
			message = t('browse.tags.deleted', { name });
			await invalidateAll();
		} catch (e) {
			error = e instanceof Error ? e.message : t('browse.tags.deleteFailed');
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>{t('browse.tags.pageTitle')}</title>
</svelte:head>

<div class="mx-auto max-w-3xl">
	<header class="mb-6">
		<h1 class="text-2xl font-bold">{t('browse.tags.title')}</h1>
		<p class="mt-1 text-sm opacity-60">
			{t('browse.tags.summary', { tags: totalTags, links: totalLinks })}
		</p>
	</header>

	<div class="mb-4">
		<input
			type="search"
			bind:value={filter}
			placeholder={t('browse.tags.filterPlaceholder')}
			class="input input-bordered input-sm w-full"
		/>
	</div>

	{#if message}
		<div class="alert alert-success mb-4 py-2 text-sm">{message}</div>
	{/if}
	{#if error}
		<div class="alert alert-error mb-4 py-2 text-sm">{error}</div>
	{/if}

	{#if filtered.length === 0}
		<div class="border-base-200 rounded-box border p-8 text-center">
			<p class="text-sm opacity-60">
				{filter ? t('browse.tags.noMatch') : t('browse.tags.empty')}
			</p>
		</div>
	{:else}
		<ul class="divide-base-200 border-base-200 rounded-box divide-y border">
			{#each filtered as tag (tag.name)}
				<li class="flex items-center gap-3 px-4 py-3">
					<button
						class="btn btn-ghost btn-xs btn-square {tag.pinned
							? 'text-primary'
							: 'text-base-content/40'}"
						disabled={pinBusy === tag.name}
						aria-label={tag.pinned ? t('browse.tags.unpin') : t('browse.tags.pin')}
						aria-pressed={tag.pinned}
						title={tag.pinned ? t('browse.tags.unpinTitle') : t('browse.tags.pinTitle')}
						onclick={() => togglePin(tag.name, tag.pinned)}
					>
						{#if tag.pinned}
							<!-- solid: ピン済み -->
							<svg
								xmlns="http://www.w3.org/2000/svg"
								class="h-4 w-4"
								viewBox="0 0 24 24"
								fill="currentColor"
								aria-hidden="true"
							>
								<path d={PIN_PATH} />
							</svg>
						{:else}
							<!-- outline: 未ピン -->
							<svg
								xmlns="http://www.w3.org/2000/svg"
								class="h-4 w-4"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="1.5"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
							>
								<path d={PIN_PATH} />
							</svg>
						{/if}
					</button>
					{#if editingName === tag.name}
						<input
							type="text"
							bind:value={editValue}
							class="input input-bordered input-xs flex-1"
							autofocus
							onkeydown={(e) => {
								if (e.key === 'Enter') saveRename();
								if (e.key === 'Escape') cancelEdit();
							}}
						/>
						<button class="btn btn-primary btn-xs" disabled={busy} onclick={saveRename}
							>{t('browse.tags.save')}</button
						>
						<button class="btn btn-ghost btn-xs" onclick={cancelEdit}
							>{t('browse.tags.cancel')}</button
						>
					{:else}
						<a
							href={`/home/box?tag=${encodeURIComponent(tag.name)}`}
							class="min-w-0 flex-1 truncate text-sm hover:underline"
							title={t('browse.tags.viewNotes', { name: tag.name })}
						>
							<span class="opacity-40">#</span>{tag.name}
						</a>
						<span class="text-xs opacity-50">{t('browse.tags.count', { count: tag.count })}</span>
						<button
							class="btn btn-ghost btn-xs"
							disabled={busy}
							onclick={() => startEdit(tag.name)}
						>
							{t('browse.tags.rename')}
						</button>
						<button
							class="btn btn-ghost btn-xs text-error"
							disabled={busy}
							onclick={() => removeTag(tag.name)}
						>
							{t('browse.tags.delete')}
						</button>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>
