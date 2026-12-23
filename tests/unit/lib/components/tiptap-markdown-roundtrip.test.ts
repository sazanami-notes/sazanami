// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableHeader } from '@tiptap/extension-table-header';
import { TableCell } from '@tiptap/extension-table-cell';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { createLowlight, common } from 'lowlight';
import { Markdown } from '@tiptap/markdown';
import { Mathematics } from '@tiptap/extension-mathematics';
import { MathInputRules } from '../../../../src/lib/components/extensions/MathInputRules';
import { CodeBlockWithLanguage } from '../../../../src/lib/components/extensions/CodeBlockWithLanguage';
import { WikiLinkMark } from '../../../../src/lib/components/extensions/WikiLinkMark';
import { NoteEmbedNode } from '../../../../src/lib/components/extensions/NoteEmbedNode';
import { YoutubeNode } from '../../../../src/lib/components/extensions/YoutubeNode';
import { BookmarkNode } from '../../../../src/lib/components/extensions/BookmarkNode';
import {
	RawMarkdownBlock,
	RawMarkdownInline
} from '../../../../src/lib/components/extensions/RawMarkdownNodes';
import {
	applyMarkdownEscapePolicy,
	maskLossyMarkdown,
	normalizeMarkdown,
	postProcessMarkdown
} from '../../../../src/lib/utils/markdown-roundtrip';

// エディタ（Tiptap）の読み書きで Markdown を壊さないことを固定する回帰テスト。
const lowlight = createLowlight(common);
const editors: Editor[] = [];

function createEditor(content = '', onUpdate?: () => void) {
	const element = document.createElement('div');
	document.body.appendChild(element);

	const editor = new Editor({
		element,
		content: maskLossyMarkdown(normalizeMarkdown(content)),
		contentType: 'markdown',
		onUpdate: onUpdate ?? (() => {}),
		extensions: [
			StarterKit.configure({ codeBlock: false, link: false }),
			Link.configure({ openOnClick: false, autolink: true }),
			Image,
			Table.configure({ resizable: false }),
			TableRow,
			TableHeader,
			TableCell,
			TaskList,
			TaskItem.configure({ nested: true }),
			CodeBlockWithLanguage.configure({ lowlight }),
			WikiLinkMark,
			NoteEmbedNode,
			YoutubeNode,
			BookmarkNode,
			RawMarkdownBlock,
			RawMarkdownInline,
			Mathematics,
			MathInputRules,
			Markdown
		]
	});
	applyMarkdownEscapePolicy(
		(editor.storage as unknown as { markdown?: { manager?: unknown } }).markdown?.manager
	);
	editors.push(editor);
	return editor;
}

function roundtrip(markdown: string) {
	const editor = createEditor('');
	editor.commands.setContent(maskLossyMarkdown(normalizeMarkdown(markdown)), {
		contentType: 'markdown',
		emitUpdate: false
	});
	return postProcessMarkdown(normalizeMarkdown(editor.getMarkdown()));
}

afterEach(() => {
	while (editors.length > 0) editors.pop()?.destroy();
	document.body.innerHTML = '';
});

describe('TiptapのMarkdown往復（壊さないこと）', () => {
	it.each([
		['裸のURL', 'https://example.com/a_b_c'],
		['リンク', '[タイトル](https://example.com/a_b)'],
		['ハイライト記法', '==マーク==です'],
		['インライン数式', '$E=mc^2$ です'],
		['ブロック数式', '$$\nE=mc^2\n$$'],
		['コールアウト', '> [!info] タイトル\n> 本文'],
		['生HTMLブロック', '<div align="center">x</div>'],
		['インラインHTML', '本文<br>続き'],
		['脚注', '本文[^1]\n\n[^1]: 注釈'],
		['Dataviewインラインフィールド', 'メモ [archived::true] です'],
		['Wikiリンク', '[[Note]]'],
		['Wikiリンク（別名）', '[[Note|表示]]'],
		['ノート埋め込み', '![[note]]'],
		['画像埋め込み', '![[img.png|400x200]]'],
		['タスクリスト', '- [ ] todo\n- [x] done'],
		['コードブロック', '```sh\necho hi\n```'],
		['強調', '**bold** と ~~del~~'],
		['アンダースコア語', 'a_b_c'],
		['番号付きリスト', '1. one\n2. two'],
		['水平線', '---']
	])('%s が往復で変わらない', (_name, input) => {
		expect(roundtrip(input).trimEnd()).toBe(input);
	});

	it('& を &amp; にエンティティ化しない', () => {
		expect(roundtrip('Q&A のメモ')).toBe('Q&A のメモ\n');
	});

	it('表は再読込で表のまま維持される', () => {
		const md = '| a | b |\n| --- | --- |\n| 1 | 2 |';
		const out = roundtrip(md);

		expect(out).toContain('| a');
		expect(out).toContain('| 1');
		// 再保存しても構造が変わらない
		expect(roundtrip(out).trimEnd()).toBe(out.trimEnd());
	});
});

