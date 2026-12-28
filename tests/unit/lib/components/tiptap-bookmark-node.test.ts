// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import { Markdown } from '@tiptap/markdown';

import { BookmarkNode } from '$lib/components/extensions/BookmarkNode';
import {
	insertBookmarkCardAtBlock,
	insertBookmarkCardAtSelection,
	normalizeBookmarkBlocks,
	normalizeBookmarkUrl,
	replaceBlockWithBookmarkCard,
	setBookmarkTitle
} from '$lib/utils/bookmark-block';
import { clearLinkPreviewCache } from '$lib/utils/link-preview';

// ブックマークカードは本文には `[タイトル](URL)` だけを保存する（専用記法を増やさない）。
// ここでは「カード → Markdown」と「Markdown → リンク段落」の往復を固定する。
const editors: Editor[] = [];

function createEditor(content: string, contentType: 'markdown' | 'html' = 'markdown') {
	const element = document.createElement('div');
	document.body.appendChild(element);

	const editor = new Editor({
		element,
		content,
		contentType,
		extensions: [
			StarterKit.configure({ codeBlock: false, link: false }),
			Link.configure({ openOnClick: false, autolink: true }),
			BookmarkNode,
			Markdown
		]
	});
	editors.push(editor);
	return editor;
}

beforeEach(() => {
	clearLinkPreviewCache();
	// ノードビューがOGPを取りに行くが、テストでは常に失敗させてフォールバック表示にする
	vi.stubGlobal(
		'fetch',
		vi.fn(() => Promise.reject(new Error('offline')))
	);
});

afterEach(() => {
	while (editors.length > 0) editors.pop()?.destroy();
	document.body.innerHTML = '';
	vi.unstubAllGlobals();
});

describe('BookmarkノードのMarkdown往復', () => {
	it('カードは [タイトル](URL) として保存される', () => {
		const editor = createEditor('<p></p>', 'html');
		editor.commands.insertContent({
			type: 'bookmark',
			attrs: { url: 'https://example.com/a', title: 'タイトル' }
		});

		expect(editor.getMarkdown().trim()).toBe('[タイトル](https://example.com/a)');
	});

	it('タイトルが無ければURLだけを保存する', () => {
		const editor = createEditor('<p></p>', 'html');
		editor.commands.insertContent({
			type: 'bookmark',
			attrs: { url: 'https://example.com/a', title: null }
		});

		expect(editor.getMarkdown().trim()).toBe('https://example.com/a');
	});

	it('保存したMarkdownを読み直すと単独段落のリンクになる（再びカード化できる）', () => {
		const editor = createEditor('[タイトル](https://example.com/a)');
		const html = editor.getHTML();

		expect(html).toContain('href="https://example.com/a"');
		expect(html).toContain('タイトル');
		expect(html).toContain('<p>');
	});

	it('ノードビューはカード（画像なしのコンパクト表示）を描画し、リンク切れでも壊れない', async () => {
		const editor = createEditor('<p></p>', 'html');
		editor.commands.insertContent({
			type: 'bookmark',
			attrs: { url: 'https://example.com/a', title: 'タイトル' }
		});
		// 遅延取得のPromiseを1ティック進める
		await Promise.resolve();

		const card = editor.view.dom.querySelector('[data-bookmark-card]');
		expect(card).not.toBeNull();
		const anchor = card?.querySelector('a.md-bookmark-card');
		expect(anchor?.getAttribute('href')).toBe('https://example.com/a');
		expect(anchor?.textContent).toContain('タイトル');
		expect(anchor?.textContent).toContain('example.com');
	});

	it('data属性からノードを復元できる（HTML経由のコピー＆ペースト）', () => {
		const editor = createEditor(
			'<div data-bookmark-card="true" data-url="https://example.com/a" data-title="タイトル"></div>',
			'html'
		);

		expect(editor.getMarkdown().trim()).toBe('[タイトル](https://example.com/a)');
	});

	it('空の段落への挿入は段落を残さずカード1つになる（URL単独行ペーストの経路）', () => {
		const editor = createEditor('<p></p>', 'html');
		editor.commands.focus('end');
		insertBookmarkCardAtSelection(editor, 'https://example.com/a');

		// 上に空段落は残らず、カードの後ろにだけ入力用の段落が残る
		expect(editor.state.doc.firstChild?.type.name).toBe('bookmark');
		expect(editor.state.doc.textContent.trim()).toBe('');
		// タイトルはOGP取得後に setBookmarkTitle で入る
		expect(editor.getMarkdown().trim()).toBe('https://example.com/a');

		setBookmarkTitle(editor, 'https://example.com/a', 'タイトル');
		expect(editor.getMarkdown().trim()).toBe('[タイトル](https://example.com/a)');
	});

	it('リンクだけの段落はカード化され、保存されるMarkdownは変わらない', () => {
		const editor = createEditor('[タイトル](https://example.com/a)');
		normalizeBookmarkBlocks(editor);

		expect(editor.state.doc.firstChild?.type.name).toBe('bookmark');
		expect(editor.getMarkdown().trim()).toBe('[タイトル](https://example.com/a)');

		// 読み直しても同じ（往復で本文が変化しない）
		const reloaded = createEditor(editor.getMarkdown().trim());
		normalizeBookmarkBlocks(reloaded);
		expect(reloaded.getMarkdown().trim()).toBe('[タイトル](https://example.com/a)');
	});

	it('文中に混ざったリンクはカード化しない', () => {
		const editor = createEditor('詳しくは [こちら](https://example.com/a) を参照');
		normalizeBookmarkBlocks(editor);

		expect(editor.state.doc.firstChild?.type.name).toBe('paragraph');
		expect(editor.getHTML()).toContain('href="https://example.com/a"');
	});

	it('YouTubeのURLは埋め込みを優先し、カード化しない', () => {
		const editor = createEditor('[動画](https://www.youtube.com/watch?v=dQw4w9WgXcQ)');
		normalizeBookmarkBlocks(editor);

		expect(editor.state.doc.firstChild?.type.name).toBe('paragraph');
	});

	it('他のテキストを含む段落は置き換えない（本文を壊さない）', () => {
		const editor = createEditor('前書き [リンク](https://example.com/a)');
		const replaced = replaceBlockWithBookmarkCard(editor, 0, 'https://example.com/a', 'リンク');

		expect(replaced).toBe(false);
		expect(editor.state.doc.firstChild?.type.name).toBe('paragraph');
	});

	it('getHTML もカードのマークアップを出す（HTML保存でも見た目が壊れない）', () => {
		const editor = createEditor('<p></p>', 'html');
		editor.commands.insertContent({
			type: 'bookmark',
			attrs: { url: 'https://example.com/a', title: 'タイトル' }
		});

		const html = editor.getHTML();
		expect(html).toContain('md-bookmark-card');
		expect(html).toContain('href="https://example.com/a"');
		expect(html).toContain('タイトル');
		expect(html).toContain('example.com');
	});
});

