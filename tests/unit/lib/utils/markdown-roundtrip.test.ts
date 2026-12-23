import { describe, expect, it } from 'vitest';

import {
	applyMarkdownEscapePolicy,
	decodeRaw,
	encodeRaw,
	escapeMarkdownText,
	maskLossyMarkdown,
	normalizeMarkdown,
	postProcessMarkdown
} from '$lib/utils/markdown-roundtrip';

describe('encodeRaw / decodeRaw', () => {
	it('日本語や記号を含む文字列を往復できる', () => {
		const raw = '<div align="center">あいう & <br></div>';
		expect(decodeRaw(encodeRaw(raw))).toBe(raw);
	});
});

describe('normalizeMarkdown', () => {
	it('&nbsp; だけの行を取り除き、NBSP を空白に戻す', () => {
		expect(normalizeMarkdown('あ\n\n&nbsp;\n\nい\u00a0う')).toBe('あ\n\n\nい う');
	});

	it('コードブロックの中の &nbsp; は書き換えない', () => {
		const md = '```html\n<div>&nbsp;</div>\n```';
		expect(normalizeMarkdown(md)).toBe(md);
	});

	it('インラインコードの中の &nbsp; も書き換えない', () => {
		expect(normalizeMarkdown('`a&nbsp;b` と a&nbsp;b')).toBe('`a&nbsp;b` と a b');
	});
});

describe('postProcessMarkdown', () => {
	it('Obsidian コールアウトのエスケープを戻す', () => {
		expect(postProcessMarkdown('> \\[!info\\] タイトル\n> 本文')).toBe(
			'> [!info] タイトル\n> 本文\n'
		);
	});

	it('裸URLが [URL](URL) に化けたものを元に戻す', () => {
		expect(postProcessMarkdown('[https://example.com/a\\_b](https://example.com/a_b)')).toBe(
			'https://example.com/a_b\n'
		);
	});

	it('リンクテキストがURLと違うものは触らない', () => {
		expect(postProcessMarkdown('[タイトル](https://example.com/)')).toBe(
			'[タイトル](https://example.com/)\n'
		);
	});

	it('連続空行を1行に畳み、末尾を1改行にする', () => {
		expect(postProcessMarkdown('あ\n\n\n\n\nい\n\n\n')).toBe('あ\n\nい\n');
	});

	it('コードブロック内の空行は畳まない', () => {
		const md = '```\na\n\n\n\nb\n```';
		expect(postProcessMarkdown(md)).toBe(md + '\n');
	});
});

describe('数式ブロックの保護（postProcessMarkdown）', () => {
	const md = '$$\n\\begin{aligned}\na &= b\n\nc &= d\n\\end{aligned}\n$$';

	it('数式ブロック内の空行は畳まない', () => {
		expect(postProcessMarkdown(md)).toBe(md + '\n');
	});

	it('インライン数式の中は後処理しない', () => {
		const inline = '式 $[a](b)$ です';
		expect(postProcessMarkdown(inline)).toBe(inline + '\n');
	});
});

describe('escapeMarkdownText', () => {
	it('単語中のアンダースコアはエスケープしない', () => {
		expect(escapeMarkdownText('a_b_c')).toBe('a_b_c');
	});

	it('語の境界のアンダースコアはエスケープする', () => {
		expect(escapeMarkdownText('_em_')).toBe('\\_em\\_');
	});

	it('~ は ~~ になるときだけエスケープする', () => {
		expect(escapeMarkdownText('約~5分')).toBe('約~5分');
		expect(escapeMarkdownText('~~del~~')).toBe('\\~\\~del\\~\\~');
	});

	it('リンク文脈では角括弧をエスケープする', () => {
		expect(escapeMarkdownText('A [B] C', { brackets: true })).toBe('A \\[B\\] C');
	});

	it('角括弧だけの文はエスケープしない（Dataview記法を壊さない）', () => {
		expect(escapeMarkdownText('[archived::true]')).toBe('[archived::true]');
	});

	it('アスタリスク・バッククォート・バックスラッシュは常にエスケープする', () => {
		expect(escapeMarkdownText('2*3 `x` a\\b')).toBe('2\\*3 \\`x\\` a\\\\b');
	});
});

