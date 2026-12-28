// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableCell } from '@tiptap/extension-table-cell';
import { TableHeader } from '@tiptap/extension-table-header';
import TaskItem from '@tiptap/extension-task-item';
import TaskList from '@tiptap/extension-task-list';
import { createLowlight, common } from 'lowlight';
import { Markdown } from '@tiptap/markdown';
import { CodeBlockWithLanguage } from '../../../../src/lib/components/extensions/CodeBlockWithLanguage';
import {
	blockInsertJSON,
	insertBlockAfter,
	insertImageAtBlock,
	topLevelBlockPos,
	type BlockInsertId
} from '../../../../src/lib/utils/block-insert';

// ＋ボタンの挿入メニュー（指定ブロックの直後へ新規ブロックを追加）の位置を固定する回帰テスト。
const lowlight = createLowlight(common);
const editors: Editor[] = [];

function createEditor(content = '') {
	const element = document.createElement('div');
	document.body.appendChild(element);

	const editor = new Editor({
		element,
		content,
		contentType: 'markdown',
		extensions: [
			StarterKit.configure({ codeBlock: false, link: false }),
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
	return editor;
}

function topLevelTypes(editor: Editor) {
	const types: string[] = [];
	editor.state.doc.forEach((child) => types.push(child.type.name));
	return types;
}

afterEach(() => {
	while (editors.length > 0) editors.pop()?.destroy();
	document.body.innerHTML = '';
});

describe('insertBlockAfter（＋ボタンの挿入メニュー）', () => {
	const cases: [BlockInsertId, string][] = [
		['paragraph', 'paragraph'],
		['h1', 'heading'],
		['h2', 'heading'],
		['h3', 'heading'],
		['bulletList', 'bulletList'],
		['orderedList', 'orderedList'],
		['taskList', 'taskList'],
		['blockquote', 'blockquote'],
		['codeBlock', 'codeBlock'],
		['divider', 'horizontalRule']
	];

	it.each(cases)('中身のあるブロックの直後に %s を追加する', (type, nodeType) => {
		const editor = createEditor('本文');

		expect(insertBlockAfter(editor, 0, type)).toBe(true);
		// StarterKitのtrailingNodeが末尾に空段落を足すことがあるので先頭2つを見る
		expect(topLevelTypes(editor).slice(0, 2)).toEqual(['paragraph', nodeType]);
	});

	it('空の段落は新しいブロックに置き換える（見出し2）', () => {
		const editor = createEditor('');

		expect(insertBlockAfter(editor, 0, 'h2')).toBe(true);
		expect(topLevelTypes(editor)[0]).toBe('heading');
		expect(editor.state.doc.firstChild?.attrs.level).toBe(2);
	});

	it('見出しのレベルは h1/h2/h3 で変わる', () => {
		expect(blockInsertJSON('h1')).toEqual({ type: 'heading', attrs: { level: 1 } });
		expect(blockInsertJSON('h2')).toEqual({ type: 'heading', attrs: { level: 2 } });
		expect(blockInsertJSON('h3')).toEqual({ type: 'heading', attrs: { level: 3 } });
	});

	it('2番目のブロックを指定するとその直後に入る', () => {
		const editor = createEditor('前の段落\n\n後の段落');
		const secondPos = editor.state.doc.child(0).nodeSize;

		expect(insertBlockAfter(editor, secondPos, 'h1')).toBe(true);
		expect(topLevelTypes(editor).slice(0, 3)).toEqual(['paragraph', 'paragraph', 'heading']);
	});

	it('空の段落を表（3x3・ヘッダー行あり）で置き換える', () => {
		const editor = createEditor('');

		expect(insertBlockAfter(editor, 0, 'table')).toBe(true);
		expect(topLevelTypes(editor)[0]).toBe('table');
		const table = editor.state.doc.firstChild;
		expect(table?.childCount).toBe(3);
		const headerRow = table?.child(0);
		expect(headerRow?.childCount).toBe(3);
		expect(headerRow?.child(0).type.name).toBe('tableHeader');
	});

	it('中身のあるブロックの直後に表を追加する', () => {
		const editor = createEditor('前の段落\n\n後の段落');
		const secondPos = editor.state.doc.child(0).nodeSize;

		expect(insertBlockAfter(editor, secondPos, 'table')).toBe(true);
		expect(topLevelTypes(editor).slice(0, 3)).toEqual(['paragraph', 'paragraph', 'table']);
	});

	it('入れ子（リスト内）のブロックを渡しても、最上位のリストの直後に追加する', () => {
		const editor = createEditor('- 項目1\n\n本文');
		let nestedPos = -1;
		editor.state.doc.descendants((node, pos) => {
			if (nestedPos >= 0) return false;
			if (node.type.name === 'paragraph' && editor.state.doc.resolve(pos).depth > 1) {
				nestedPos = pos;
				return false;
			}
			return true;
		});
		expect(nestedPos).toBeGreaterThan(0);
		expect(topLevelBlockPos(editor.state.doc, nestedPos)).toBe(0);

		expect(insertBlockAfter(editor, nestedPos, 'h2')).toBe(true);
		expect(topLevelTypes(editor)).toEqual(['bulletList', 'heading', 'paragraph']);
	});
});

describe('insertImageAtBlock', () => {
	it('空の段落は画像で置き換える', () => {
		const editor = createEditor('');

		expect(insertImageAtBlock(editor, 0, '/uploads/a.png', 'a.png')).toBe(true);
		expect(topLevelTypes(editor)[0]).toBe('image');
		expect(editor.state.doc.firstChild?.attrs.src).toBe('/uploads/a.png');
		expect(editor.state.doc.firstChild?.attrs.alt).toBe('a.png');
	});

	it('中身のあるブロックの直後に画像を追加する', () => {
		const editor = createEditor('前の段落');

		expect(insertImageAtBlock(editor, 0, '/uploads/a.png', 'a.png')).toBe(true);
		expect(topLevelTypes(editor).slice(0, 2)).toEqual(['paragraph', 'image']);
	});
});