describe('content_doc（JSON）から読み込む場合', () => {
	it('JSONドキュメントから読み込むとMarkdownと往復して同じになる', () => {
		const markdown = '## 見出し\n\n本文 [[リンク]] です\n';
		const editor = createEditor('');
		editor.commands.setContent(maskLossyMarkdown(normalizeMarkdown(markdown)), {
			contentType: 'markdown',
			emitUpdate: false
		});
		const doc = editor.getJSON();

		// JSONを content_doc として保存し、それを読み込んでMarkdownを得る
		const reloaded = createEditor('');
		reloaded.commands.setContent(doc, { contentType: 'json', emitUpdate: false });

		expect(toStored(reloaded.getMarkdown())).toBe(toStored(editor.getMarkdown()));
	});
});

function toStored(markdown: string) {
	return postProcessMarkdown(normalizeMarkdown(markdown));
}

function findNodes(node: Record<string, unknown>, type: string): Record<string, unknown>[] {
	const found: Record<string, unknown>[] = [];
	const visit = (n: Record<string, unknown>) => {
		if (n.type === type) found.push(n);
		const content = n.content;
		if (Array.isArray(content)) {
			for (const child of content) visit(child as Record<string, unknown>);
		}
	};
	visit(node);
	return found;
}

describe('数式ノード（inlineMath / blockMath）のMarkdown往復', () => {
	it('インライン数式 $...$ は inlineMath ノードになり、JSON・Markdownの両方で往復する', () => {
		const markdown = '$E=mc^2$ と $x_1$ です';
		const editor = createEditor('');
		editor.commands.setContent(maskLossyMarkdown(normalizeMarkdown(markdown)), {
			contentType: 'markdown',
			emitUpdate: false
		});

		const json = editor.getJSON();
		const inlines = findNodes(json, 'inlineMath');
		expect(inlines).toHaveLength(2);
		expect(inlines.map((n) => (n.attrs as { latex?: string }).latex)).toEqual(['E=mc^2', 'x_1']);
		expect(toStored(editor.getMarkdown())).toBe(`${markdown}\n`);

		// content_doc（JSON）から読み直しても同じノード・同じMarkdownになる
		const reloaded = createEditor('');
		reloaded.commands.setContent(json as Record<string, unknown>, {
			contentType: 'json',
			emitUpdate: false
		});
		expect(reloaded.getJSON()).toEqual(json);
		expect(toStored(reloaded.getMarkdown())).toBe(toStored(editor.getMarkdown()));
	});

	it('複数行のブロック数式 $$...$$ は blockMath ノードになり、JSON・Markdownの両方で往復する', () => {
		const latex = '\\begin{aligned}\na &= b \\\\\nc &= d\n\\end{aligned}';
		const markdown = `前文\n\n$$\n${latex}\n$$\n\n後文`;
		const editor = createEditor('');
		editor.commands.setContent(maskLossyMarkdown(normalizeMarkdown(markdown)), {
			contentType: 'markdown',
			emitUpdate: false
		});

		const json = editor.getJSON();
		const blocks = findNodes(json, 'blockMath');
		expect(blocks).toHaveLength(1);
		expect((blocks[0].attrs as { latex?: string }).latex).toBe(latex);
		expect(toStored(editor.getMarkdown())).toContain(`$$\n${latex}\n$$`);

		const reloaded = createEditor('');
		reloaded.commands.setContent(json as Record<string, unknown>, {
			contentType: 'json',
			emitUpdate: false
		});
		expect(reloaded.getJSON()).toEqual(json);
		expect(toStored(reloaded.getMarkdown())).toBe(toStored(editor.getMarkdown()));
	});

	it('数式内のアンダースコアや日本語はエスケープ・変換されない', () => {
		const markdown = '$a_b + c_d$ と $x_1$ の式';
		const editor = createEditor('');
		editor.commands.setContent(maskLossyMarkdown(normalizeMarkdown(markdown)), {
			contentType: 'markdown',
			emitUpdate: false
		});

		expect(toStored(editor.getMarkdown())).toBe(`${markdown}\n`);
		expect(findNodes(editor.getJSON(), 'inlineMath')).toHaveLength(2);
	});

	it('updateInlineMath / updateBlockMath でTeXを書き換えるとMarkdownにも反映される', () => {
		const editor = createEditor('$x$ です', () => {});
		const inlinePos = 1;
		expect(editor.commands.updateInlineMath({ latex: 'x^2 + y^2', pos: inlinePos })).toBe(true);
		expect(toStored(editor.getMarkdown())).toBe('$x^2 + y^2$ です\n');

		editor.commands.setContent('$$\nE=mc^2\n$$', { contentType: 'markdown', emitUpdate: false });
		expect(editor.commands.updateBlockMath({ latex: 'E=mc^2 + p^2c^2', pos: 0 })).toBe(true);
		expect(toStored(editor.getMarkdown())).toBe('$$\nE=mc^2 + p^2c^2\n$$\n');
	});
});

