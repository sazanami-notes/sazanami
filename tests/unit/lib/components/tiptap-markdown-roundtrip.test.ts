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
		onUpdate,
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
