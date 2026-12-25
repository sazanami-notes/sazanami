import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import type { Component } from 'svelte';
import LanguagePage from '../../../src/routes/(app)/settings/language/+page.svelte';

// 言語切替メニュー /settings/language の SSR 出力を検証する。
// 切替の挙動（setLocale → 元の画面へ戻る）は tests/unit/i18n-switch.test.ts で検証する。
const Page = LanguagePage as unknown as Component<Record<string, never>>;

function ssr() {
	return render(Page, { props: {} });
}

describe('言語切替ページ /settings/language', () => {
	it('全6言語（日本語 / English / 한국어 / 繁體中文 / 简体中文 / Español）を並べる', () => {
		const html = ssr().body;

		const locales = [...html.matchAll(/data-locale="([^"]+)"/g)].map((m) => m[1]);
		expect(locales).toEqual(['ja', 'en', 'ko', 'zh-TW', 'zh-CN', 'es']);

		for (const name of ['日本語', 'English', '한국어', '繁體中文', '简体中文', 'Español']) {
			expect(html).toContain(name);
		}
		// 英語名の補助ラベルも出す（宣伝用）
		for (const name of [
			'Japanese',
			'Korean',
			'Traditional Chinese',
			'Simplified Chinese',
			'Spanish'
		]) {
			expect(html).toContain(name);
		}
	});

	it('現在の言語に aria-pressed と「使用中」バッジを付ける', () => {
		const html = ssr().body;

		expect(html).toMatch(
			/data-locale="ja"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-locale="ja"/
		);
		expect(html).toMatch(
			/data-locale="ko"[^>]*aria-pressed="false"|aria-pressed="false"[^>]*data-locale="ko"/
		);
		expect(html).toContain('使用中');
	});

	it('切替ボタンは button 要素で、各言語の aria-label を持つ', () => {
		const html = ssr().body;

		expect(html).toContain('aria-label="한국어 に切り替える"');
		expect(html).toContain('aria-label="Español に切り替える"');
		expect(html).toContain('type="button"');
		expect(html).toContain('lang="zh-TW"');
	});

	it('タイトルと説明を出す', () => {
		const { head, body } = ssr();

		expect(head).toContain('<title>言語 - Sazanami</title>');
		expect(body).toContain('表示に使う言語を選んでください。選択はすぐに反映されます。');
	});
});
