<script lang="ts">
	import 'katex/dist/katex.min.css';
	import '../app.css';
	import type { LayoutData } from './$types';
	import { browser } from '$app/environment';
	import { isDarkModeFor, resolveThemeName } from '$lib/utils/theme';
	import { themeColorsFromRecord, themeColorsToCssDeclarations } from '$lib/utils/theme-json';

	// ルートレイアウトは「テーマ・フォント・共通CSS」だけを持ち、画面の枠は各グループに任せる。
	// - (app)        … ログイン後のアプリ共通シェル（ヘッダー・ナビ・FAB）
	// - (standalone) … ランディング / ログイン / パスワード再設定の中央寄せ枠
	// - (reader)     … プロフィール /[username] の読者向けシェル（ReaderShell）
	// - /p/*         … 公開ノートの読者向けシェル（ReaderShell）
	let { data, children }: { data: LayoutData; children: import('svelte').Snippet } = $props();

	const themeMode = $derived(data.settings?.themeMode || 'system');
	const lightThemeId = $derived(data.settings?.lightThemeId || 'sazanami-days');
	const darkThemeId = $derived(data.settings?.darkThemeId || 'sazanami-night');
	const fontSetting = $derived(data.settings?.font || 'sans-serif');

	// NOTE: isDarkModeはSSR/CSRのhydration mismatchを防ぐため、
	// 初期値はfalse（SSRと一致）にして、マウント後に実際の値に更新する。
	let isDarkMode = $state(false);

	$effect(() => {
		if (!browser) return;
		isDarkMode = isDarkModeFor(
			themeMode,
			window.matchMedia('(prefers-color-scheme: dark)').matches
		);
	});

	const themeInfo = $derived.by(() => {
		const { name, customThemeId } = resolveThemeName(isDarkMode, lightThemeId, darkThemeId);
		const custom = customThemeId ? data.userThemes.find((t) => t.id === customThemeId) || null : null;
		return { name, custom };
	});

	// カスタムテーマの色は検証済みの値だけをCSS変数へ展開する（旧5色カラムのみのテーマも読める）
	const customCssDeclarations = $derived.by(() => {
		if (!themeInfo.custom) return '';
		return themeColorsToCssDeclarations(themeColorsFromRecord(themeInfo.custom), true);
	});

	$effect(() => {
		if (!browser) return;
		document.documentElement.setAttribute('data-theme', themeInfo.name);
	});

	// <html lang> を表示言語に合わせる（読み上げ・翻訳・組版のため）
	$effect(() => {
		if (!browser) return;
		document.documentElement.lang = data.locale ?? 'ja';
	});

	// 画像が読めないときは壊れた画像アイコンを出さず、要素ごと隠す
	// （外部URLの死んだリンクが多く、コンソールが404で埋まるのを緩和する）
	$effect(() => {
		if (!browser) return;
		const onError = (event: Event) => {
			const el = event.target;
			if (!(el instanceof HTMLImageElement)) return;
			el.classList.add('md-image-broken');
			el.setAttribute('data-broken', '1');
		};
		window.addEventListener('error', onError, true);
		return () => window.removeEventListener('error', onError, true);
	});
</script>

<svelte:head>
	{#if fontSetting === 'Noto Sans JP'}
		<link rel="preconnect" href="https://fonts.googleapis.com" />
		<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
		<link
			href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@100..900&display=swap"
			rel="stylesheet"
		/>
		<style>
			:root {
				font-family: 'Noto Sans JP', sans-serif !important;
			}
		</style>
	{:else if fontSetting === 'serif'}
		<style>
			:root {
				font-family: serif !important;
			}
		</style>
	{:else if fontSetting === 'monospace'}
		<style>
			:root {
				font-family: monospace !important;
			}
		</style>
	{/if}
</svelte:head>

<div
	class="bg-base-100 text-base-content min-h-[100dvh]"
	style={customCssDeclarations || undefined}
>
	{@render children()}
</div>
