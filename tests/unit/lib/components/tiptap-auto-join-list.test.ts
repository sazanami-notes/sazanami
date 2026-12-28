// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest';
import { Editor, type JSONContent } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableHeader } from '@tiptap/extension-table-header';
import { TableCell } from '@tiptap/extension-table-cell';
import { TextSelection } from '@tiptap/pm/state';
import { AutoJoinList } from '$lib/components/extensions/AutoJoinList';

const emptyRect = () => new DOMRect(0, 0, 0, 0);
if (!Element.prototype.getClientRects) {
	Element.prototype.getClientRects = (() => []) as unknown as () => DOMRectList;
	Element.prototype.getBoundingClientRect = emptyRect as unknown as () => DOMRect;
}
if (!Range.prototype.getClientRects) {
	Range.prototype.getClientRects = (() => []) as unknown as () => DOMRectList;
	Range.prototype.getBoundingClientRect = emptyRect as unknown as () => DOMRect;
}

const editors: Editor[] = [];

function createEditor(content: JSONContent | string = '') {
	const element = document.createElement('div');
	document.body.appendChild(element);
	const editor = new Editor({
		element,
		content,
		extensions: [
			StarterKit,
			Table.configure({ resizable: false }),
			TableRow,
			TableHeader,
			TableCell,
			TaskList,
			TaskItem.configure({ nested: true }),
			AutoJoinList
		]
	});
	editors.push(editor);
	return editor;
}

type ListKind = 'bulletList' | 'orderedList' | 'taskList';

function itemNode(kind: ListKind, text: string): JSONContent {
	if (kind === 'taskList') {
		return {
			type: 'taskItem',
			attrs: { checked: false },
			content: [{ type: 'paragraph', content: [{ type: 'text', text }] }]
		};
	}
	return {
		type: 'listItem',
		content: [{ type: 'paragraph', content: [{ type: 'text', text }] }]
	};
}

function listNode(kind: ListKind, texts: string[], attrs?: Record<string, unknown>): JSONContent {
	return {
		type: kind,
		...(attrs ? { attrs } : {}),
		content: texts.map((text) => itemNode(kind, text))
	};
}

function emptyParagraph(): JSONContent {
	return { type: 'paragraph' };
}

function docOf(...nodes: JSONContent[]): JSONContent {
	return { type: 'doc', content: nodes };
}

/** setContent を dispatch して自動結合を発火させる */
function load(editor: Editor, doc: JSONContent) {
	editor.commands.setContent(doc);
}

function pressEnter(editor: Editor) {
	editor.view.dom.dispatchEvent(
		new KeyboardEvent('keydown', {
			key: 'Enter',
			code: 'Enter',
			bubbles: true,
			cancelable: true
		})
	);
}

/** 入力ルールを通る形で1文字ずつ入力する */
function typeText(editor: Editor, text: string) {
	for (const ch of text) {
		const { state, view } = editor;
		const from = state.selection.from;
		const handled = view.someProp('handleTextInput', (handler) =>
			handler(view, from, from, ch, () => state.tr.insertText(ch, from))
		);
		if (!handled) view.dispatch(state.tr.insertText(ch, from));
	}
}

function jsonOf(editor: Editor): JSONContent {
	return editor.getJSON() as unknown as JSONContent;
}

function topLevelNodes(editor: Editor): JSONContent[] {
	const nodes = jsonOf(editor).content ?? [];
	// StarterKit の trailingNode が末尾に足す空段落は無視する
	const last = nodes[nodes.length - 1];
	if (last?.type === 'paragraph' && !last.content?.length) return nodes.slice(0, -1);
	return nodes;
}

function topLevelTypes(editor: Editor): string[] {
	return topLevelNodes(editor).map((node) => node.type ?? '');
}

function itemTexts(editor: Editor): string[][] {
	return (jsonOf(editor).content ?? [])
		.filter((node) => ['bulletList', 'orderedList', 'taskList'].includes(node.type ?? ''))
		.map((list) => (list.content ?? []).map((item) => item.content?.[0]?.content?.[0]?.text ?? ''));
}

afterEach(() => {
	while (editors.length > 0) editors.pop()?.destroy();
	document.body.innerHTML = '';
});

