import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import LocaleSwitcher from '$lib/components/LocaleSwitcher.svelte';

// 折りたたみ時は lg 以上でのみ短いラベル（あ / EN）に切り替わり、モバイルでは従来の全文ラベルのまま。
describe('LocaleSwitcher', () => {
	it('折りたたみ時は短いラベルを lg 以上でのみ表示し、全文ラベルは lg 未満に残す', () => {
		const html = render(LocaleSwitcher, { props: { collapsed: true } }).body;

		expect(html).toContain('aria-label="表示言語"');
		expect(html).toContain('title="日本語"');
		expect(html).toContain('title="English"');
		expect(html).toContain('class="lg:hidden">日本語</span>');
		expect(html).toContain('class="lg:hidden">English</span>');
		expect(html).toContain('class="hidden lg:inline" aria-hidden="true">あ</span>');
		expect(html).toContain('class="hidden lg:inline" aria-hidden="true">EN</span>');
	});

	it('通常時は短いラベルを出さず全文ラベルのまま', () => {
		const html = render(LocaleSwitcher, { props: {} }).body;

		expect(html).toContain('<span>日本語</span>');
		expect(html).toContain('<span>English</span>');
		expect(html).not.toContain('hidden lg:inline');
	});
});
