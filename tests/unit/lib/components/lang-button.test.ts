import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import LangButton from '$lib/components/LangButton.svelte';

// サイドバーの言語切替は「Lang」ボタン（/settings/language へのリンク）に置き換わった。
// ラベルは表示言語に関わらず「Lang」固定。
describe('LangButton', () => {
	it('言語切替ページへのリンクで、ラベルは「Lang」', () => {
		const html = render(LangButton, { props: {} }).body;

		expect(html).toContain('href="/settings/language"');
		expect(html).toContain('>Lang</span>');
		expect(html).toContain('data-testid="lang-link"');
		expect(html).toContain('aria-label="言語を切り替える"');
		expect(html).toContain('title="言語を切り替える"');
		// 展開時はアイコンを隠さない
		expect(html).not.toContain('lg:hidden');
	});

	it('折りたたみ時もラベルは「Lang」のまま（アイコンだけ lg 以上で隠す）', () => {
		const html = render(LangButton, { props: { collapsed: true } }).body;

		expect(html).toContain('href="/settings/language"');
		expect(html).toContain('>Lang</span>');
		expect(html).toContain('lg:justify-center lg:px-0');
		expect(html).toContain('lg:hidden');
	});
});