describe('AutoJoinList', () => {
	it('番号付きリストが空段落で分断されたら結合し、番号が通しになる', () => {
		const editor = createEditor();
		load(
			editor,
			docOf(
				listNode('orderedList', ['one', 'two']),
				emptyParagraph(),
				listNode('orderedList', ['three'])
			)
		);

		expect(topLevelTypes(editor)).toEqual(['orderedList']);
		expect(itemTexts(editor)).toEqual([['one', 'two', 'three']]);
		// 番号は1つの orderedList の項目として連番になる
		const html = editor.getHTML();
		expect(html).toContain('<ol><li><p>one</p></li><li><p>two</p></li><li><p>three</p></li></ol>');
	});

	it('箇条書きリストが空段落で分断されたら結合する', () => {
		const editor = createEditor();
		load(
			editor,
			docOf(listNode('bulletList', ['one']), emptyParagraph(), listNode('bulletList', ['two']))
		);

		expect(topLevelTypes(editor)).toEqual(['bulletList']);
		expect(itemTexts(editor)).toEqual([['one', 'two']]);
	});

	it('タスクリストが空段落で分断されたら結合する', () => {
		const editor = createEditor();
		load(
			editor,
			docOf(listNode('taskList', ['one']), emptyParagraph(), listNode('taskList', ['two']))
		);

		expect(topLevelTypes(editor)).toEqual(['taskList']);
		expect(itemTexts(editor)).toEqual([['one', 'two']]);
	});

	it('中身のある段落では結合しない', () => {
		const editor = createEditor();
		const paragraph: JSONContent = {
			type: 'paragraph',
			content: [{ type: 'text', text: '途中の段落' }]
		};
		load(
			editor,
			docOf(listNode('bulletList', ['one']), paragraph, listNode('bulletList', ['two']))
		);

		expect(topLevelTypes(editor)).toEqual(['bulletList', 'paragraph', 'bulletList']);
	});

	it('空白文字だけの段落では結合しない', () => {
		const editor = createEditor();
		const paragraph: JSONContent = {
			type: 'paragraph',
			content: [{ type: 'text', text: ' ' }]
		};
		load(
			editor,
			docOf(listNode('bulletList', ['one']), paragraph, listNode('bulletList', ['two']))
		);

		expect(topLevelTypes(editor)).toEqual(['bulletList', 'paragraph', 'bulletList']);
	});

	it('種類が違うリスト（箇条書きと番号付き）は結合しない', () => {
		const editor = createEditor();
		load(
			editor,
			docOf(listNode('bulletList', ['one']), emptyParagraph(), listNode('orderedList', ['two']))
		);

		expect(topLevelTypes(editor)).toEqual(['bulletList', 'paragraph', 'orderedList']);
	});

	it('開始番号が違う番号付きリストは結合しない', () => {
		const editor = createEditor();
		load(
			editor,
			docOf(
				listNode('orderedList', ['one'], { start: 1 }),
				emptyParagraph(),
				listNode('orderedList', ['two'], { start: 3 })
			)
		);

		expect(topLevelTypes(editor)).toEqual(['orderedList', 'paragraph', 'orderedList']);
	});

	it('空段落が2つ以上あってもすべて消して結合する', () => {
		const editor = createEditor();
		load(
			editor,
			docOf(
				listNode('orderedList', ['one']),
				emptyParagraph(),
				emptyParagraph(),
				emptyParagraph(),
				listNode('orderedList', ['two'])
			)
		);

		expect(topLevelTypes(editor)).toEqual(['orderedList']);
		expect(itemTexts(editor)).toEqual([['one', 'two']]);
	});

	it('1回のトランザクションで複数箇所（3つのリスト）を結合する', () => {
		const editor = createEditor();
		load(
			editor,
			docOf(
				listNode('orderedList', ['one']),
				emptyParagraph(),
				listNode('orderedList', ['two']),
				emptyParagraph(),
				listNode('orderedList', ['three'])
			)
		);

		expect(topLevelTypes(editor)).toEqual(['orderedList']);
		expect(itemTexts(editor)).toEqual([['one', 'two', 'three']]);
	});

	it('入れ子のリストでも同じ親の下で結合する', () => {
		const editor = createEditor();
		const outer: JSONContent = {
			type: 'bulletList',
			content: [
				{
					type: 'listItem',
					content: [
						{ type: 'paragraph', content: [{ type: 'text', text: 'parent' }] },
						listNode('orderedList', ['child1']),
						emptyParagraph(),
						listNode('orderedList', ['child2'])
					]
				}
			]
		};
		load(editor, docOf(outer));

		const json = jsonOf(editor);
		expect(topLevelNodes(editor).length).toBe(1);
		expect(json.content?.[0].type).toBe('bulletList');
		const nestedLists = (json.content?.[0].content?.[0].content ?? []).filter((n) =>
			['bulletList', 'orderedList', 'taskList'].includes(n.type ?? '')
		);
		expect(nestedLists.length).toBe(1);
		expect(nestedLists[0].content?.length).toBe(2);
	});

	it('表のセルの中では結合しない', () => {
		const editor = createEditor();
		load(
			editor,
			docOf({
				type: 'table',
				content: [
					{
						type: 'tableRow',
						content: [
							{
								type: 'tableHeader',
								attrs: { colspan: 1, rowspan: 1, colwidth: null },
								content: [
									listNode('bulletList', ['one']),
									emptyParagraph(),
									listNode('bulletList', ['two'])
								]
							}
						]
					}
				]
			})
		);
		const cell = jsonOf(editor).content?.[0].content?.[0].content?.[0];
		expect(cell?.content?.map((node) => node.type)).toEqual([
			'bulletList',
			'paragraph',
			'bulletList'
		]);
	});

	it('コードブロックの中身は書き換えない', () => {
		const editor = createEditor();
		load(
			editor,
			docOf({ type: 'codeBlock', content: [{ type: 'text', text: '1. one\n\n1. two' }] })
		);
		const json = jsonOf(editor);
		expect(json.content?.[0].type).toBe('codeBlock');
		expect(json.content?.[0].content?.[0].text).toBe('1. one\n\n1. two');
	});

	it('消した空段落にカーソルがある場合、不正な選択を作らず直前リスト側へ移る', () => {
		const middle: JSONContent = {
			type: 'paragraph',
			content: [{ type: 'text', text: 'x' }]
		};
		const editor = createEditor(
			docOf(listNode('bulletList', ['one']), middle, listNode('bulletList', ['two']))
		);
		// ミドル段落の 'x' を探して末尾にカーソルを置き、削除して空段落にする
		let textPos = -1;
		editor.state.doc.descendants((node, pos) => {
			if (node.isText && node.text === 'x') textPos = pos;
		});
		editor.commands.setTextSelection(textPos + 1);
		editor.view.dispatch(editor.state.tr.delete(textPos, textPos + 1));

		expect(topLevelTypes(editor)).toEqual(['bulletList']);
		expect(itemTexts(editor)).toEqual([['one', 'two']]);
		const sel = editor.state.selection;
		expect(sel).toBeInstanceOf(TextSelection);
		expect(editor.state.doc.resolve(sel.from).parent.inlineContent).toBe(true);
	});

	it('隣接する同種リスト（隙間なし）も新規作成時に結合する', () => {
		const editor = createEditor();
		load(editor, docOf(listNode('orderedList', ['one']), listNode('orderedList', ['two'])));

		expect(topLevelTypes(editor)).toEqual(['orderedList']);
		expect(itemTexts(editor)).toEqual([['one', 'two']]);
	});

	it('番号付きリストの後で Enter を2回押して番号付きリストを書き始めると自動で結合する', () => {
		const editor = createEditor();
		editor.commands.setContent(docOf(listNode('orderedList', ['one'])), {
			contentType: 'json'
		});
		editor.commands.focus('end');
		pressEnter(editor);
		pressEnter(editor);
		typeText(editor, '1. three');

		expect(topLevelTypes(editor)).toEqual(['orderedList']);
		expect(itemTexts(editor)).toEqual([['one', 'three']]);
	});

	it('箇条書きリストの後で Enter を2回押して箇条書きを書き始めると自動で結合する', () => {
		const editor = createEditor();
		editor.commands.setContent(docOf(listNode('bulletList', ['one'])), {
			contentType: 'json'
		});
		editor.commands.focus('end');
		pressEnter(editor);
		pressEnter(editor);
		typeText(editor, '- two');

		expect(topLevelTypes(editor)).toEqual(['bulletList']);
		expect(itemTexts(editor)).toEqual([['one', 'two']]);
	});

	it('空行を1つ挟んで番号付きリストを書き始めても自動で結合する', () => {
		const editor = createEditor();
		editor.commands.setContent(docOf(listNode('orderedList', ['one'])), {
			contentType: 'json'
		});
		editor.commands.focus('end');
		pressEnter(editor);
		pressEnter(editor);
		pressEnter(editor);
		typeText(editor, '1. three');

		expect(topLevelTypes(editor)).toEqual(['orderedList']);
		expect(itemTexts(editor)).toEqual([['one', 'three']]);
	});

	it('undo してもクラッシュせず有効なドキュメントのまま', () => {
		const editor = createEditor();
		load(
			editor,
			docOf(listNode('orderedList', ['one']), emptyParagraph(), listNode('orderedList', ['two']))
		);
		expect(topLevelTypes(editor)).toEqual(['orderedList']);

		expect(() => editor.commands.undo()).not.toThrow();
		expect(() => editor.commands.redo()).not.toThrow();
		expect(topLevelTypes(editor)).toEqual(['orderedList']);
	});
});
