// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { Editor, type JSONContent } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableHeader } from '@tiptap/extension-table-header';
import { TableCell } from '@tiptap/extension-table-cell';
import { Markdown } from '@tiptap/markdown';
import { handleListIndentKeyDown } from '$lib/utils/list-indent';

// jsdom にはレイアウト計測が無いため、ProseMirror の scroll-to-selection が呼ぶ API を用意する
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

function createEditor(
	content: string | JSONContent,
	contentType: 'markdown' | 'json' = 'markdown'
) {
	const wrapper = document.createElement('div');
	const element = document.createElement('div');
	wrapper.appendChild(element);
	document.body.appendChild(wrapper);

	const editor = new Editor({
		element,
		content,
		contentType,
		extensions: [
			StarterKit,
			Table.configure({ resizable: false }),
			TableRow,
			TableHeader,
			TableCell,
			TaskList,
			TaskItem.configure({ nested: true }),
			Markdown
		]
	});
	editors.push(editor);

	let handled = false;
	// 本番（TiptapEditor.svelte）と同じく capture フェーズで先に処理する
	wrapper.addEventListener(
		'keydown',
		(e) => {
			handled = handleListIndentKeyDown(editor, e as KeyboardEvent);
		},
		true
	);

	return {
		editor,
		pressTab(opts: { shiftKey?: boolean; isComposing?: boolean } = {}) {
			const event = new KeyboardEvent('keydown', {
				key: 'Tab',
				code: 'Tab',
				bubbles: true,
				cancelable: true,
				shiftKey: opts.shiftKey ?? false,
				isComposing: opts.isComposing ?? false
			});
			editor.view.dom.dispatchEvent(event);
			return { event, handled };
		}
	};
}

function placeCursor(editor: Editor, text: string) {
	let pos = -1;
	editor.state.doc.descendants((node, p) => {
		if (node.isText && node.text === text) {
			pos = p + 1;
			return false;
		}
		return true;
	});
	if (pos < 0) throw new Error(`text not found: ${text}`);
	editor.commands.setTextSelection(pos);
}

function count(html: string, pattern: RegExp) {
	return (html.match(pattern) || []).length;
}

type ListKind = 'bulletList' | 'orderedList' | 'taskList';

function listItemNode(kind: ListKind, text: string): JSONContent {
	return {
		type: kind === 'taskList' ? 'taskItem' : 'listItem',
		...(kind === 'taskList' ? { attrs: { checked: false } } : {}),
		content: [{ type: 'paragraph', content: [{ type: 'text', text }] }]
	};
}

function topLevelNodes(editor: Editor, type: string): JSONContent[] {
	// StarterKit の末尾段落（trailingNode）を除くため type で絞る
	return (editor.getJSON().content ?? []).filter((n) => n.type === type);
}

/** 空行で分断された（隣接する別々の）リスト群を持つドキュメント */
function splitListsDoc(kind: ListKind, groups: string[][]): JSONContent {
	return {
		type: 'doc',
		content: groups.map((group) => ({
			type: kind,
			content: group.map((text) => listItemNode(kind, text))
		}))
	};
}

afterEach(() => {
	vi.useRealTimers();
	while (editors.length > 0) editors.pop()?.destroy();
	document.body.innerHTML = '';
});

