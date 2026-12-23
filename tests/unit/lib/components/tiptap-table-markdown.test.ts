// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableCell } from '@tiptap/extension-table-cell';
import { TableHeader } from '@tiptap/extension-table-header';
import { Markdown } from '@tiptap/markdown';
import { customMarked } from '../../../../src/lib/utils/markdown-renderer';
import { sanitizeHtml } from '../../../../src/lib/utils/sanitize';
import {
	activeTableInfo,
	deleteTableWithEmptyParagraph,
	insertTableAtBlock,
	isTableOperationDisabled
} from '../../../../src/lib/utils/table-block';

// 表（テーブル）の挿入 → Markdown保存 → 読み直し（再水和）の往復を固定する回帰テスト。
const editors: Editor[] = [];

function createEditor(content = '') {
	const element = document.createElement('div');
	document.body.appendChild(element);

	const editor = new Editor({
		element,
		content,
		contentType: 'markdown',
		extensions: [
			StarterKit.configure({ codeBlock: false }),
			Table.configure({ resizable: true }),
			TableRow,
			TableHeader,
			TableCell,
			Markdown
		]
	});
	editors.push(editor);
	return editor;
}

afterEach(() => {
	while (editors.length > 0) editors.pop()?.destroy();
	document.body.innerHTML = '';
});

describe('TiptapのテーブルMarkdown往復', () => {
	it('3x3の表を挿入するとGFMパイプテーブルとして保存される', () => {
		const editor = createEditor('');
		editor.commands.insertTable({ rows: 3, cols: 3, withHeaderRow: true });

		const markdown = editor.getMarkdown();

		// ヘッダ行 + 区切り行 + 本文2行
		const lines = markdown.trim().split('\n').filter(Boolean);
		expect(lines).toHaveLength(4);
		expect(lines[0]).toMatch(/^\|\s*\|\s*\|\s*\|$/);
		expect(lines[1]).toMatch(/^\|\s*-{3,}\s*\|\s*-{3,}\s*\|\s*-{3,}\s*\|$/);
	});

	it('保存したMarkdownを読み直すと表として復元できる', () => {
		const editor = createEditor('');
		editor.commands.insertTable({ rows: 3, cols: 3, withHeaderRow: true });
		editor.commands.insertContentAt(1, '見出しA');
		const markdown = editor.getMarkdown();

		const reloaded = createEditor(markdown);

		expect(reloaded.getHTML()).toContain('<table');
		expect(reloaded.getHTML()).toContain('<th');
		expect(reloaded.getHTML()).toContain('見出しA');
		// 再保存しても同じ表が維持される（往復で壊れない）
		expect(reloaded.getMarkdown().trim()).toBe(markdown.trim());
	});

	it('表示側はgfmの表として描画され、配置の属性がsanitizeで消えない', () => {
		const markdown = '| 名前 | 数 |\n| :--- | ---: |\n| あ | 1 |\n';
		const html = sanitizeHtml(customMarked.parse(markdown) as string);

		expect(html).toContain('<table>');
		expect(html).toContain('<th align="left">名前</th>');
		expect(html).toContain('<td align="right">1</td>');
	});

	it('セル内のEnterはセル内に留まり、その状態でも往復できる', () => {
		const editor = createEditor('');
		editor.commands.insertTable({ rows: 3, cols: 3, withHeaderRow: true });
		editor.commands.insertContent('あ');

		// ProseMirrorのキーマップにEnterを渡す（セル内で段落が増える）
		const event = new KeyboardEvent('keydown', {
			key: 'Enter',
			bubbles: true,
			cancelable: true
		});
		editor.view.dom.dispatchEvent(event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getHTML()).toContain('<th><p>あ</p><p></p></th>');

		// セル内の改行は <br> として保存され、読み直してもセル内に残る
		const markdown = editor.getMarkdown();
		expect(markdown).toContain('あ<br>');

		const reloaded = createEditor(markdown);
		expect(reloaded.getHTML()).toContain('<table');
		expect(reloaded.getHTML()).toContain('あ');
	});

	it('表の前後の本文を飲み込まない', () => {
		const markdown = '前の段落\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n後の段落';
		const editor = createEditor(markdown);

		const types: string[] = [];
		editor.state.doc.forEach((child) => types.push(child.type.name));
		expect(types).toEqual(['paragraph', 'table', 'paragraph']);
		expect(editor.getMarkdown()).toContain('後の段落');
	});

	describe('ブロックハンドルのメニューからの挿入', () => {
		it('空の段落は表で置き換える', () => {
			const editor = createEditor('');

			expect(insertTableAtBlock(editor, 0)).toBe(true);
			expect(editor.state.doc.firstChild?.type.name).toBe('table');
		});

		it('ツールバー相当（カーソル位置）からも空段落を置き換えられる', () => {
			const editor = createEditor('');
			editor.commands.focus();

			expect(insertTableAtBlock(editor, editor.state.selection.from)).toBe(true);
			expect(editor.state.doc.firstChild?.type.name).toBe('table');
		});

		it('中身のあるブロックの直後に表を差し込む', () => {
			const editor = createEditor('前の段落\n\n後の段落');
			const secondPos = editor.state.doc.child(0).nodeSize;

			expect(insertTableAtBlock(editor, secondPos)).toBe(true);

			const types: string[] = [];
			editor.state.doc.forEach((child) => types.push(child.type.name));
			expect(types.slice(0, 3)).toEqual(['paragraph', 'paragraph', 'table']);
		});

		it('表の中で実行しても入れ子にせず、次の表として作る', () => {
			const editor = createEditor('');
			editor.commands.insertTable({ rows: 3, cols: 3, withHeaderRow: true });

			// 先頭セルの中の段落を「ブロック」として渡す
			expect(insertTableAtBlock(editor, 3)).toBe(true);

			const topLevelTables: string[] = [];
			editor.state.doc.forEach((child) => {
				if (child.type.name === 'table') topLevelTables.push(child.type.name);
			});
			expect(topLevelTables).toHaveLength(2);
		});
	});
});

