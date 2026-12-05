import { describe, it, expect } from 'vitest';
import { renderNoteHtml, isHtmlNoteContent } from '$lib/utils/markdown-renderer';

describe('renderNoteHtml', () => {
	it('renders inline markdown typed into quick capture', () => {
		const { html, isHtml } = renderNoteHtml('**太字** と *斜体* と `code`');
		expect(isHtml).toBe(false);
		expect(html).toContain('<strong>太字</strong>');
		expect(html).toContain('<em>斜体</em>');
		expect(html).toContain('<code>code</code>');
	});

	it('renders headings and lists', () => {
		const { html } = renderNoteHtml('# 見出し\n\n- りんご\n- みかん');
		expect(html).toContain('<h1>見出し</h1>');
		expect(html).toContain('<ul>');
		expect(html).toContain('<li>');
		expect(html).not.toContain('- りんご');
	});

	it('renders links', () => {
		const { html } = renderNoteHtml('[リンク](https://example.com)');
		expect(html).toContain('<a href="https://example.com">リンク</a>');
	});

	it('keeps markdown working next to wiki links', () => {
		const { html, isHtml } = renderNoteHtml('**太字** と [[ノート]]', undefined);
		expect(isHtml).toBe(false);
		expect(html).toContain('<strong>太字</strong>');
		expect(html).toContain('wiki-link-unresolved');
	});

	it('resolves wiki links when a link map is given', () => {
		const { html } = renderNoteHtml('[[メモ]]', { メモ: 'note-id-1' });
		expect(html).toContain('href="/home/note/note-id-1"');
	});

	it('keeps note embeds working', () => {
		const { html } = renderNoteHtml('![[別のノート]]');
		expect(html).toContain('note-embed:');
		expect(html).toContain('埋め込み');
	});

	it('keeps image embeds as a chip', () => {
		const { html } = renderNoteHtml('![[photo.png]]');
		expect(html).toContain('🖼');
		expect(html).toContain('photo.png');
	});

	it('sanitizes script tags and event handlers', () => {
		const { html } = renderNoteHtml('**太字**\n\n<script>alert(1)</script>');
		expect(html).toContain('<strong>太字</strong>');
		expect(html).not.toContain('<script');
		expect(html).not.toContain('alert(1)');
	});

	it('sanitizes javascript: links and inline handlers', () => {
		const { html } = renderNoteHtml('[x](javascript:alert(1)) <img src=x onerror="alert(1)">');
		expect(html).not.toContain('javascript:');
		expect(html).not.toContain('onerror');
	});

	it('does not re-parse Tiptap HTML as markdown', () => {
		const source = '<p><strong>HTML</strong> と **そのまま**</p>';
		const { html, isHtml } = renderNoteHtml(source);
		expect(isHtml).toBe(true);
		expect(html).toContain('<strong>HTML</strong>');
		expect(html).toContain('**そのまま**');
	});
});

describe('isHtmlNoteContent', () => {
	it('detects Tiptap HTML', () => {
		expect(isHtmlNoteContent('<p>本文</p>')).toBe(true);
		expect(isHtmlNoteContent('<h2>見出し</h2>')).toBe(true);
		expect(isHtmlNoteContent('<ul><li>a</li></ul>')).toBe(true);
	});

	it('treats plain markdown as markdown', () => {
		expect(isHtmlNoteContent('**太字**')).toBe(false);
		expect(isHtmlNoteContent('# 見出し\n\n- リスト')).toBe(false);
		expect(isHtmlNoteContent('')).toBe(false);
		expect(isHtmlNoteContent(null)).toBe(false);
	});
});