describe('リストの Tab / Shift+Tab インデント', () => {
	it('箇条書きの2番目で Tab を押すと子リストになる', () => {
		const { editor, pressTab } = createEditor('- one\n- two\n- three');
		placeCursor(editor, 'two');

		const { event, handled } = pressTab();

		expect(event.defaultPrevented).toBe(true);
		expect(handled).toBe(true);
		const html = editor.getHTML();
		expect(count(html, /<ul>/g)).toBe(2);
		expect(html).toContain('<ul><li><p>one</p><ul><li><p>two</p></li></ul></li>');
	});

	it('子リスト項目で Shift+Tab を押すと元の階層に戻る', () => {
		const { editor, pressTab } = createEditor('- one\n  - two\n- three');
		placeCursor(editor, 'two');

		const { event, handled } = pressTab({ shiftKey: true });

		expect(event.defaultPrevented).toBe(true);
		expect(handled).toBe(true);
		const html = editor.getHTML();
		expect(count(html, /<ul>/g)).toBe(1);
		expect(html).not.toContain('<ul><li><p>one</p><ul>');
		expect(html).toContain('<li><p>two</p></li>');
	});

	it('番号付きリストでも Tab / Shift+Tab が効く', () => {
		const { editor, pressTab } = createEditor('1. one\n2. two');
		placeCursor(editor, 'two');

		pressTab();
		expect(count(editor.getHTML(), /<ol>/g)).toBe(2);

		pressTab({ shiftKey: true });
		expect(count(editor.getHTML(), /<ol>/g)).toBe(1);
	});

	it('チェックリスト（taskItem）の2番目で Tab を押すと子タスクになる', () => {
		const { editor, pressTab } = createEditor('- [ ] one\n- [ ] two');
		placeCursor(editor, 'two');

		const { event } = pressTab();

		expect(event.defaultPrevented).toBe(true);
		const html = editor.getHTML();
		expect(count(html, /data-type="taskList"/g)).toBe(2);
		expect(html).toContain('<li data-checked="false"');

		pressTab({ shiftKey: true });
		expect(count(editor.getHTML(), /data-type="taskList"/g)).toBe(1);
	});

	it('先頭項目の Tab はリストを壊さずフォーカスも外さない（preventDefaultする）', () => {
		const { editor, pressTab } = createEditor('- one\n- two');
		placeCursor(editor, 'one');
		const before = editor.getHTML();

		const { event, handled } = pressTab();

		expect(handled).toBe(true);
		expect(event.defaultPrevented).toBe(true);
		expect(editor.getHTML()).toBe(before);
	});

	it('トップレベル項目の Shift+Tab はリストを段落に分解せず何もしない', () => {
		const { editor, pressTab } = createEditor('- one\n- two');
		placeCursor(editor, 'two');
		const before = editor.getHTML();

		const { event, handled } = pressTab({ shiftKey: true });

		expect(handled).toBe(true);
		expect(event.defaultPrevented).toBe(true);
		expect(editor.getHTML()).toBe(before);
		expect(count(editor.getHTML(), /<ul>/g)).toBe(1);
	});

	it('IME変換中（isComposing）の Tab でもインデントされ、イベントを消費する', async () => {
		vi.useFakeTimers();
		const { editor, pressTab } = createEditor('- one\n- two\n- three');
		placeCursor(editor, 'two');

		const { event, handled } = pressTab({ isComposing: true });

		expect(handled).toBe(true);
		expect(event.defaultPrevented).toBe(true);
		// 変換確定（blur→focus）を待ってから適用される
		expect(count(editor.getHTML(), /<ul>/g)).toBe(1);
		vi.runAllTimers();
		expect(count(editor.getHTML(), /<ul>/g)).toBe(2);
		expect(editor.getHTML()).toContain('<ul><li><p>one</p><ul><li><p>two</p></li></ul></li>');
	});

	it('コードブロック内の Tab は横取りしない', () => {
		const { editor, pressTab } = createEditor('```\ncode\n```');
		placeCursor(editor, 'code');
		const before = editor.getHTML();

		const { event, handled } = pressTab();

		expect(handled).toBe(false);
		expect(event.defaultPrevented).toBe(false);
		expect(editor.getHTML()).toBe(before);
	});

	it('表の中の Tab は横取りしない', () => {
		const { editor, pressTab } = createEditor('| a | b |\n| --- | --- |\n| c | d |');
		placeCursor(editor, 'a');
		const before = editor.getHTML();

		const { handled } = pressTab();

		// 表内の Tab は Tiptap の表キーマップに任せる（リストインデントとしては消費しない）
		expect(handled).toBe(false);
		expect(editor.getHTML()).toBe(before);
	});

	it('段落（リスト外）の Tab は横取りしない', () => {
		const { editor, pressTab } = createEditor('plain text');
		placeCursor(editor, 'plain text');
		const before = editor.getHTML();

		const { event, handled } = pressTab();

		expect(handled).toBe(false);
		expect(event.defaultPrevented).toBe(false);
		expect(editor.getHTML()).toBe(before);
	});
});

