import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import { configDefaults } from 'vitest/config';

export default defineConfig({
	plugins: [tailwindcss(), sveltekit()],
	// prosemirror系が入れ子で重複インストールされると
	// "multiple versions of prosemirror-model were loaded" でTiptapが壊れるため、
	// バンドラ側で単一インスタンスに寄せる
	resolve: {
		dedupe: ['prosemirror-model', 'prosemirror-view', 'prosemirror-state', 'prosemirror-transform']
	},
	// @jsquash/avif が同梱するマルチスレッドWASMワーカー（avif_enc_mt.js）を
	// Rollupがiifeで出力しようとして失敗するため、ES形式に固定する
	worker: {
		format: 'es'
	},
	ssr: {
		// @cf-wasm/* は静的ESM .wasm import を持つ。バンドルに取り込まず
		// external（+ subpath まで）にしておくことで、wrangler の esbuild が
		// compiled-wasm として事前コンパイルできる（Workers はランタイムコンパイル禁止）。
		// subpath（/@cf-wasm/satori/workerd 等）も含める必要がある。
		// noExternal にも同じものを指定し、SvelteKit の SSR 解決で
		// Node が .wasm を直接 import しようとして layout_bg.js を探す事故を防ぐ。
		noExternal: [
			'@cf-wasm/resvg',
			'@cf-wasm/resvg/workerd',
			'@cf-wasm/satori',
			'@cf-wasm/satori/workerd'
		],
		external: [
			'nodemailer',
			'@cf-wasm/resvg',
			'@cf-wasm/resvg/workerd',
			'@cf-wasm/satori',
			'@cf-wasm/satori/workerd'
		]
	},
	build: {
		rollupOptions: {
			external: [
				'nodemailer',
				'@cf-wasm/resvg',
				'@cf-wasm/resvg/workerd',
				'@cf-wasm/satori',
				'@cf-wasm/satori/workerd'
			]
		}
	},
	server: {
		host: '0.0.0.0',
		port: 5173,
		cors: true,
		headers: {
			'Access-Control-Allow-Origin': '*'
		}
	},
	test: {
		include: [...configDefaults.include, 'tests/**/*.{test,spec}.{js,ts}'], // テストファイルのパターン
		exclude: [...configDefaults.exclude, 'e2e/**'], // e2eはPlaywright側で実行するため除外
		alias: {},
		setupFiles: ['./tests/setup-test-env.ts'] // テスト環境のセットアップファイルを指定
	}
});
