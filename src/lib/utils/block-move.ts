import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { NodeSelection, Selection, TextSelection, type Transaction } from '@tiptap/pm/state';

/**
 * ブロックを上下に移動するショートカット（Ctrl/Cmd + Shift + ↑/↓）。
 *
 * Notion と同じく、カーソルがあるブロックを前/後の兄弟ブロックと入れ替える。
 * - トップレベル: 段落・見出し・コードブロック・引用・表以外のブロックなど doc 直下の兄弟と入れ替える
 * - リスト項目: 同じリストの同じ深さの兄弟項目と入れ替える
 * - 入れ子リストの端にいる時は、親項目の上のレベル（外側リスト）へ項目を出す
 * - トップレベルの端（先頭で↑ / 末尾で↓）は何もしない
 * - 表の中は対象外（セルを入れ替えると表が壊れるため）
 *
 * 修飾キー無しの Shift+↑/↓（文字選択）には触れない。Ctrl/Cmd + Shift + ↑/↓ だけを横取りする。
 */

export type BlockMoveDirection = 'up' | 'down';

const LIST_NODE_NAMES = new Set(['bulletList', 'orderedList', 'taskList']);
const LIST_ITEM_NAMES = new Set(['listItem', 'taskItem']);
const TABLE_NODE_NAMES = new Set(['table', 'tableRow', 'tableCell', 'tableHeader']);

type ListItemKind = 'listItem' | 'taskItem';

/** 移動の単位になるブロック（トップレベルのブロック、またはリスト項目） */
export type BlockTarget = {
	/** ブロックノードの直前の位置 */
	pos: number;
	node: PMNode;
	/** 親ノード（トップレベルなら doc、リスト項目ならそのリスト） */
	parent: PMNode;
	/** 親の中でのインデックス */
	index: number;
	/** リスト項目の時だけその種別。トップレベルのブロックは null */
	listItem: ListItemKind | null;
	/** ブロックノード自身の深さ（doc = 0、トップレベル = 1、リスト項目は 2 以上） */
	depth: number;
};

function isListItemName(name: string): name is ListItemKind {
	return LIST_ITEM_NAMES.has(name);
}

/** taskItem は taskList にしか入らない（listItem は bulletList / orderedList の両方に入る） */
function listMatchesItem(item: ListItemKind, listName: string): boolean {
	return (item === 'taskItem') === (listName === 'taskList');
}

/**
 * Tiptap の trailingNode（最後のブロックの下に自動で足す空行）か。
 * これを次の兄弟として入れ替えると、移動のたびに空段落が増え続けるので下への移動では無視する。
 */
function isTrailingEmptyParagraph(parent: PMNode, index: number, node: PMNode): boolean {
	if (parent.type.name !== 'doc') return false;
	if (index !== parent.childCount - 1) return false;
	return node.type.name === 'paragraph' && node.content.size === 0;
}

/**
 * カーソル位置 pos を含む「移動の単位」を返す。
 * 表の中・対象外の構造なら null。
 */
export function findBlockTarget(doc: PMNode, pos: number): BlockTarget | null {
	const $pos = doc.resolve(pos);

	// 表の中はブロック移動の対象外
	for (let d = $pos.depth; d >= 1; d--) {
		if (TABLE_NODE_NAMES.has($pos.node(d).type.name)) return null;
	}

	// リスト項目の中なら、最も内側のリスト項目が移動単位
	for (let d = $pos.depth; d >= 1; d--) {
		const node = $pos.node(d);
		if (!isListItemName(node.type.name)) continue;
		if (d < 2) return null;
		const parent = $pos.node(d - 1);
		if (!LIST_NODE_NAMES.has(parent.type.name)) return null;
		return {
			pos: $pos.before(d),
			node,
			parent,
			index: $pos.index(d - 1),
			listItem: node.type.name,
			depth: d
		};
	}

	// トップレベルのブロック（doc 直下）
	if ($pos.depth >= 1) {
		return {
			pos: $pos.before(1),
			node: $pos.node(1),
			parent: doc,
			index: $pos.index(0),
			listItem: null,
			depth: 1
		};
	}

	// ブロック境界（NodeSelection など）で深さ 0 の時
	if ($pos.nodeAfter) {
		const node = $pos.nodeAfter;
		return {
			pos: $pos.pos,
			node,
			parent: doc,
			index: $pos.index(0),
			listItem: isListItemName(node.type.name) ? node.type.name : null,
			depth: 1
		};
	}
	if ($pos.nodeBefore) {
		const node = $pos.nodeBefore;
		return {
			pos: $pos.pos - node.nodeSize,
			node,
			parent: doc,
			index: Math.max(0, $pos.index(0) - 1),
			listItem: isListItemName(node.type.name) ? node.type.name : null,
			depth: 1
		};
	}
	return null;
}

