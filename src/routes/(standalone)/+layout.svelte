<script lang="ts">
	// ランディング / ログイン / パスワード再設定など、アプリのナビを出さない画面の枠。
	// 以前はルートレイアウトの hideShell 分岐で同じ見た目を作っていた。
	let { children }: { children: import('svelte').Snippet } = $props();
</script>

<div class="bg-base-300 flex min-h-screen flex-col items-center">
	<div class="bg-base-100 relative flex h-[100dvh] w-full max-w-md flex-col shadow-xl">
		<main class="relative w-full flex-grow overflow-y-auto">
			{@render children()}
		</main>
	</div>
</div>
