import type { Editor } from '@tiptap/core';

export type InsertTableOptions = { rows?: number; cols?: number; withHeaderRow?: boolean };

export type TableInfo = { pos: number; rows: number; cols: number };

export type TableOperationId =
	| 'addRowBefore'
	| 'addRowAfter'
	| 'addColumnBefore'
	| 'addColumnAfter'
	| 'deleteRow'
	| 'deleteColumn'
	| 'deleteTable';

/** 行が1行・列が1列のときは削除を無効にする（表そのものが消えるため） */
export function isTableOperationDisabled(
	id: TableOperationId,
	info: Pick<TableInfo, 'rows' | 'cols'> | null
): boolean {
	if (!info) return true;
	if (id === 'deleteRow') return info.rows <= 1;
	if (id === 'deleteColumn') return info.cols <= 1;
	return false;
}

/** pos を囲む表の直下の位置を返す。表の外なら null */
export function enclosingTablePos(editor: Editor, pos: number): number | null {
	const resolved = editor.state.doc.resolve(pos);
	for (let depth = resolved.depth; depth > 0; depth -= 1) {
		if (resolved.node(depth).type.name === 'table') return resolved.before(depth);
	}
	return null;
}

/**
 * カーソル位置を囲む表の行数・列数と位置を返す（表の外なら null）。
 * 列数はセルの colspan を考慮して最大値で数える。
 */
export function activeTableInfo(
	editor: Editor,
	pos: number = editor.state.selection.from
): TableInfo | null {
	const resolved = editor.state.doc.resolve(pos);
	for (let depth = resolved.depth; depth > 0; depth -= 1) {
		const node = resolved.node(depth);
		if (node.type.name === 'table') {
			let cols = 0;
			node.forEach((row) => {
				cols = Math.max(cols, row.childCount);
			});
			return { pos: resolved.before(depth), rows: node.childCount, cols };
		}
	}
	return null;
}

/**
 * ブロックハンドルのメニューから表を挿入する。
 * 空の段落はその段落を置き換え、中身のあるブロックの直後に差し込む。
 * 表の中から実行した時は入れ子にせず、その表の直後に作る（入れ子の表は
 * GFMパイプテーブルに直せず保存で壊れるため）。
 */
export function insertTableAtBlock(
	editor: Editor,
	pos: number,
	{ rows = 3, cols = 3, withHeaderRow = true }: InsertTableOptions = {}
): boolean {
	const { doc } = editor.state;
	const tablePos = enclosingTablePos(editor, pos);
	if (tablePos !== null) {
		const table = doc.nodeAt(tablePos);
		return editor
			.chain()
			.focus()
			.setTextSelection(tablePos + (table?.nodeSize ?? 0))
			.insertTable({ rows, cols, withHeaderRow })
			.run();
	}

	const node = doc.nodeAt(pos);
	const isEmptyParagraph = node?.type.name === 'paragraph' && node.content.size === 0;
	const chain = isEmptyParagraph
		? editor.chain().focus().setNodeSelection(pos)
		: editor
				.chain()
				.focus()
				.setTextSelection(pos + (node?.nodeSize ?? 0));

	return chain.insertTable({ rows, cols, withHeaderRow }).run();
}

/**
 * 表を削除し、代わりに空の段落を1つ残す。
 * 表が唯一のブロックだった場合に本文が空（＝入力先が無い）になるのを防ぐ。
 */
export function deleteTableWithEmptyParagraph(editor: Editor): boolean {
	const tablePos = enclosingTablePos(editor, editor.state.selection.from);
	if (tablePos === null) return false;

	if (!editor.chain().focus().deleteTable().run()) return false;

	const { doc } = editor.state;
	const nodeAt = doc.nodeAt(tablePos);
	const alreadyEmptyParagraph = nodeAt?.type.name === 'paragraph' && nodeAt.content.size === 0;

	if (alreadyEmptyParagraph) {
		// 表が唯一のブロックだった場合はProseMirrorが空段落を補完している
		editor
			.chain()
			.focus()
			.setTextSelection(tablePos + 1)
			.run();
		return true;
	}

	return editor
		.chain()
		.focus()
		.insertContentAt(tablePos, { type: 'paragraph' })
		.setTextSelection(tablePos + 1)
		.run();
}
