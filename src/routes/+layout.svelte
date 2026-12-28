<script lang="ts">
	import 'katex/dist/katex.min.css';
	import '../app.css';
	import type { LayoutData } from './$types';
	import { browser } from '$app/environment';
	import { isDarkModeFor, resolveThemeName } from '$lib/utils/theme';
	import { themeColorsFromRecord, themeColorsToCssDeclarations } from '$lib/utils/theme-json';
	import {
		LINESEED_GOOGLE_FONTS_URL,
		NOTO_GOOGLE_FONTS_URL,
		fontStack,
		normalizeFontSetting
	} from '$lib/utils/font';

	// ルートレイアウトは「テーマ・フォント・共通CSS」だけを持ち、画面の枠は各グループに任せる。
	// - (app)        … ログイン後のアプリ共通シェル（ヘッダー・ナビ・FAB）
	// - (standalone) … ランディング / ログイン / パスワード再設定の中央寄せ枠
	// - (reader)     … プロフィール /[username] の読者向けシェル（ReaderShell）
	// - (docs)       … 公開ドキュメント /docs のヘッダーだけの幅広シェル（ログイン不要）
	// - /p/*         … 公開ノートの読者向けシェル（ReaderShell）
	let { data, children }: { data: LayoutData; children: import('svelte').Snippet } = $props();

	const themeMode = $derived(data.settings?.themeMode || 'system');
	const lightThemeId = $derived(data.settings?.lightThemeId || 'sazanami-days');
	const darkThemeId = $derived(data.settings?.darkThemeId || 'sazanami-night');
	const fontSetting = $derived(normalizeFontSetting(data.settings?.font));
	const stack = $derived(fontStack(fontSetting, data.locale));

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

	// フォントはルートのラッパー div に直接指定する（:root 相当。全画面がこの div の内側）。
	// <svelte:head> 内の <style> は式展開されないため、SSR でも効く inline style で渡す。
	const rootStyle = $derived.by(() => {
		const declarations: string[] = [`font-family: ${stack} !important;`];
		if (customCssDeclarations) declarations.push(customCssDeclarations);
		return declarations.join('\n') || undefined;
	});

	$effect(() => {
		if (!browser) return;
		document.documentElement.setAttribute('data-theme', themeInfo.name);
	});

	// <html lang> を表示言語に合わせる（読み上げ・翻訳・組版のため）。
	// SSR の初期値は hooks.server.ts がロケールに合わせて書き換え、
	// クライアント側の言語切替（invalidateAll）にはこの $effect で追従する。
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
	{#if data.canonicalUrl}
		<link rel="canonical" href={data.canonicalUrl} />
	{/if}
	<link rel="preconnect" href="https://fonts.googleapis.com" />
	<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
	<link href={NOTO_GOOGLE_FONTS_URL} rel="stylesheet" />
	{#if fontSetting === 'LINE Seed'}
		<link href={LINESEED_GOOGLE_FONTS_URL} rel="stylesheet" />
	{/if}
</svelte:head>

<div class="bg-base-100 text-base-content min-h-[100dvh]" style={rootStyle}>
	{@render children()}
</div>