/**
 * NodeSelection の時の移動単位。選択ノード自身の親が doc かリストの時だけ兄弟として移動できる。
 */
function findNodeSelectionTarget(doc: PMNode, selection: NodeSelection): BlockTarget | null {
	const node = selection.node;
	if (TABLE_NODE_NAMES.has(node.type.name)) return null;
	const $pos = doc.resolve(selection.from);
	const parent = $pos.parent;
	const itemKind = isListItemName(node.type.name) ? node.type.name : null;

	if (itemKind) {
		if (!LIST_NODE_NAMES.has(parent.type.name)) return null;
		if (!listMatchesItem(itemKind, parent.type.name)) return null;
	} else if (parent.type.name !== 'doc') {
		return null;
	}

	return {
		pos: selection.from,
		node,
		parent,
		index: $pos.index($pos.depth),
		listItem: itemKind,
		depth: $pos.depth + 1
	};
}

/**
 * 入れ子リストの端にいる項目を、親項目と同じ並び（外側リスト）へ出す。
 * 入れ子でない・型が合わない時は null を返し、何もしない。
 *
 * 例: [a [a1, a2], b] で a1 を ↑ → [a1, a, b]（a の中の子リストから出して a の前に出す）
 */
function liftOutOfNestedList(
	doc: PMNode,
	tr: Transaction,
	target: BlockTarget,
	direction: BlockMoveDirection
): number | null {
	const depth = target.depth;
	if (depth < 3) return null;
	const $at = doc.resolve(target.pos);

	// 親リスト（depth - 1）の親がリスト項目、その親が外側リストなら「入れ子」
	const outerItem = $at.node(depth - 2);
	if (!isListItemName(outerItem.type.name)) return null;
	const outerList = $at.node(depth - 3);
	if (!LIST_NODE_NAMES.has(outerList.type.name)) return null;
	if (!target.listItem || !listMatchesItem(target.listItem, outerList.type.name)) return null;

	const innerList = $at.node(depth - 1);
	const innerListPos = $at.before(depth - 1);
	const outerItemPos = $at.before(depth - 2);
	const blockStart = target.pos;
	const blockEnd = blockStart + target.node.nodeSize;

	// 項目が子リストの最後の1つなら、空のリストを残さないようリストごと消す
	if (innerList.childCount === 1) {
		tr.delete(innerListPos, innerListPos + innerList.nodeSize);
	} else {
		tr.delete(blockStart, blockEnd);
	}

	if (direction === 'up') {
		// 親項目の直前（同じ外側リスト）へ
		tr.insert(outerItemPos, target.node);
		return outerItemPos;
	}

	// 親項目の直後へ（削除後の文書で親項目のサイズを見る）
	const currentOuter = tr.doc.nodeAt(outerItemPos);
	if (!currentOuter) return null;
	const insertPos = outerItemPos + currentOuter.nodeSize;
	tr.insert(insertPos, target.node);
	return insertPos;
}

/**
 * カーソル/選択を含むブロックを1つ上/下に移動する。
 * 複数ブロックにまたがる選択は、同じ親の中の兄弟ブロックをまとめて移動する。
 * 動かせた時だけ true を返す（端にいる・異なるコンテナにまたがる選択などは何も変更せず false）。
 *
 * 選択は移動後のブロック内の同じ位置へ追従させる。
 */
