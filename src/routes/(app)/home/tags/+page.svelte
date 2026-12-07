<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let filter = $state('');
	let editingName = $state<string | null>(null);
	let editValue = $state('');
	let busy = $state(false);
	let message = $state('');
	let error = $state('');

	const tags = $derived(data.tags ?? []);
	const filtered = $derived(
		filter.trim() === ''
			? tags
			: tags.filter((t) => t.name.toLowerCase().includes(filter.trim().toLowerCase()))
	);
	const totalTags = $derived(tags.length);
	const totalLinks = $derived(tags.reduce((sum, t) => sum + t.count, 0));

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
			if (!res.ok) throw new Error(body.message || 'タグ名を変更できませんでした');
			message = body.merged
				? `「${from}」を「${to}」に統合しました`
				: `「${from}」を「${to}」に変更しました`;
			editingName = null;
			await invalidateAll();
		} catch (e) {
			error = e instanceof Error ? e.message : 'タグ名を変更できませんでした';
		} finally {
			busy = false;
		}
	}

	async function removeTag(name: string) {
		if (
			!confirm(`タグ「${name}」をノートから外します。よろしいですか？（ノート自体は消えません）`)
		) {
			return;
		}
		busy = true;
		error = '';
		message = '';
		try {
			const res = await fetch(`/api/tags?name=${encodeURIComponent(name)}`, { method: 'DELETE' });
			if (!res.ok) {
				const body = (await res.json().catch(() => ({}))) as { message?: string };
				throw new Error(body.message || 'タグを削除できませんでした');
			}
			message = `タグ「${name}」を削除しました`;
			await invalidateAll();
		} catch (e) {
			error = e instanceof Error ? e.message : 'タグを削除できませんでした';
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>タグ | Sazanami</title>
</svelte:head>

<div class="mx-auto max-w-3xl">
	<header class="mb-6">
		<h1 class="text-2xl font-bold">タグ</h1>
		<p class="mt-1 text-sm opacity-60">
			{totalTags}件のタグ / {totalLinks}件の紐付け。ノートを開いてタグを付けたり外したりできます。
		</p>
	</header>

	<div class="mb-4">
		<input
			type="search"
			bind:value={filter}
			placeholder="タグを絞り込む"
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
				{filter
					? '一致するタグがありません'
					: 'まだタグがありません。ノート詳細のタイトル下から追加できます。'}
			</p>
		</div>
	{:else}
		<ul class="divide-base-200 border-base-200 rounded-box divide-y border">
			{#each filtered as tag (tag.name)}
				<li class="flex items-center gap-3 px-4 py-3">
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
						<button class="btn btn-primary btn-xs" disabled={busy} onclick={saveRename}>保存</button
						>
						<button class="btn btn-ghost btn-xs" onclick={cancelEdit}>やめる</button>
					{:else}
						<a
							href={`/home/box?tag=${encodeURIComponent(tag.name)}`}
							class="min-w-0 flex-1 truncate text-sm hover:underline"
							title={`「${tag.name}」のノートを見る`}
						>
							<span class="opacity-40">#</span>{tag.name}
						</a>
						<span class="text-xs opacity-50">{tag.count}件</span>
						<button
							class="btn btn-ghost btn-xs"
							disabled={busy}
							onclick={() => startEdit(tag.name)}
						>
							名前変更
						</button>
						<button
							class="btn btn-ghost btn-xs text-error"
							disabled={busy}
							onclick={() => removeTag(tag.name)}
						>
							削除
						</button>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>
