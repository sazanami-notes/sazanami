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
		// 文中のリンクは通常の <a>（単独段落のリンクはブックマークカードになる）
		const { html } = renderNoteHtml('これは [リンク](https://example.com) です');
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

	describe('数式（KaTeX）', () => {
		it('インライン数式とブロック数式を KaTeX で描画する', () => {
			const inline = renderNoteHtml('式 $E=mc^2$ です').html;
			expect(inline).toContain('class="katex"');
			expect(inline).toContain('<math');
			expect(inline).toContain('class="katex-html"');
			expect(inline).toContain('style="height:'); // KaTeX のレイアウト用 inline style が残る

			const block = renderNoteHtml('$$\n\\frac{a}{b}\n$$').html;
			expect(block).toContain('class="katex-display"');
			expect(block).toContain('<mfrac>'); // MathML がサニタイズで消えない
			expect(block).toContain('<annotation');
		});

		it('SVG パスや MathML の属性をサニタイズで消さない', () => {
			const { html } = renderNoteHtml('$$\\sqrt{x^2} + \\cancel{y}$$');

			expect(html).toContain('<svg');
			expect(html).toContain('<path d="M');
			expect(html).toContain('<line');
			expect(html).toContain('stroke-width="');
			expect(html).toContain('viewbox="');
			expect(html).toContain('preserveaspectratio="');
		});

		it('日本語に隣接した数式も描画する', () => {
			const { html } = renderNoteHtml('数式$x^2$です');
			expect(html).toContain('class="katex"');
			// 数式以外のテキストはそのまま残る
			expect(html).toContain('数式');
			expect(html).toContain('です');
		});

		it('コード内の $...$ は数式にしない', () => {
			const { html } = renderNoteHtml('`$x$` と $x$');
			expect(html).toContain('<code>$x$</code>');
			expect(html).toContain('class="katex"');
		});

		it('単独の通貨 $100 は数式にしない', () => {
			const { html } = renderNoteHtml('価格は $100 です');
			expect(html).not.toContain('katex');
			expect(html).toContain('$100');
		});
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
