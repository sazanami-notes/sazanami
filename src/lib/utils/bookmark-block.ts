// ブックマークカードのブロック操作（Tiptapエディタ用）。
// 表示だけをカードにし、本文（Markdown）は [タイトル](URL) のまま保つための処理を集約する。
// UIから切り離してあるので、ユニットテストで往復（Markdown → カード → Markdown）を固定できる。

import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';

import { isYoutubeUrl } from '$lib/components/extensions/YoutubeNode';
import { isBookmarkableUrl } from '$lib/utils/bookmark-card';

/** 段落1つ分の情報を取り出す（リンクだけの段落かどうかの判定に使う） */
function singleLinkBlock(node: PMNode) {
	if (node.childCount !== 1) return null;
	const child = node.firstChild;
	if (!child?.isText) return null;
	const text = (child.text || '').trim();
	if (!text) return null;
	const href = child.marks.find((mark) => mark.type.name === 'link')?.attrs?.href;
	return { text, href: typeof href === 'string' ? href : null };
}

/**
 * 対象ブロックがリンク1つだけなら、そのブロックをカードに置き換える。
 * 他のテキストが混ざっている場合は何もせず false を返す（本文を壊さない）。
 */
export function replaceBlockWithBookmarkCard(
	ed: Editor,
	pos: number,
	url: string,
	title = ''
): boolean {
	const { state } = ed;
	const node = state.doc.nodeAt(pos);
	if (!node || !state.schema.nodes.bookmark) return false;

	const link = singleLinkBlock(node);
	if (!link) return false;
	if (link.href && link.href !== url) return false;
	if (!link.href && link.text !== url) return false;

	const card = state.schema.nodes.bookmark.create({ url, title: title || null });
	ed.view.dispatch(state.tr.replaceWith(pos, pos + node.nodeSize, card));
	return true;
}

/**
 * カーソル位置にカードを挿入する。
 * 空の段落にいる場合は段落ごと置き換える（空段落が上に残らないように）。
 */
export function insertBookmarkCardAtSelection(ed: Editor, url: string): void {
	if (!isBookmarkableUrl(url) || !ed.state.schema.nodes.bookmark) return;

	const { state } = ed;
	const block = state.selection.$from.parent;
	const card = state.schema.nodes.bookmark.create({ url, title: null });

	if (block.type.name === 'paragraph' && block.content.size === 0) {
		const pos = state.selection.$from.before(state.selection.$from.depth);
		ed.view.dispatch(state.tr.replaceWith(pos, pos + block.nodeSize, card));
		ed.commands.focus();
		return;
	}
	ed.chain().focus().insertContent(card).run();
}

/** 既存のカードのタイトルを更新する（非同期のOGP取得後に呼ぶ） */
export function setBookmarkTitle(ed: Editor, url: string, title: string): void {
	if (!title) return;
	let found = -1;
	ed.state.doc.descendants((node, pos) => {
		if (found >= 0) return false;
		if (node.type.name === 'bookmark' && node.attrs.url === url) {
			found = pos;
			return false;
		}
		return true;
	});
	if (found < 0) return;
	const node = ed.state.doc.nodeAt(found);
	if (!node || node.attrs.title === title) return;
	ed.view.dispatch(ed.state.tr.setNodeMarkup(found, undefined, { ...node.attrs, title }));
}

/**
 * 「リンクだけの段落」をすべてカードに置き換える（表示だけ。保存内容は変えない）。
 * 文中にリンクが混ざっている段落は対象外。YouTubeは埋め込みノードを優先する。
 */
export function normalizeBookmarkBlocks(ed: Editor): void {
	const { state } = ed;
	if (!state.schema.nodes.bookmark) return;

	const targets: { pos: number; size: number; url: string; title: string }[] = [];
	state.doc.descendants((node, pos) => {
		if (node.type.name !== 'paragraph') return;
		const link = singleLinkBlock(node);
		if (!link) return;
		const url = link.href ?? link.text;
		if (!isBookmarkableUrl(url)) return;
		// YouTubeは埋め込みノード（normalizeYoutubeBlocks）が先に処理する
		if (isYoutubeUrl(url) || isYoutubeUrl(link.text)) return;
		targets.push({
			pos,
			size: node.nodeSize,
			url,
			title: link.text === url ? '' : link.text
		});
	});
	if (targets.length === 0) return;

	const tr = state.tr;
	for (const t of targets.reverse()) {
		tr.replaceWith(
			t.pos,
			t.pos + t.size,
			state.schema.nodes.bookmark.create({ url: t.url, title: t.title || null })
		);
	}
	tr.setMeta('addToHistory', false);
	// 読み込み時の表示変換。onUpdate（＝自動保存）を走らせない
	tr.setMeta('preventUpdate', true);
	ed.view.dispatch(tr);
}
