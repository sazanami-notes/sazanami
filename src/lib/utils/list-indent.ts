import type { Editor } from '@tiptap/core';
import { TextSelection, type Transaction } from '@tiptap/pm/state';
import { sinkListItem as pmSinkListItem } from '@tiptap/pm/schema-list';
import { canJoin } from '@tiptap/pm/transform';

/** 箇条書き・番号付き・チェックリストの項目種別 */
export type ListItemKind = 'taskItem' | 'listItem';

const LIST_NODE_NAMES = new Set(['bulletList', 'orderedList', 'taskList']);

/** 項目ノードとリストノードの組み合わせが正しいか（taskItem は taskList のみ） */
function listMatchesItem(itemName: string, listName: string): boolean {
	return (itemName === 'taskItem') === (listName === 'taskList');
}

/**
 * 空行で分断されたリストの先頭項目にいる時、直前の兄弟が同じ種類・同じ属性のリストで
 * 結合可能なら、その境界位置を返す。それ以外は null。
 */
function previousJoinableListPos(ed: Editor): number | null {
	const sel = ed.state.selection;
	if (!(sel instanceof TextSelection)) return null;
	const $from = sel.$from;

	// カーソルを含む最も内側のリスト項目
	let itemDepth = -1;
	let itemName = '';
	for (let d = $from.depth; d > 0; d--) {
		const name = $from.node(d).type.name;
		if (name === 'listItem' || name === 'taskItem') {
			itemDepth = d;
			itemName = name;
			break;
		}
	}
	// リストノード（itemDepth - 1）と、その親（itemDepth - 2）が要る
	if (itemDepth < 2) return null;
	const listDepth = itemDepth - 1;
	const listNode = $from.node(listDepth);
	const listName = listNode.type.name;
	if (!LIST_NODE_NAMES.has(listName) || !listMatchesItem(itemName, listName)) return null;
	// リストの先頭項目（index 0）の時だけ、前に分断されたリストを探す
	if ($from.index(listDepth) !== 0) return null;

	const listIndex = $from.index(listDepth - 1);
	if (listIndex <= 0) return null;
	const prev = $from.node(listDepth - 1).child(listIndex - 1);
	// 種類（bullet/ordered/task）や属性（番号付きの開始番号など）が違うリストは結合しない
	if (prev.type.name !== listName || !prev.sameMarkup(listNode)) return null;

	const pos = $from.before(listDepth);
	return canJoin(ed.state.doc, pos) ? pos : null;
}

/**
 * 分断されたリストを直前の同種リストと結合してから、現在の項目を1つ階層を下げる。
 * 結合対象が無い・結合できない時は何もせず false を返す。
 */
function joinPreviousListAndSink(ed: Editor, type: ListItemKind): boolean {
	const pos = previousJoinableListPos(ed);
	if (pos == null) return false;
	const itemType = ed.schema.nodes[type];
	if (!itemType) return false;

	// 結合と sink を1つのトランザクションにまとめる（onUpdate を1回に保つ）
	const { state } = ed;
	const tr = state.tr;
	tr.join(pos);
	const joined = state.apply(tr);
	const sinkTrs: Transaction[] = [];
	const ok = pmSinkListItem(itemType)(joined, (t) => {
		sinkTrs.push(t);
	});
	const sinkTr = sinkTrs[0];
	if (!ok || !sinkTr) return false;
	for (const step of sinkTr.steps) tr.step(step);
	tr.scrollIntoView();
	ed.view.dispatch(tr);
	return true;
}

/**
 * 現在位置のリスト項目種別。コードブロック・表の中は「リスト操作の対象外」として null を返す
 * （Tab を横取りしてリストのインデントにしてしまわないため）。
 */
export function listItemType(ed: Editor): ListItemKind | null {
	if (ed.isActive('codeBlock') || ed.isActive('table')) return null;
	if (ed.isActive('taskItem')) return 'taskItem';
	if (ed.isActive('listItem')) return 'listItem';
	return null;
}

/** 入れ子のリスト項目か（トップレベルの lift はリスト解除になるので「インデントを減らす」には使わない） */
export function isNestedListItem(ed: Editor, type: ListItemKind): boolean {
	const sel = ed.state.selection.$from;
	for (let d = sel.depth; d > 0; d--) {
		if (sel.node(d).type.name === type) {
			const grand = d - 2 >= 0 ? sel.node(d - 2) : null;
			return !!grand && (grand.type.name === 'listItem' || grand.type.name === 'taskItem');
		}
	}
	return false;
}

export function canIndentListItem(ed: Editor, type: ListItemKind): boolean {
	return ed.can().sinkListItem(type);
}

export function canOutdentListItem(ed: Editor, type: ListItemKind): boolean {
	return isNestedListItem(ed, type) && ed.can().liftListItem(type);
}

export function indentListItem(ed: Editor, type: ListItemKind): boolean {
	return ed.chain().focus().sinkListItem(type).run();
}

export function outdentListItem(ed: Editor, type: ListItemKind): boolean {
	if (!isNestedListItem(ed, type)) return false;
	return ed.chain().focus().liftListItem(type).run();
}

function runListIndent(ed: Editor, type: ListItemKind, outdent: boolean): boolean {
	if (outdent) return canOutdentListItem(ed, type) ? outdentListItem(ed, type) : false;
	if (canIndentListItem(ed, type)) return indentListItem(ed, type);
	// 空行で分断されたリストの先頭項目は、直前の同種リストと結合すれば sink できる
	return joinPreviousListAndSink(ed, type);
}

/**
 * エディタの capture フェーズ keydown から呼ぶ Tab / Shift+Tab のリストインデント処理。
 * リスト項目内の時だけイベントを消費して true を返す（コードブロック・表・通常段落では
 * 何もせず false を返し、ブラウザ既定の Tab 移動に任せる）。
 *
 * IME 変換中の Tab は、そのままだと ProseMirror が keydown を無視するためフォーカスだけ
 * 外れてインデントされない。blur→focus で変換を確定させてから同じタスクでインデントする。
 */
export function handleListIndentKeyDown(ed: Editor, e: KeyboardEvent): boolean {
	if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return false;
	const target = e.target as Node | null;
	if (!target || !ed.view.dom.contains(target)) return false;
	if (!(ed.state.selection instanceof TextSelection)) return false;
	const type = listItemType(ed);
	if (!type) return false;

	e.preventDefault();
	e.stopPropagation();

	if (e.isComposing || ed.view.composing) {
		const dom = ed.view.dom;
		dom.blur();
		setTimeout(() => {
			dom.focus();
			const current = listItemType(ed);
			if (current) runListIndent(ed, current, e.shiftKey);
		}, 0);
		return true;
	}

	runListIndent(ed, type, e.shiftKey);
	return true;
}
