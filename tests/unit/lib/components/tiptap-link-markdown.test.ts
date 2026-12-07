// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import { Markdown } from '@tiptap/markdown';

// 貼り付け時に挿入するHTML（<a href>）が、保存時にObsidian互換の
// [タイトル](URL) へシリアライズされることを固定する回帰テスト。
const editors: Editor[] = [];

function createEditor(html: string) {
	const element = document.createElement('div');
	document.body.appendChild(element);

	const editor = new Editor({
		element,
		content: html,
		contentType: 'html',
		extensions: [
			StarterKit.configure({ codeBlock: false }),
			Link.configure({ openOnClick: false, autolink: true }),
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

describe('TiptapのリンクMarkdownシリアライズ', () => {
	it('<a href> を [タイトル](URL) にする', () => {
		const editor = createEditor('<p><a href="https://example.com/a">ページタイトル</a> 続き</p>');

		expect(editor.getMarkdown().trim()).toBe('[ページタイトル](https://example.com/a) 続き');
	});

	it('タイトル内の角括弧はエスケープされる', () => {
		const editor = createEditor('<p><a href="https://example.com/a">A [B] C</a></p>');

		expect(editor.getMarkdown().trim()).toBe('[A \\[B\\] C](https://example.com/a)');
	});

	it('保存したMarkdownを読み直してもリンクとして復元できる', () => {
		const editor = createEditor('<p><a href="https://example.com/a">タイトル</a></p>');
		const markdown = editor.getMarkdown().trim();

		// 空のエディタに保存済みMarkdownを読み込ませる
		const reloaded = createEditor('');
		reloaded.commands.setContent(markdown, { contentType: 'markdown' });

		expect(reloaded.getHTML()).toContain('href="https://example.com/a"');
		expect(reloaded.getHTML()).toContain('タイトル');
	});
});
