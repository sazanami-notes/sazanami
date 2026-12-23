import { describe, expect, it } from 'vitest';

import { renderNoteHtml } from '$lib/utils/markdown-renderer';

describe('ブックマークカード（一覧・タイムラインのMarkdownレンダリング）', () => {
	it('URL単独段落のリンクはカードにする', () => {
		const { html } = renderNoteHtml('[タイトル](https://example.com/article)');

		expect(html).toContain('md-bookmark-card');
		expect(html).toContain('href="https://example.com/article"');
		expect(html).toContain('タイトル');
		// 本文はMarkdownのまま（保存内容を変えない）
		expect(html).not.toContain('<p><a');
	});

	it('裸のURLだけの段落もカードにする', () => {
		const { html } = renderNoteHtml('https://example.com/article');

		expect(html).toContain('md-bookmark-card');
		expect(html).toContain('example.com');
	});

	it('文中に混ざったリンクは通常の <a> のまま', () => {
		const { html } = renderNoteHtml('詳しくは [こちら](https://example.com/article) を参照。');

		expect(html).not.toContain('md-bookmark-card');
		expect(html).toContain('<a href="https://example.com/article">こちら</a>');
	});

	it('カードが複数あってもそれぞれ描画する', () => {
		const { html } = renderNoteHtml(
			'[A](https://example.com/a)\n\n本文\n\n[B](https://example.com/b)'
		);

		expect(html.match(/md-bookmark-card__title/g)).toHaveLength(2);
		expect(html).toContain('href="https://example.com/b"');
	});

	it('javascript: のリンクはカードにしない', () => {
		const { html } = renderNoteHtml('[危険](javascript:alert(1))');

		expect(html).not.toContain('md-bookmark-card');
		expect(html).not.toContain('javascript:alert(1)');
	});

	it('カードのマークアップはサニタイズで壊れない（属性が残る）', () => {
		const { html } = renderNoteHtml('[タイトル](https://example.com/a)');

		expect(html).toContain('data-bookmark-card');
		expect(html).toContain('target="_blank"');
		expect(html).toContain('rel="noopener noreferrer"');
		expect(html).toContain('class="md-bookmark-card');
	});
});
