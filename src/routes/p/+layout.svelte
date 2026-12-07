<script lang="ts">
	import { page } from '$app/state';
	import ReaderShell from '$lib/components/reader/ReaderShell.svelte';
	import type { ReaderAuthor } from '$lib/components/reader/types';

	// 公開ノート（/p/*）の読者向けレイアウト。
	// 枠は ReaderShell に共通化し、ここでは著者とアプリ導線だけを決める。
	let { children }: { children: import('svelte').Snippet } = $props();

	// 著者情報はページの load が返す（このレイアウト配下は /p/[id] のみ）。
	const author = $derived((page.data as { author?: ReaderAuthor }).author ?? null);
	// ログイン済みならアプリへ戻れるようにする。
	const hasSession = $derived(Boolean((page.data as { session?: unknown }).session));
</script>

<ReaderShell {author} showAppLink={hasSession}>
	{@render children()}
</ReaderShell>
