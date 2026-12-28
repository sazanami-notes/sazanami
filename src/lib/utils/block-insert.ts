import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';

import { insertTableAtBlock } from '$lib/utils/table-block';

/**
 * ブロックの種類（＋ボタンの挿入メニューで追加できるもの）。
 * 変換メニュー（block-menu）とは別に、指定ブロックの直後へ新規ブロックを挿入する。
 */
export type BlockInsertId =
	| 'paragraph'
	| 'h1'
	| 'h2'
	| 'h3'
	| 'bulletList'
	| 'orderedList'
	| 'taskList'
	| 'blockquote'
	| 'codeBlock'
	| 'divider'
	| 'table';

/**
 * pos が入れ子（リスト項目の中など）のとき、それを含む最上位ブロックの位置を返す。
 * 入れ子の位置にそのまま挿入するとスキーマ違反になるため、トップレベルの兄弟として差し込む。
 */
export function topLevelBlockPos(doc: PMNode, pos: number): number {
	const resolved = doc.resolve(pos);
	if (resolved.depth <= 1) return pos;
	return resolved.before(1);
}

/** 挿入するブロックのProseMirror JSON。table・image・bookmarkは別経路で扱う */
export function blockInsertJSON(type: BlockInsertId): Record<string, unknown> | null {
	switch (type) {
		case 'paragraph':
			return { type: 'paragraph' };
		case 'h1':
			return { type: 'heading', attrs: { level: 1 } };
		case 'h2':
			return { type: 'heading', attrs: { level: 2 } };
		case 'h3':
			return { type: 'heading', attrs: { level: 3 } };
		case 'bulletList':
			return {
				type: 'bulletList',
				content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }]
			};
		case 'orderedList':
			return {
				type: 'orderedList',
				content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }]
			};
		case 'taskList':
			return {
				type: 'taskList',
				content: [{ type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph' }] }]
			};
		case 'blockquote':
			return { type: 'blockquote', content: [{ type: 'paragraph' }] };
		case 'codeBlock':
			return { type: 'codeBlock' };
		case 'divider':
			return { type: 'horizontalRule' };
		default:
			return null;
	}
}

/**
 * 指定ブロックの位置にノードを差し込む。
 * 空の段落ならその段落を置き換え、中身のあるブロックなら直後に挿入する（Notionの＋ボタン相当）。
 */
function insertNodeAtBlock(editor: Editor, pos: number, json: Record<string, unknown>): boolean {
	const { doc } = editor.state;
	const targetPos = topLevelBlockPos(doc, pos);
	const node = doc.nodeAt(targetPos);
	if (!node) return false;

	const isEmptyParagraph = node.type.name === 'paragraph' && node.content.size === 0;
	if (isEmptyParagraph) {
		return editor
			.chain()
			.focus()
			.insertContentAt({ from: targetPos, to: targetPos + node.nodeSize }, json)
			.run();
	}
	return editor
		.chain()
		.focus()
		.insertContentAt(targetPos + node.nodeSize, json)
		.run();
}

/** 指定ブロックの直後に新しいブロックを挿入する（表は3x3・ヘッダー行あり） */
export function insertBlockAfter(editor: Editor, pos: number, type: BlockInsertId): boolean {
	if (type === 'table') {
		const targetPos = topLevelBlockPos(editor.state.doc, pos);
		return insertTableAtBlock(editor, targetPos);
	}
	const json = blockInsertJSON(type);
	if (!json) return false;
	return insertNodeAtBlock(editor, pos, json);
}

/** 指定ブロックの直後に画像ブロックを挿入する（＋メニューの画像アップロード経路） */
export function insertImageAtBlock(editor: Editor, pos: number, src: string, alt = ''): boolean {
	return insertNodeAtBlock(editor, pos, { type: 'image', attrs: { src, alt } });
}
