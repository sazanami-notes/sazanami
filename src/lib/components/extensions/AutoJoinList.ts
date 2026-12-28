import { Extension } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { NodeSelection, Plugin, PluginKey, Selection, TextSelection } from '@tiptap/pm/state';
import { Mapping, canJoin } from '@tiptap/pm/transform';

const LIST_NODE_NAMES = new Set(['bulletList', 'orderedList', 'taskList']);

/** リスト結合の対象にしないコンテナ（中にあるリストは触らない） */
function isIgnoredContainer(node: PMNode): boolean {
	return (
		node.type.name === 'table' || node.type.name === 'codeBlock' || node.type.spec.code === true
	);
}

function isList(node: PMNode): boolean {
	return LIST_NODE_NAMES.has(node.type.name);
}

/** 中身の無い段落（空白文字だけの段落は中身ありとして扱う） */
function isEmptyParagraph(node: PMNode): boolean {
	return node.type.name === 'paragraph' && node.content.size === 0;
}

type JoinCandidate = {
	/** 削除する空段落群の開始位置（前側リストの直後） */
	gapFrom: number;
	/** 削除する空段落群の終了位置（後ろ側リストの開始位置） */
	gapTo: number;
};

/**
 * 同じ親の下で「同種・同属性のリスト → 空段落（1つ以上）→ 同種・同属性のリスト」に
 * なっている箇所を集める。入れ子のリストも同じ親の兄弟同士なら対象。
 */
function collectJoinCandidates(doc: PMNode): JoinCandidate[] {
	const candidates: JoinCandidate[] = [];

	const scan = (parent: PMNode, contentStart: number) => {
		if (isIgnoredContainer(parent)) return;
		const children: { node: PMNode; pos: number }[] = [];
		parent.forEach((child, offset) => {
			children.push({ node: child, pos: contentStart + offset });
		});

		for (let i = 0; i < children.length; i++) {
			const current = children[i];
			if (!isList(current.node)) continue;
			let j = i + 1;
			while (j < children.length && isEmptyParagraph(children[j].node)) j++;
			if (j >= children.length) continue;
			const next = children[j];
			if (
				!isList(next.node) ||
				next.node.type.name !== current.node.type.name ||
				!next.node.sameMarkup(current.node)
			) {
				continue;
			}
			candidates.push({
				gapFrom: current.pos + current.node.nodeSize,
				gapTo: next.pos
			});
		}

		for (const child of children) {
			scan(child.node, child.pos + 1);
		}
	};

	scan(doc, 0);
	return candidates;
}

/** 変更前のドキュメントで、その位置が同種リスト同士の境界だったか */
function wasAdjacentListBoundary(doc: PMNode, pos: number): boolean {
	if (pos < 0 || pos > doc.content.size) return false;
	try {
		const $pos = doc.resolve(pos);
		const before = $pos.nodeBefore;
		const after = $pos.nodeAfter;
		return (
			!!before && !!after && isList(before) && isList(after) && before.type.name === after.type.name
		);
	} catch {
		return false;
	}
}

/** トランザクション後の選択が、そのまま dispatch できる有効な状態か */
function isValidSelection(doc: PMNode, selection: Selection): boolean {
	try {
		if (selection.from < 0 || selection.to > doc.content.size) return false;
		const $from = doc.resolve(selection.from);
		const $to = doc.resolve(selection.to);
		if (selection instanceof TextSelection) {
			return $from.parent.inlineContent && $to.parent.inlineContent;
		}
		if (selection instanceof NodeSelection) {
			const node = doc.nodeAt(selection.from);
			return !!node && node.eq(selection.node);
		}
		return true;
	} catch {
		return false;
	}
}

/**
 * リストの下に空段落を挟んで新しいリストを書き始めた時、空段落を消して直前の
 * 同種・同属性のリストへ自動結合する。bulletList / orderedList / taskList に対応。
 */
export const AutoJoinList = Extension.create({
	name: 'autoJoinList',

	addProseMirrorPlugins() {
		return [
			new Plugin({
				key: new PluginKey('autoJoinList'),
				appendTransaction: (transactions, oldState, newState) => {
					// 選択だけの変更では動かさない
					if (!transactions.some((transaction) => transaction.docChanged)) return null;

					const candidates = collectJoinCandidates(newState.doc);
					if (candidates.length === 0) return null;

					const mapping = new Mapping();
					for (const transaction of transactions) mapping.appendMapping(transaction.mapping);
					const inverseMapping = mapping.invert();

					const tr = newState.tr;
					const applied: JoinCandidate[] = [];
					// 後ろから処理して、前側の位置が変わらないようにする
					const sorted = [...candidates].sort((a, b) => b.gapFrom - a.gapFrom);
					for (const candidate of sorted) {
						// 隙間が無く隣り合っているリストは、元から隣り合っていた（Tab で
						// 分断リストを扱う等）なら自動結合しない。新しくリストが作られた時だけ繋ぐ
						if (candidate.gapFrom === candidate.gapTo) {
							if (wasAdjacentListBoundary(oldState.doc, inverseMapping.map(candidate.gapFrom, 1))) {
								continue;
							}
						}
						// 空段落を消した状態で結合可能かを確認してから削除する
						const probe =
							candidate.gapFrom === candidate.gapTo
								? { doc: newState.doc }
								: newState.tr.delete(candidate.gapFrom, candidate.gapTo);
						if (!canJoin(probe.doc, candidate.gapFrom)) continue;
						if (candidate.gapFrom !== candidate.gapTo) {
							tr.delete(candidate.gapFrom, candidate.gapTo);
						}
						tr.join(candidate.gapFrom);
						applied.push(candidate);
					}
					if (applied.length === 0) return null;

					const original = newState.selection;
					const insideGap = applied.find(
						(candidate) =>
							(original.from >= candidate.gapFrom && original.from <= candidate.gapTo) ||
							(original.to >= candidate.gapFrom && original.to <= candidate.gapTo)
					);
					if (insideGap) {
						// 消した空段落にカーソルがあった場合は、結合後の直前リスト末尾へ移す
						const mapped = tr.mapping.map(insideGap.gapFrom);
						tr.setSelection(Selection.near(tr.doc.resolve(mapped), -1));
					} else if (!isValidSelection(tr.doc, tr.selection)) {
						const pos = Math.min(Math.max(tr.selection.from, 0), tr.doc.content.size);
						tr.setSelection(Selection.near(tr.doc.resolve(pos), 1));
					}

					return tr;
				}
			})
		];
	}
});
