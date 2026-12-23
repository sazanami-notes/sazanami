<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import type { PageData } from './$types';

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
		const list = (data.tags ?? []).map((t) => ({
			...t,
			pinned: pinOverrides[t.name] ?? Boolean(t.pinned)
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
				throw new Error(body.message || 'ピン留めを変更できませんでした');
			}
			await invalidateAll();
			const rest = { ...pinOverrides };
			delete rest[name];
			pinOverrides = rest;
			message = next
				? `「${name}」をピン留めしました（Boxのタグ絞り込みに出ます）`
				: `「${name}」のピン留めを解除しました`;
		} catch (e) {
			const rest = { ...pinOverrides };
			delete rest[name];
			pinOverrides = rest;
			error = e instanceof Error ? e.message : 'ピン留めを変更できませんでした';
		} finally {
			pinBusy = null;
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
			{totalTags}件のタグ / {totalLinks}件の紐付け。ノートを開いてタグを付けたり外したりできます。ピンを付けたタグだけがBoxのタグ絞り込みに出ます。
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
					<button
						class="btn btn-ghost btn-xs btn-square {tag.pinned
							? 'text-primary'
							: 'text-base-content/40'}"
						disabled={pinBusy === tag.name}
						aria-label={tag.pinned ? 'ピン留めを解除する' : 'ピン留めする'}
						aria-pressed={tag.pinned}
						title={tag.pinned
							? 'ピン留めを解除する（Boxのタグ絞り込みから外す）'
							: 'ピン留めする（Boxのタグ絞り込みに出す）'}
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