export function moveBlockAtSelection(editor: Editor, direction: BlockMoveDirection): boolean {
	if (!editor.isEditable) return false;
	const { state } = editor;
	const { selection } = state;

	let target: BlockTarget | null;
	let endTarget: BlockTarget | null = null;
	if (selection instanceof NodeSelection) {
		target = findNodeSelectionTarget(state.doc, selection);
	} else if (selection instanceof TextSelection) {
		target = findBlockTarget(state.doc, selection.from);
		if (target && selection.to > selection.from) {
			endTarget = findBlockTarget(state.doc, selection.to);
		}
	} else {
		return false;
	}
	if (!target) return false;
	if (target.node.type.name === 'table') return false;

	const parent = target.parent;
	const startIndex = target.index;
	let endIndex = startIndex;

	if (endTarget && endTarget.pos !== target.pos) {
		if (endTarget.parent !== parent || endTarget.depth !== target.depth) {
			// 異なるコンテナ（段落→リスト項目など）にまたがる選択は動かさない
			return false;
		}
		if (endTarget.listItem !== target.listItem || endTarget.index < startIndex) return false;
		endIndex = endTarget.index;
	}

	// 移動する兄弟ブロックのまとまり（単一ブロックなら1つ）
	const groupStart = target.pos;
	let groupEnd = groupStart;
	const groupNodes: PMNode[] = [];
	for (let i = startIndex; i <= endIndex; i++) {
		const child = parent.child(i);
		groupNodes.push(child);
		groupEnd += child.nodeSize;
	}
	if (selection.from < groupStart || selection.to > groupEnd) return false;

	const tr = state.tr;
	// まとまりの中での選択の相対位置（移動しても中身は変わらないので同じ値で追従できる）
	const relFrom = selection.from - groupStart;
	const relTo = selection.to - groupStart;

	const prevIndex = startIndex - 1;
	const nextIndex = endIndex + 1;
	let newPos: number | null = null;

	if (direction === 'up' && prevIndex >= 0) {
		// 直前の兄弟と入れ替える: [prev, group] → [group, prev]
		const prev = parent.child(prevIndex);
		const prevPos = groupStart - prev.nodeSize;
		tr.delete(groupStart, groupEnd);
		tr.insert(prevPos, groupNodes);
		newPos = prevPos;
	} else if (direction === 'down' && nextIndex < parent.childCount) {
		// 直後の兄弟と入れ替える: [group, next] → [next, group]
		const next = parent.child(nextIndex);
		if (!isTrailingEmptyParagraph(parent, nextIndex, next)) {
			tr.delete(groupStart, groupEnd);
			const insertPos = groupStart + next.nodeSize;
			tr.insert(insertPos, groupNodes);
			newPos = insertPos;
		}
	} else if (target.listItem && endIndex === startIndex) {
		// リストの端: 入れ子なら親のレベルへ出す。トップレベルの端は何もしない
		newPos = liftOutOfNestedList(state.doc, tr, target, direction);
	}

	if (newPos == null) return false;

	if (selection instanceof NodeSelection) {
		const selectedPos = newPos + relFrom;
		const movedNode = tr.doc.nodeAt(selectedPos);
		if (movedNode && NodeSelection.isSelectable(movedNode)) {
			tr.setSelection(NodeSelection.create(tr.doc, selectedPos));
		} else {
			tr.setSelection(Selection.near(tr.doc.resolve(selectedPos)));
		}
	} else {
		tr.setSelection(TextSelection.create(tr.doc, newPos + relFrom, newPos + relTo));
	}
	tr.scrollIntoView();
	editor.view.dispatch(tr);
	return true;
}

/**
 * エディタの keydown から呼ぶ Ctrl/Cmd + Shift + ↑/↓ のブロック移動。
 * ショートカットとして消費した時だけ true を返す（preventDefault も行う）。
 * 端にいる・表の中などで動かせない時もブラウザの文字選択に奪われないよう消費する。
 */
export function handleBlockMoveKeyDown(editor: Editor, e: KeyboardEvent): boolean {
	if (!(e.ctrlKey || e.metaKey) || !e.shiftKey || e.altKey) return false;
	if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return false;
	if (e.isComposing) return false;
	if (!editor.isEditable) return false;
	const target = e.target as Node | null;
	if (target && !editor.view.dom.contains(target)) return false;

	e.preventDefault();
	e.stopPropagation();
	moveBlockAtSelection(editor, e.key === 'ArrowUp' ? 'up' : 'down');
	return true;
}
