import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import ImportExportPage from '../../../src/routes/(app)/settings/import/+page.svelte';
import { load as exportRedirectLoad } from '../../../src/routes/(app)/settings/export/+page.server';

// 設定のインポート・エクスポートは /settings/import の1ページ・1タブに統合した。
// 旧URL /settings/export は統合ページへ301リダイレクトする。
describe('インポート・エクスポート統合ページ /settings/import', () => {
	it('エクスポートとインポートをセクション見出しで分けて1ページに表示する', () => {
		const html = render(ImportExportPage as never, { props: {} }).body;

		expect(html).toContain('インポート・エクスポート');
		expect(html).toContain('>エクスポート<');
		expect(html).toContain('>インポート<');
		// エクスポート形式（Sazanami / Obsidian）の2ボタン
		expect(html).toContain('Sazanami形式（JSON）');
		expect(html).toContain('Obsidian形式（Markdown ZIP）');
		// Sazanami形式の復元と Obsidian 形式のインポート
		expect(html).toContain('Sazanami形式インポート（復元・移行）');
		expect(html).toContain('Obsidianからインポート');
		expect(html).toContain('Cosenseからインポート');
		expect(html).toContain('Notionからインポート');
		expect(html).toContain('accept="application/json,.json"');
		expect(html).toContain('.zip,application/zip,application/x-zip-compressed');
		expect(html).toContain(
			'accept=".zip,.md,text/markdown,application/zip,application/x-zip-compressed"'
		);
	});

	it('旧URL /settings/export は /settings/import へ301リダイレクトする', () => {
		let thrown: unknown;
		try {
			exportRedirectLoad({} as never);
		} catch (e) {
			thrown = e;
		}

		expect(thrown).toMatchObject({ status: 301, location: '/settings/import' });
	});
});