describe('空行で分断されたリストの Tab インデント', () => {
	it('箇条書きの2つ目のリスト先頭で Tab を押すと結合して直前項目の子になる', () => {
		const doc = splitListsDoc('bulletList', [['one', 'two'], ['three']]);
		const { editor, pressTab } = createEditor(doc, 'json');
		placeCursor(editor, 'three');

		const { event, handled } = pressTab();

		expect(handled).toBe(true);
		expect(event.defaultPrevented).toBe(true);
		const lists = topLevelNodes(editor, 'bulletList');
		expect(lists).toHaveLength(1);
		expect(lists[0].content?.map((c) => c.type)).toEqual(['listItem', 'listItem']);
		const html = editor.getHTML();
		expect(count(html, /<ul>/g)).toBe(2);
		expect(html).toContain('<li><p>two</p><ul><li><p>three</p></li></ul></li>');
	});

	it('3つに分断されていても Tab のたびに直前のリストと結合してインデントできる', () => {
		const doc = splitListsDoc('bulletList', [['a'], ['b'], ['c']]);
		const { editor, pressTab } = createEditor(doc, 'json');

		placeCursor(editor, 'b');
		pressTab();
		let lists = topLevelNodes(editor, 'bulletList');
		expect(lists).toHaveLength(2);
		expect(lists[0].content?.[0].content?.map((c) => c.type)).toEqual(['paragraph', 'bulletList']);

		placeCursor(editor, 'c');
		const { event, handled } = pressTab();

		expect(handled).toBe(true);
		expect(event.defaultPrevented).toBe(true);
		lists = topLevelNodes(editor, 'bulletList');
		expect(lists).toHaveLength(1);
		// 2回目の Tab で c は結合後に a の子リストへ入り、b と同じ階層に並ぶ
		const nested = lists[0].content?.[0].content?.[1];
		expect(nested?.type).toBe('bulletList');
		expect(nested?.content?.map((c) => c.type)).toEqual(['listItem', 'listItem']);
		expect(count(editor.getHTML(), /<ul>/g)).toBe(2);
	});

	it('番号付きリストが分断されていても Tab で結合してインデントできる', () => {
		const doc = splitListsDoc('orderedList', [['one'], ['two']]);
		const { editor, pressTab } = createEditor(doc, 'json');
		placeCursor(editor, 'two');

		const { event, handled } = pressTab();

		expect(handled).toBe(true);
		expect(event.defaultPrevented).toBe(true);
		const lists = topLevelNodes(editor, 'orderedList');
		expect(lists).toHaveLength(1);
		expect(lists[0].content?.[0].content?.map((c) => c.type)).toEqual(['paragraph', 'orderedList']);
		expect(count(editor.getHTML(), /<ol>/g)).toBe(2);
	});

	it('チェックリストが分断されていても Tab で結合してインデントできる', () => {
		const doc = splitListsDoc('taskList', [['one'], ['two']]);
		const { editor, pressTab } = createEditor(doc, 'json');
		placeCursor(editor, 'two');

		const { event, handled } = pressTab();

		expect(handled).toBe(true);
		expect(event.defaultPrevented).toBe(true);
		const lists = topLevelNodes(editor, 'taskList');
		expect(lists).toHaveLength(1);
		expect(lists[0].content?.map((c) => c.type)).toEqual(['taskItem']);
		expect(lists[0].content?.[0].content?.map((c) => c.type)).toEqual(['paragraph', 'taskList']);
		expect(count(editor.getHTML(), /data-type="taskList"/g)).toBe(2);
	});

	it('隣接するリストの種類が違う時は結合せず何もしない', () => {
		const doc: JSONContent = {
			type: 'doc',
			content: [
				{ type: 'bulletList', content: [listItemNode('bulletList', 'one')] },
				{ type: 'orderedList', content: [listItemNode('orderedList', 'two')] }
			]
		};
		const { editor, pressTab } = createEditor(doc, 'json');
		placeCursor(editor, 'two');
		const before = editor.getHTML();

		const { event, handled } = pressTab();

		expect(handled).toBe(true);
		expect(event.defaultPrevented).toBe(true);
		expect(editor.getHTML()).toBe(before);
		expect(topLevelNodes(editor, 'bulletList')).toHaveLength(1);
		expect(topLevelNodes(editor, 'orderedList')).toHaveLength(1);
	});

	it('先頭のリスト項目は結合先が無いので何もしない', () => {
		const doc = splitListsDoc('bulletList', [['one'], ['two']]);
		const { editor, pressTab } = createEditor(doc, 'json');
		placeCursor(editor, 'one');
		const before = editor.getHTML();

		const { event, handled } = pressTab();

		expect(handled).toBe(true);
		expect(event.defaultPrevented).toBe(true);
		expect(editor.getHTML()).toBe(before);
		expect(count(editor.getHTML(), /<ul>/g)).toBe(2);
	});
});