describe('数式の入力ルール（$...$ / $$...$$）', () => {
	function typeTrailing(editor: Editor, ch: string) {
		editor.commands.setTextSelection(editor.state.doc.content.size - 1);
		return editor.view.someProp('handleTextInput', (f) =>
			f(
				editor.view,
				editor.state.selection.from,
				editor.state.selection.from,
				ch,
				() => editor.state.tr
			)
		);
	}

	it('$...$ を入力すると inlineMath ノードになる', () => {
		const editor = createEditor('前文 $x^2');
		expect(typeTrailing(editor, '$')).toBeTruthy();

		expect(findNodes(editor.getJSON(), 'inlineMath')).toHaveLength(1);
		expect(toStored(editor.getMarkdown())).toBe('前文 $x^2$\n');
	});

	it('段落全体の $$...$$ を入力すると blockMath ノードになる', () => {
		const editor = createEditor('');
		editor.commands.setContent('<p>$$x^2$</p>', { contentType: 'html', emitUpdate: false });
		expect(typeTrailing(editor, '$')).toBeTruthy();

		expect(findNodes(editor.getJSON(), 'blockMath')).toHaveLength(1);
		expect(toStored(editor.getMarkdown())).toContain('$$\nx^2\n$$');
	});

	it('通貨 $100 と $ は数式に変換しない', () => {
		const editor = createEditor('価格は $100 と');
		expect(typeTrailing(editor, '$')).toBeFalsy();
		expect(findNodes(editor.getJSON(), 'inlineMath')).toHaveLength(0);
	});
});

describe('数式ノードのクリック編集フック', () => {
	it('インライン/ブロック数式ノードをクリックすると onClick が node と pos を受け取る', () => {
		const clicked: { latex: string; pos: number }[] = [];
		const element = document.createElement('div');
		document.body.appendChild(element);
		const editor = new Editor({
			element,
			content: '$x^2$ です\n\n$$\ny\n$$',
			contentType: 'markdown',
			extensions: [
				StarterKit.configure({ codeBlock: false, link: false }),
				Mathematics.configure({
					inlineOptions: {
						onClick: (node, pos) => clicked.push({ latex: String(node.attrs.latex ?? ''), pos })
					},
					blockOptions: {
						onClick: (node, pos) => clicked.push({ latex: String(node.attrs.latex ?? ''), pos })
					}
				}),
				Markdown
			]
		});
		editors.push(editor);

		const inline = editor.view.dom.querySelector(
			'.tiptap-mathematics-render[data-type="inline-math"]'
		);
		const block = editor.view.dom.querySelector(
			'.tiptap-mathematics-render[data-type="block-math"]'
		);
		expect(inline).not.toBeNull();
		expect(block).not.toBeNull();

		inline!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
		block!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

		expect(clicked.map((c) => c.latex)).toEqual(['x^2', 'y']);
		expect(clicked[0].pos).toBeGreaterThan(0);
		expect(clicked[1].pos).toBeGreaterThan(clicked[0].pos);
	});
});

describe('読み込み時の変換で onUpdate を発火させない', () => {
	it('addToHistory:false だけでは onUpdate が発火する（仕様確認）', () => {
		const onUpdate = vi.fn();
		const editor = createEditor('', onUpdate);

		const tr = editor.state.tr;
		tr.setMeta('addToHistory', false);
		tr.insertText('x', 1);
		editor.view.dispatch(tr);

		expect(onUpdate).toHaveBeenCalledTimes(1);
	});

	it('preventUpdate:true なら onUpdate が発火しない', () => {
		const onUpdate = vi.fn();
		const editor = createEditor('', onUpdate);

		const tr = editor.state.tr;
		tr.setMeta('addToHistory', false);
		tr.setMeta('preventUpdate', true);
		tr.insertText('x', 1);
		editor.view.dispatch(tr);

		expect(onUpdate).not.toHaveBeenCalled();
	});
});
