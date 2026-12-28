// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest';
import { Editor, type JSONContent } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableHeader } from '@tiptap/extension-table-header';
import { TableCell } from '@tiptap/extension-table-cell';
import TaskItem from '@tiptap/extension-task-item';
import TaskList from '@tiptap/extension-task-list';
import { createLowlight, common } from 'lowlight';
import { Markdown } from '@tiptap/markdown';
import type { Node as PMNode } from '@tiptap/pm/model';
import { CodeBlockWithLanguage } from '../../../../src/lib/components/extensions/CodeBlockWithLanguage';
import { handleBlockMoveKeyDown } from '$lib/utils/block-move';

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

const lowlight = createLowlight(common);
const editors: Editor[] = [];

type MoveOptions = {
	ctrlKey?: boolean;
	metaKey?: boolean;
	shiftKey?: boolean;
	altKey?: boolean;
	isComposing?: boolean;
};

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
			StarterKit.configure({ codeBlock: false }),
			Image,
			Table.configure({ resizable: false }),
			TableRow,
			TableHeader,
			TableCell,
			TaskList,
			TaskItem.configure({ nested: true }),
			CodeBlockWithLanguage.configure({ lowlight }),
			Markdown
		]
	});
	editors.push(editor);

	let handled = false;
	// 本番（TiptapEditor.svelte）の handleKeyDown は ProseMirror の keydown ハンドラから呼ばれる
	wrapper.addEventListener('keydown', (e) => {
		handled = handleBlockMoveKeyDown(editor, e as KeyboardEvent);
	});

	return {
		editor,
		press(key: 'ArrowUp' | 'ArrowDown', opts: MoveOptions = {}) {
			const event = new KeyboardEvent('keydown', {
				key,
				code: key,
				bubbles: true,
				cancelable: true,
				ctrlKey: opts.ctrlKey ?? true,
				metaKey: opts.metaKey ?? false,
				shiftKey: opts.shiftKey ?? true,
				altKey: opts.altKey ?? false,
				isComposing: opts.isComposing ?? false
			});
			editor.view.dom.dispatchEvent(event);
			return { event, handled };
		}
	};
}

function textNodePos(editor: Editor, text: string, offset = 0) {
	let pos = -1;
	editor.state.doc.descendants((node, p) => {
		if (node.isText && node.text === text) {
			pos = p + offset;
			return false;
		}
		return true;
	});
	if (pos < 0) throw new Error(`text not found: ${text}`);
	return pos;
}

function placeCursor(editor: Editor, text: string, offset = 0) {
	editor.commands.setTextSelection(textNodePos(editor, text, offset));
}

function selectText(editor: Editor, text: string, fromOffset: number, toOffset: number) {
	const start = textNodePos(editor, text);
	editor.commands.setTextSelection({ from: start + fromOffset, to: start + toOffset });
}

/** トップレベルブロックの `type:text` 一覧（Tiptap の trailingNode が付ける末尾の空段落は除く） */
function blocks(editor: Editor): string[] {
	const out: string[] = [];
	editor.state.doc.forEach((n) => out.push(`${n.type.name}:${n.textContent}`));
	if (out.length > 1 && out[out.length - 1] === 'paragraph:') out.pop();
	return out;
}

function topLevelNodes(editor: Editor): PMNode[] {
	const out: PMNode[] = [];
	editor.state.doc.forEach((n) => out.push(n));
	return out;
}

function firstList(editor: Editor): PMNode | null {
	return (
		topLevelNodes(editor).find((n) =>
			['bulletList', 'orderedList', 'taskList'].includes(n.type.name)
		) ?? null
	);
}

/** 最初のリストの項目テキスト（入れ子は含めない直属の項目だけ） */
function itemTexts(editor: Editor): string[] {
	const list = firstList(editor);
	if (!list) return [];
	const out: string[] = [];
	list.forEach((item) => out.push(item.textContent));
	return out;
}

function jsonOf(editor: Editor): JSONContent {
	return editor.getJSON();
}

/** トップレベルの JSON ブロック（trailingNode の末尾空段落は除く） */
function topLevelJSON(editor: Editor): JSONContent[] {
	const content = [...(jsonOf(editor).content ?? [])];
	const last = content[content.length - 1];
	if (content.length > 1 && last?.type === 'paragraph' && !last.content?.length) content.pop();
	return content;
}

