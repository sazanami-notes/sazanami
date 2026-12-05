<script lang="ts">
	import { page } from '$app/state';
	import ReaderShell from '$lib/components/reader/ReaderShell.svelte';
	import type { ReaderAuthor } from '$lib/components/reader/types';

	// プロフィール（/[username]）と編集（/[username]/edit）の読者向けレイアウト。
	// 未ログインの読者にもアプリ共通シェル（サイドバー・検索・FAB）を見せない。
	let { children }: { children: import('svelte').Snippet } = $props();

	// どちらのルートの load も profile を返す。
	const author = $derived((page.data as { profile?: ReaderAuthor }).profile ?? null);
	// ログイン済みならアプリへ戻れるようにする（本人がプロフィールを見た時など）。
	const hasSession = $derived(Boolean((page.data as { session?: unknown }).session));
</script>

<ReaderShell {author} showAppLink={hasSession} maxWidthClass="max-w-5xl">
	{@render children()}
</ReaderShell>
