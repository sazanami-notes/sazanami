import type { Editor } from '@tiptap/core';

export type InsertTableOptions = { rows?: number; cols?: number; withHeaderRow?: boolean };

/** pos を囲む表の直下の位置を返す。表の外なら null */
export function enclosingTablePos(editor: Editor, pos: number): number | null {
	const resolved = editor.state.doc.resolve(pos);
	for (let depth = resolved.depth; depth > 0; depth -= 1) {
		if (resolved.node(depth).type.name === 'table') return resolved.before(depth);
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