afterEach(() => {
	while (editors.length > 0) editors.pop()?.destroy();
	document.body.innerHTML = '';
});

describe('ブロックの上下移動（Ctrl/Cmd + Shift + ↑/↓）', () => {
	it('トップレベルの段落を ↑ で前の段落と入れ替える', () => {
		const { editor, press } = createEditor('AAA\n\nBBB');
		placeCursor(editor, 'BBB');

		const { event, handled } = press('ArrowUp');

		expect(handled).toBe(true);
		expect(event.defaultPrevented).toBe(true);
		expect(blocks(editor)).toEqual(['paragraph:BBB', 'paragraph:AAA']);
	});

	it('トップレベルの段落を ↓ で次の段落と入れ替える', () => {
		const { editor, press } = createEditor('AAA\n\nBBB');
		placeCursor(editor, 'AAA');

		const { event, handled } = press('ArrowDown');

		expect(handled).toBe(true);
		expect(event.defaultPrevented).toBe(true);
		expect(blocks(editor)).toEqual(['paragraph:BBB', 'paragraph:AAA']);
	});

	it('Cmd（metaKey）+ Shift + ↑ でも動く', () => {
		const { editor, press } = createEditor('AAA\n\nBBB');
		placeCursor(editor, 'BBB');

		const { handled } = press('ArrowUp', { ctrlKey: false, metaKey: true });

		expect(handled).toBe(true);
		expect(blocks(editor)).toEqual(['paragraph:BBB', 'paragraph:AAA']);
	});

	it('見出しを ↓ で次の段落と入れ替える（見出しの属性は保たれる）', () => {
		const { editor, press } = createEditor('# Title\n\nbody');
		placeCursor(editor, 'Title');

		press('ArrowDown');

		expect(blocks(editor)).toEqual(['paragraph:body', 'heading:Title']);
		expect(jsonOf(editor).content?.[1].attrs?.level).toBe(1);
	});

	it('見出しの下の段落を ↑ で見出しと入れ替える', () => {
		const { editor, press } = createEditor('# Title\n\nbody');
		placeCursor(editor, 'body');

		press('ArrowUp');

		expect(blocks(editor)).toEqual(['paragraph:body', 'heading:Title']);
	});

	it('コードブロックをブロックとして前の段落と入れ替える', () => {
		const { editor, press } = createEditor('before\n\n```\ncode\n```');
		placeCursor(editor, 'code');

		const { handled } = press('ArrowUp');

		expect(handled).toBe(true);
		expect(blocks(editor)).toEqual(['codeBlock:code', 'paragraph:before']);
	});

	it('引用ブロックを前の段落と入れ替える', () => {
		const { editor, press } = createEditor('para\n\n> quote');
		placeCursor(editor, 'quote');

		press('ArrowUp');

		expect(blocks(editor)).toEqual(['blockquote:quote', 'paragraph:para']);
	});

	it('リスト項目を同じリスト内で入れ替える（↑ / ↓ の両方）', () => {
		const { editor, press } = createEditor('- one\n- two\n- three');
		placeCursor(editor, 'two');

		press('ArrowUp');
		expect(itemTexts(editor)).toEqual(['two', 'one', 'three']);

		// 選択が "two" に追従しているので、そのまま ↓ で元に戻せる
		press('ArrowDown');
		expect(itemTexts(editor)).toEqual(['one', 'two', 'three']);
	});

	it('番号付きリスト・チェックリストの項目も入れ替えられる（checked 属性は項目に付いて移動する）', () => {
		const ordered = createEditor('1. one\n2. two');
		placeCursor(ordered.editor, 'two');
		ordered.press('ArrowUp');
		expect(itemTexts(ordered.editor)).toEqual(['two', 'one']);

		const tasks = createEditor('- [x] done\n- [ ] todo');
		placeCursor(tasks.editor, 'todo');
		tasks.press('ArrowUp');
		const list = firstList(tasks.editor);
		expect(itemTexts(tasks.editor)).toEqual(['todo', 'done']);
		const attrs: boolean[] = [];
		list?.forEach((item) => attrs.push(Boolean(item.attrs.checked)));
		expect(attrs).toEqual([false, true]);
	});

	it('入れ子リストの項目は同じ深さの兄弟と入れ替える', () => {
		const { editor, press } = createEditor('- a\n  - a1\n  - a2\n- b');
		placeCursor(editor, 'a2');

		press('ArrowUp');

		const list = firstList(editor);
		const nested = list?.firstChild?.child(1);
		expect(nested?.type.name).toBe('bulletList');
		const nestedTexts: string[] = [];
		nested?.forEach((item) => nestedTexts.push(item.textContent));
		expect(nestedTexts).toEqual(['a2', 'a1']);
	});

	it('トップレベルのリスト項目が先頭で ↑ を押しても壊れない（無変更・イベントは消費）', () => {
		const { editor, press } = createEditor('- one\n- two');
		placeCursor(editor, 'one');
		const before = editor.getHTML();

		const { event, handled } = press('ArrowUp');

		expect(handled).toBe(true);
		expect(event.defaultPrevented).toBe(true);
		expect(editor.getHTML()).toBe(before);
	});

	it('トップレベルのリスト項目が末尾で ↓ を押しても壊れない（無変更・イベントは消費）', () => {
		const { editor, press } = createEditor('- one\n- two');
		placeCursor(editor, 'two');
		const before = editor.getHTML();

		const { event, handled } = press('ArrowDown');

		expect(handled).toBe(true);
		expect(event.defaultPrevented).toBe(true);
		expect(editor.getHTML()).toBe(before);
	});

	it('入れ子リストの先頭項目は ↑ で親のレベルへ出る', () => {
		const { editor, press } = createEditor('- a\n  - a1\n- b');
		placeCursor(editor, 'a1');

		press('ArrowUp');

		expect(blocks(editor)).toEqual(['bulletList:a1ab']);
		expect(itemTexts(editor)).toEqual(['a1', 'a', 'b']);
		// 子リストは空にならないよう消える（入れ子の ul は残らない）
		expect(editor.getHTML()).not.toContain('<ul><li><p>a</p><ul>');
	});

	it('入れ子リストの末尾項目は ↓ で親の直後の兄弟になる', () => {
		const { editor, press } = createEditor('- a\n  - a1\n- b');
		placeCursor(editor, 'a1');

		press('ArrowDown');

		expect(itemTexts(editor)).toEqual(['a', 'a1', 'b']);
	});

	it('入れ子リストに他の項目が残る時は、出した項目だけが親レベルへ移動する', () => {
		const { editor, press } = createEditor('- a\n  - a1\n  - a2\n- b');
		placeCursor(editor, 'a1');

		press('ArrowUp');

		const content = topLevelJSON(editor);
		expect(content).toHaveLength(1);
		const outer = content[0].content ?? [];
		expect(outer.map((item) => item.content?.[0]?.content?.[0]?.text)).toEqual(['a1', 'a', 'b']);
		// a の子リストには a2 が残る
		const nested = outer[1].content?.[1];
		expect(nested?.type).toBe('bulletList');
		expect(nested?.content?.map((item) => item.content?.[0]?.content?.[0]?.text)).toEqual(['a2']);
	});

	it('先頭のトップレベルブロックで ↑ を押しても無変更（クラッシュしない）', () => {
		const { editor, press } = createEditor('first\n\nsecond');
		placeCursor(editor, 'first');
		const before = editor.getHTML();

		const { event, handled } = press('ArrowUp');

		expect(handled).toBe(true);
		expect(event.defaultPrevented).toBe(true);
		expect(editor.getHTML()).toBe(before);
	});

	it('末尾のトップレベルブロックで ↓ を押しても無変更（クラッシュしない）', () => {
		const { editor, press } = createEditor('first\n\nsecond');
		placeCursor(editor, 'second');
		const before = editor.getHTML();

		const { event, handled } = press('ArrowDown');

		expect(handled).toBe(true);
		expect(event.defaultPrevented).toBe(true);
		expect(editor.getHTML()).toBe(before);
	});

	it('ブロックが1つだけの文書でも ↑ / ↓ で何も起きない', () => {
		const { editor, press } = createEditor('only');
		placeCursor(editor, 'only');
		const before = editor.getHTML();

		expect(press('ArrowUp').handled).toBe(true);
		expect(press('ArrowDown').handled).toBe(true);
		expect(editor.getHTML()).toBe(before);
	});

	it('文書末尾の自動空段落（trailingNode）を超えて下へは移動しない', () => {
		const doc: JSONContent = {
			type: 'doc',
			content: [
				{ type: 'paragraph', content: [{ type: 'text', text: 'A' }] },
				{ type: 'codeBlock', content: [{ type: 'text', text: 'code' }] },
				{ type: 'paragraph' }
			]
		};
		const { editor, press } = createEditor(doc, 'json');
		placeCursor(editor, 'code');

		const { handled } = press('ArrowDown');

		expect(handled).toBe(true);
		const types: string[] = [];
		editor.state.doc.forEach((n) => types.push(n.type.name));
		expect(types).toEqual(['paragraph', 'codeBlock', 'paragraph']);
		expect(editor.state.doc.child(0).textContent).toBe('A');
		expect(editor.state.doc.child(1).textContent).toBe('code');
	});

	it('途中の空段落とは入れ替えられる（末尾以外は空段落でも移動できる）', () => {
		const doc: JSONContent = {
			type: 'doc',
			content: [
				{ type: 'paragraph', content: [{ type: 'text', text: 'A' }] },
				{ type: 'paragraph' },
				{ type: 'paragraph', content: [{ type: 'text', text: 'B' }] }
			]
		};
		const { editor, press } = createEditor(doc, 'json');
		placeCursor(editor, 'A');

		press('ArrowDown');

		const texts: string[] = [];
		editor.state.doc.forEach((n) => texts.push(n.textContent));
		expect(texts).toEqual(['', 'A', 'B']);
	});

	it('複数ブロックにまたがる選択は、兄弟ブロックをまとめて上下に移動する', () => {
		const { editor, press } = createEditor('AAA\n\nBBB\n\nCCC');
		// 選択の終端を BBB の末尾へ広げる（2ブロックにまたがる選択）
		const bbbStart = textNodePos(editor, 'BBB');
		editor.commands.setTextSelection({ from: textNodePos(editor, 'AAA'), to: bbbStart + 3 });

		const { handled } = press('ArrowDown');

		expect(handled).toBe(true);
		expect(blocks(editor)).toEqual(['paragraph:CCC', 'paragraph:AAA', 'paragraph:BBB']);
		const sel = editor.state.selection;
		expect(sel.empty).toBe(false);
		expect(editor.state.doc.resolve(sel.from).parent.textContent).toBe('AAA');
		expect(editor.state.doc.resolve(sel.to).parent.textContent).toBe('BBB');
		expect(editor.state.doc.textBetween(sel.from, sel.to).replace(/\s+/g, '')).toBe('AAABBB');
	});

	it('リスト内で複数項目を選択してもまとめて移動できる', () => {
		const { editor, press } = createEditor('- one\n- two\n- three');
		const oneStart = textNodePos(editor, 'one');
		const twoEnd = textNodePos(editor, 'two') + 3;
		editor.commands.setTextSelection({ from: oneStart, to: twoEnd });

		press('ArrowDown');

		expect(itemTexts(editor)).toEqual(['three', 'one', 'two']);
	});

	it('異なるコンテナにまたがる選択（段落→リスト項目）では動かさずクラッシュしない', () => {
		const { editor, press } = createEditor('AAA\n\n- one\n- two');
		const from = textNodePos(editor, 'AAA');
		const to = textNodePos(editor, 'one') + 1;
		editor.commands.setTextSelection({ from, to });
		const before = editor.getHTML();

		const up = press('ArrowUp');
		const down = press('ArrowDown');

		expect(up.handled).toBe(true);
		expect(down.handled).toBe(true);
		expect(editor.getHTML()).toBe(before);
	});

	it('移動後もカーソル位置（ブロック内のオフセット）が追従する', () => {
		const { editor, press } = createEditor('AAA\n\nBBB CCC');
		placeCursor(editor, 'BBB CCC', 2);

		press('ArrowUp');

		expect(blocks(editor)).toEqual(['paragraph:BBB CCC', 'paragraph:AAA']);
		const sel = editor.state.selection;
		expect(sel.empty).toBe(true);
		const $pos = editor.state.doc.resolve(sel.from);
		expect($pos.parent.textContent).toBe('BBB CCC');
		expect($pos.parentOffset).toBe(2);
	});

	it('移動後も選択範囲がブロック内の同じテキストに追従する', () => {
		const { editor, press } = createEditor('AAA\n\nBBB CCC');
		selectText(editor, 'BBB CCC', 0, 3);

		press('ArrowUp');

		expect(blocks(editor)).toEqual(['paragraph:BBB CCC', 'paragraph:AAA']);
		const sel = editor.state.selection;
		expect(sel.empty).toBe(false);
		expect(editor.state.doc.textBetween(sel.from, sel.to)).toBe('BBB');
		const $from = editor.state.doc.resolve(sel.from);
		expect($from.parent.textContent).toBe('BBB CCC');
	});

	it('表の中ではブロック移動しない（表は対象外）', () => {
		const { editor, press } = createEditor('| a | b |\n| --- | --- |\n| c | d |');
		placeCursor(editor, 'c');
		const before = editor.getHTML();

		const { event, handled } = press('ArrowUp');

		expect(handled).toBe(true);
		expect(event.defaultPrevented).toBe(true);
		expect(editor.getHTML()).toBe(before);
	});

	it('NodeSelection（区切り線）でも前後のブロックと入れ替えられる', () => {
		const { editor, press } = createEditor('---\n\npara');
		const nodes = topLevelNodes(editor);
		expect(nodes.map((n) => n.type.name)).toEqual(['horizontalRule', 'paragraph']);
		editor.commands.setNodeSelection(0);

		const { handled } = press('ArrowDown');

		expect(handled).toBe(true);
		expect(blocks(editor)).toEqual(['paragraph:para', 'horizontalRule:']);
		// NodeSelection は移動後の区切り線（paragraph 'para' の直後）に付く
		expect(editor.state.selection.from).toBe(topLevelNodes(editor)[0].nodeSize);
	});

	it('Shift+↑ / Shift+↓ 単独は横取りしない（文字選択はブラウザに任せる）', () => {
		const { editor, press } = createEditor('AAA\n\nBBB');
		placeCursor(editor, 'BBB');
		const before = editor.getHTML();

		const up = press('ArrowUp', { ctrlKey: false, shiftKey: true });
		const down = press('ArrowDown', { ctrlKey: false, shiftKey: true });

		expect(up.handled).toBe(false);
		expect(up.event.defaultPrevented).toBe(false);
		expect(down.handled).toBe(false);
		expect(down.event.defaultPrevented).toBe(false);
		expect(editor.getHTML()).toBe(before);
	});

	it('Ctrl+↑ / Ctrl+↓（Shiftなし）や Alt 付きは横取りしない', () => {
		const { editor, press } = createEditor('AAA\n\nBBB');
		placeCursor(editor, 'BBB');
		const before = editor.getHTML();

		expect(press('ArrowUp', { shiftKey: false }).handled).toBe(false);
		expect(press('ArrowDown', { shiftKey: false }).handled).toBe(false);
		expect(press('ArrowUp', { altKey: true }).handled).toBe(false);
		expect(editor.getHTML()).toBe(before);
	});

	it('IME変換中（isComposing）は横取りしない', () => {
		const { editor, press } = createEditor('AAA\n\nBBB');
		placeCursor(editor, 'BBB');
		const before = editor.getHTML();

		const { event, handled } = press('ArrowUp', { isComposing: true });

		expect(handled).toBe(false);
		expect(event.defaultPrevented).toBe(false);
		expect(editor.getHTML()).toBe(before);
	});

	it('編集不可（read-only）の時は横取りしない', () => {
		const { editor, press } = createEditor('AAA\n\nBBB');
		placeCursor(editor, 'BBB');
		const before = editor.getHTML();
		editor.setEditable(false);

		const { handled } = press('ArrowUp');

		expect(handled).toBe(false);
		expect(editor.getHTML()).toBe(before);
	});
});
