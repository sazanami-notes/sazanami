/**
 * タイトル入りのOGP画像を Workers 上で生成する（@cf-wasm/satori → @cf-wasm/resvg）。
 *
 * - 両パッケージとも WASM を静的ESM import する（wrangler がデプロイ時に
 *   compiled-wasm として事前コンパイルする）。バイト列を fetch して
 *   WebAssembly.instantiate する方式は Workers で禁止されている
 *   （実測: 2026-12-17 dev で CompileError / 522 を確認後に方式変更）。
 * - import は動的 import() にする。静的 import だと SvelteKit のビルド時解析が
 *   Node で .wasm を直接読み込み layout_bg.js を探して落ちる
 *   （実測: 2026-12-17 ビルドで ERR_MODULE_NOT_FOUND）。動的にすれば
 *   ビルド時は解決せず、実行時（workerd）のみ読み込まれる。
 * - フォントは ASSETS バインディング経由で読む。`fetch('/_app/...')` は
 *   同一Workerへ戻ってこず522になるため使わない。
 * - Resvg は async 初期化（Resvg.async）を使い、free() でメモリを解放する。
 * - 生成はCPU集約的なので、呼び出し側でHTTPキャッシュ（Cache-Control）を付けること。
 *   同じノートを何度も生成しないのが前提。
 */

import fontJa700Url from '@fontsource/noto-sans-jp/files/noto-sans-jp-japanese-700-normal.woff?url';
import fontLa700Url from '@fontsource/noto-sans-jp/files/noto-sans-jp-latin-700-normal.woff?url';
import fontJa400Url from '@fontsource/noto-sans-jp/files/noto-sans-jp-japanese-400-normal.woff?url';
import fontLa400Url from '@fontsource/noto-sans-jp/files/noto-sans-jp-latin-400-normal.woff?url';

import {
	buildOgImageElement,
	OGP_IMAGE_HEIGHT,
	OGP_IMAGE_WIDTH,
	type OgImageInput
} from '$lib/utils/og-image-layout';

/** Workers Assets バインディングの最小限の型（platform.env.ASSETS） */
export interface AssetsBinding {
	fetch(input: string | URL | Request): Promise<Response>;
}

async function loadAssetBuffer(
	assets: AssetsBinding | undefined,
	assetUrl: string,
	origin: string
): Promise<ArrayBuffer> {
	if (assets) {
		// Vite の ?url は相対パス（/_app/...）。ASSETS バインディングには
		// 絶対URLで渡す（公式サンプルと同じ形）。
		const url = new URL(assetUrl, origin.endsWith('/') ? origin : `${origin}/`);
		const res = await assets.fetch(url.toString());
		if (!res.ok) throw new Error(`asset fetch failed: ${url.pathname} (${res.status})`);
		return res.arrayBuffer();
	}
	// ローカル（プラットフォーム無し）: 絶対URLで fetch する
	const url = new URL(assetUrl, origin.endsWith('/') ? origin : `${origin}/`);
	const res = await fetch(url.toString());
	if (!res.ok) throw new Error(`asset fetch failed: ${url.pathname} (${res.status})`);
	return res.arrayBuffer();
}

/** バンドル同梱フォント（woff の URL 文字列を ArrayBuffer 化する） */
async function loadFonts(assets: AssetsBinding | undefined, origin: string) {
	const [ja700, la700, ja400, la400] = await Promise.all([
		loadAssetBuffer(assets, fontJa700Url, origin),
		loadAssetBuffer(assets, fontLa700Url, origin),
		loadAssetBuffer(assets, fontJa400Url, origin),
		loadAssetBuffer(assets, fontLa400Url, origin)
	]);
	return [
		{ name: 'Noto Sans JP', data: ja700, weight: 700 as const, style: 'normal' as const },
		{ name: 'Noto Sans JP', data: la700, weight: 700 as const, style: 'normal' as const },
		{ name: 'Noto Sans JP', data: ja400, weight: 400 as const, style: 'normal' as const },
		{ name: 'Noto Sans JP', data: la400, weight: 400 as const, style: 'normal' as const }
	];
}

/**
 * タイトル入りのOGP画像PNGを生成する。
 * assets は platform.env.ASSETS（無い環境では fetch フォールバック）。
 */
export async function generateOgImage(
	input: OgImageInput,
	origin: string,
	assets?: AssetsBinding
): Promise<Uint8Array> {
	const fonts = await loadFonts(assets, origin);
	const element = buildOgImageElement(input);
	// 動的import: ビルド時に Node が .wasm を読みに行くのを防ぐ（上記コメント参照）。
	const satoriMod = await import('@cf-wasm/satori/workerd');
	const satori = satoriMod.default ?? satoriMod.satori;
	const svg = await satori(element as never, {
		width: OGP_IMAGE_WIDTH,
		height: OGP_IMAGE_HEIGHT,
		fonts
	});
	const { Resvg } = await import('@cf-wasm/resvg/workerd');
	const resvg = await Resvg.async(svg, {
		fitTo: { mode: 'width', value: OGP_IMAGE_WIDTH }
	});
	try {
		const rendered = resvg.render();
		try {
			return rendered.asPng();
		} finally {
			rendered.free();
		}
	} finally {
		resvg.free();
	}
}
