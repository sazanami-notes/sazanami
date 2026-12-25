import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { createRawSnippet } from 'svelte';

vi.mock('$app/environment', () => ({
	browser: false,
	dev: false,
	building: false,
	version: ''
}));

import RootLayout from '../../../src/routes/+layout.svelte';

const children = createRawSnippet(() => ({
	render: () => '<p>本文</p>'
}));

function renderLayout(overrides: {
	locale?: string;
	font?: string | null;
	hasSettings?: boolean;
}): string {
	const settings =
		overrides.hasSettings === false
			? null
			: {
					themeMode: 'system',
					lightThemeId: 'sazanami-days',
					darkThemeId: 'sazanami-night',
					font: overrides.font ?? 'Noto Sans',
					blockHandleEnabled: true,
					broadcastMode: false
				};
	const data = {
		locale: overrides.locale ?? 'ja',
		session: null,
		user: null,
		settings,
		userThemes: []
	};
	return (() => {
		const rendered = render(RootLayout as never, { props: { data, children } as never });
		return `${rendered.head}${rendered.body}`;
	})();
}

describe('ルートレイアウトのフォント適用', () => {
	it('未設定は Noto Sans（全言語）で、全ファミリを1つの link で読み込む', () => {
		const html = renderLayout({ hasSettings: false });

		expect(html).toContain('fonts.googleapis.com');
		expect(html).toContain('family=Noto+Sans:wght@400..800');
		expect(html).toContain('family=Noto+Sans+JP:wght@400..800');
		expect(html).toContain('family=Noto+Sans+SC:wght@400..800');
		expect(html).toContain('family=Noto+Sans+TC:wght@400..800');
		expect(html).toContain('family=Noto+Sans+KR:wght@400..800');
		expect(html).toContain('family=Noto+Sans+Arabic:wght@400..800');
		expect(html).toContain('display=swap');
		expect(html).toContain(
			"'Noto Sans', 'Noto Sans JP', 'Noto Sans SC', 'Noto Sans TC', 'Noto Sans KR', 'Noto Sans Arabic', sans-serif"
		);
	});

	it('旧 Noto Sans JP の保存値も Noto Sans として読み込む', () => {
		const html = renderLayout({ font: 'Noto Sans JP' });
		expect(html).toContain('family=Noto+Sans+SC:wght@400..800');
		expect(html).toContain('family=Noto+Sans+Arabic:wght@400..800');
		expect(html).toContain("'Noto Sans', 'Noto Sans JP'");
	});

	it('UI 言語 zh-CN では Noto Sans SC を JP より優先する', () => {
		const html = renderLayout({ locale: 'zh-CN', font: 'Noto Sans' });
		expect(html).toContain(
			"'Noto Sans', 'Noto Sans SC', 'Noto Sans TC', 'Noto Sans JP', 'Noto Sans KR', 'Noto Sans Arabic', sans-serif"
		);
	});

	it('LINE Seed は LINE Seed JP を読み込み、スタック先頭に置く', () => {
		const html = renderLayout({ font: 'LINE Seed' });
		expect(html).toContain('family=LINE+Seed+JP:wght@400;700;800');
		expect(html).toContain('font-family:');
		expect(html).toContain("'LINE Seed JP', 'LINE Seed KR'");
	});

	it('LINE Seed + ko は LINE Seed KR を先頭にする', () => {
		const html = renderLayout({ font: 'LINE Seed', locale: 'ko' });
		expect(html).toContain("'LINE Seed KR', 'LINE Seed JP'");
	});

	it('廃止したシステムフォント等の旧値は Noto Sans に寄せる', () => {
		for (const font of ['sans-serif', 'serif', 'monospace']) {
			const html = renderLayout({ font });
			expect(html, font).toContain('fonts.googleapis.com');
			expect(html, font).not.toContain('font-family: serif !important');
			expect(html, font).not.toContain('font-family: monospace !important');
		}
	});
});