describe('＋ボタンの挿入メニューからのブックマーク挿入', () => {
	function topLevelTypes(editor: Editor) {
		const types: string[] = [];
		editor.state.doc.forEach((child) => types.push(child.type.name));
		return types;
	}

	it('空の段落はカードで置き換える', () => {
		const editor = createEditor('<p></p>', 'html');

		expect(insertBookmarkCardAtBlock(editor, 0, 'https://example.com/a')).toBe(true);
		expect(editor.state.doc.firstChild?.type.name).toBe('bookmark');
		expect(editor.getMarkdown().trim()).toBe('https://example.com/a');
	});

	it('中身のあるブロックの直後にカードを差し込む', () => {
		const editor = createEditor('前の段落');

		expect(insertBookmarkCardAtBlock(editor, 0, 'https://example.com/a')).toBe(true);
		expect(topLevelTypes(editor).slice(0, 2)).toEqual(['paragraph', 'bookmark']);
		expect(editor.getMarkdown()).toContain('前の段落');
		expect(editor.getMarkdown()).toContain('https://example.com/a');
	});

	it('ブックマークできないURLは挿入しない', () => {
		const editor = createEditor('前の段落');

		expect(insertBookmarkCardAtBlock(editor, 0, 'javascript:alert(1)')).toBe(false);
		expect(topLevelTypes(editor)).toEqual(['paragraph']);
	});
});

describe('normalizeBookmarkUrl', () => {
	it('スキーム省略には https:// を補う', () => {
		expect(normalizeBookmarkUrl('example.com')).toBe('https://example.com');
		expect(normalizeBookmarkUrl('  https://example.com/a  ')).toBe('https://example.com/a');
	});

	it('空文字や http/https 以外は null', () => {
		expect(normalizeBookmarkUrl('')).toBeNull();
		expect(normalizeBookmarkUrl('   ')).toBeNull();
		expect(normalizeBookmarkUrl('javascript:alert(1)')).toBeNull();
		expect(normalizeBookmarkUrl('ftp://example.com')).toBeNull();
	});
});