describe('applyMarkdownEscapePolicy', () => {
	it('manager の escapeMarkdownSyntax を差し替え、& を HTML エンティティ化しない', () => {
		const manager = {
			escapeMarkdownSyntax: (text: string) => text.replace(/([\\`*_[\]~])/g, '\\$1'),
			codeTypes: new Set<string>(['code']),
			encodeTextForMarkdown(
				this: { escapeMarkdownSyntax: (text: string) => string },
				text: string,
				_node?: unknown,
				_parentNode?: unknown
			) {
				return this.escapeMarkdownSyntax(text);
			}
		};

		applyMarkdownEscapePolicy(manager);

		expect(manager.escapeMarkdownSyntax('a_b_c')).toBe('a_b_c');
		expect(manager.encodeTextForMarkdown('Q&A', {}, null)).toBe('Q&A');
		// コード内は素通し
		expect(manager.encodeTextForMarkdown('*x*', {}, { type: 'code' })).toBe('*x*');
	});
});

describe('maskLossyMarkdown', () => {
	it('ブロックHTMLをプレースホルダに退避し、原文は復元できる', () => {
		const md = '前文\n\n<iframe src="https://example.com/"></iframe>\n\n後文';
		const masked = maskLossyMarkdown(md);

		expect(masked).not.toContain('<iframe');
		const match = /@@SZNM_RAW_BLOCK:([A-Za-z0-9+/=]+)@@/.exec(masked);
		expect(match).not.toBeNull();
		expect(decodeRaw(match![1])).toBe('<iframe src="https://example.com/"></iframe>');
	});

	it('インラインHTMLと脚注参照を退避する', () => {
		const md = '本文<br>続き[^1]\n\n[^1]: 注釈';
		const masked = maskLossyMarkdown(md);

		expect(masked).not.toContain('<br>');
		expect(masked).not.toContain('[^1]');
		const inlines = [...masked.matchAll(/@@SZNM_RAW_INLINE:([A-Za-z0-9+/=]+)@@/g)].map((m) =>
			decodeRaw(m[1])
		);
		expect(inlines).toEqual(['<br>', '[^1]']);
		expect(masked).toContain('@@SZNM_RAW_BLOCK:');
	});

	it('数式はマスクせずそのまま通し、通貨の $100 も触らない', () => {
		// 数式は Mathematics 拡張（inlineMath / blockMath）が担当するため、原文のまま残す
		const md = '$E=mc^2$ と $100 と $x_1$';
		const masked = maskLossyMarkdown(md);
		expect(masked).toBe(md);
		expect(masked).not.toContain('@@SZNM_RAW');
	});

	it('ブロック数式はマスクせずそのまま通す', () => {
		const math = '$$\n\\begin{aligned}\na &= b \\\\\nc &= d\n\\end{aligned}\n$$';
		const md = `${math}\n\n<script>alert(1)</script>`;
		const masked = maskLossyMarkdown(md);

		expect(masked).toContain(math);
		expect(masked).not.toContain('<script>');
		expect(masked).toContain('@@SZNM_RAW_BLOCK:');
	});

	it('数式の中の HTML 風の記法や &nbsp; は変換しない', () => {
		const md = '$a&nbsp;b < c > d$';
		expect(normalizeMarkdown(md)).toBe(md);
		expect(maskLossyMarkdown(md)).toBe(md);
	});

	it('コードブロックの中のHTMLはマスクしない', () => {
		const md = '```html\n<div>hello</div>\n```';
		expect(maskLossyMarkdown(md)).toBe(md);
	});

	it('インラインコードの中はマスクしない', () => {
		expect(maskLossyMarkdown('`<br>` と <br>')).not.toContain('`@@');
	});
});
