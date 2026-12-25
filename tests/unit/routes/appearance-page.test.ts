import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import AppearancePage from '../../../src/routes/(app)/settings/appearance/+page.svelte';

// 外観設定 /settings/appearance の SSR 出力を検証する。
// 表示言語の切替は設定の「言語」タブ（/settings/language）へ移したので、外観設定には出さない。
const settings = {
	themeMode: 'system',
	lightThemeId: 'sazanami-days',
	darkThemeId: 'sazanami-night',
	font: 'sans-serif',
	blockHandleEnabled: true,
	broadcastMode: false
};

function ssr() {
	return render(AppearancePage as never, {
		props: { data: { settings, userThemes: [] }, form: null } as never
	});
}

describe('外観設定 /settings/appearance', () => {
	it('表示言語の切替UI（LocaleSwitcher・見出し）を出さない', () => {
		const html = ssr().body;

		expect(html).toContain('外観設定 (Appearance)');
		expect(html).not.toContain('data-testid="locale-switcher"');
		expect(html).not.toContain('表示言語 / Language');
		expect(html).not.toContain('>Language<');
	});

	it('表示設定のセクションは残る', () => {
		const html = ssr().body;

		expect(html).toContain('表示設定');
		expect(html).toContain('テーマモードの切り替え');
		expect(html).toContain('配信モード');
	});
});