describe('表の操作バー（行・列の追加と削除）', () => {
	function firstTablePos(editor: Editor) {
		let found = -1;
		editor.state.doc.descendants((node, pos) => {
			if (node.type.name === 'table') {
				found = pos;
				return false;
			}
			return true;
		});
		return found;
	}

	it('カーソルが表の外にあるときは表の情報を返さない', () => {
		const editor = createEditor('ただの段落');
		editor.commands.setTextSelection(1);

		expect(activeTableInfo(editor)).toBeNull();
	});

	it('セル内では行数・列数を返す', () => {
		const editor = createEditor('');
		editor.commands.insertTable({ rows: 3, cols: 3, withHeaderRow: true });
		editor.commands.setTextSelection(3);

		expect(activeTableInfo(editor)).toMatchObject({ rows: 3, cols: 3 });
	});

	it('行を下に追加・列を右に追加でき、保存→再水和しても崩れない', () => {
		const editor = createEditor('');
		editor.commands.insertTable({ rows: 3, cols: 3, withHeaderRow: true });
		editor.commands.setTextSelection(3);

		editor.chain().focus().addRowAfter().run();
		editor.chain().focus().addColumnAfter().run();

		expect(activeTableInfo(editor)).toMatchObject({ rows: 4, cols: 4 });

		const markdown = editor.getMarkdown();
		const lines = markdown.trim().split('\n').filter(Boolean);
		// ヘッダ行 + 区切り行 + 本文3行
		expect(lines).toHaveLength(5);
		// 各区切り線にセルが4つ並ぶ
		expect(lines[1].split('|').filter((part) => part.trim()).length).toBe(4);

		const reloaded = createEditor(markdown);
		reloaded.commands.setTextSelection(3);
		expect(activeTableInfo(reloaded)).toMatchObject({ rows: 4, cols: 4 });
		expect(reloaded.getMarkdown().trim()).toBe(markdown.trim());
	});

	it('行・列を削除でき、1行1列のときは削除ボタンを無効にする', () => {
		const editor = createEditor('');
		editor.commands.insertTable({ rows: 2, cols: 2, withHeaderRow: true });
		const tablePos = firstTablePos(editor);
		editor.commands.setTextSelection(tablePos + 3);

		editor.chain().focus().deleteRow().run();
		editor.chain().focus().deleteColumn().run();

		expect(activeTableInfo(editor)).toMatchObject({ rows: 1, cols: 1 });

		const info = activeTableInfo(editor);
		expect(isTableOperationDisabled('deleteRow', info)).toBe(true);
		expect(isTableOperationDisabled('deleteColumn', info)).toBe(true);
		// 追加系は1行1列でも使える
		expect(isTableOperationDisabled('addRowAfter', info)).toBe(false);
		expect(isTableOperationDisabled('deleteTable', info)).toBe(false);
		// 表の外では全部無効
		expect(isTableOperationDisabled('addRowAfter', null)).toBe(true);
	});

	it('表が唯一のブロックでも、削除すると空の段落が残る', () => {
		const editor = createEditor('');
		editor.commands.insertTable({ rows: 2, cols: 2, withHeaderRow: true });
		editor.commands.setTextSelection(firstTablePos(editor) + 3);

		expect(deleteTableWithEmptyParagraph(editor)).toBe(true);

		const types: string[] = [];
		editor.state.doc.forEach((child) => types.push(child.type.name));
		expect(types).toEqual(['paragraph']);
		expect(editor.state.doc.firstChild?.content.size).toBe(0);
		expect(editor.getMarkdown().trim()).toBe('');
	});

	it('前後に段落がある表を削除すると、削除位置に空の段落が残る', () => {
		const editor = createEditor('前の段落\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n後の段落');
		editor.commands.setTextSelection(firstTablePos(editor) + 3);

		expect(deleteTableWithEmptyParagraph(editor)).toBe(true);

		const types: string[] = [];
		editor.state.doc.forEach((child) => types.push(child.type.name));
		expect(types).toEqual(['paragraph', 'paragraph', 'paragraph']);
		expect(editor.state.doc.child(1).content.size).toBe(0);

		const markdown = editor.getMarkdown();
		expect(markdown).toContain('前の段落');
		expect(markdown).toContain('後の段落');
		expect(markdown).not.toContain('| --- |');
	});
});
