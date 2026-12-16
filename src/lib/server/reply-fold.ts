// タイムラインのリプライを親メモの本文に折り畳む（Box移動時）。
//
// リプライは親と別ノート（parentId付き）として保存されるため、親だけを
// status='box' に移すとリプライはタイムラインに残り、Boxのノートからは
// 見えなくなってしまう。移動のタイミングで子孫リプライの本文を親の末尾に
// 取り込み、子メモは削除して「1ノート1本文」に寄せる。
import { and, eq, inArray } from 'drizzle-orm';

import { db } from '$lib/server/db';
import { notes } from '$lib/server/db/schema';

export type ReplyRow = {
	id: string;
	parentId: string | null;
	content: string | null;
	createdAt: Date;
	updatedAt: Date;
};

export type FoldResult = {
	/** 親の本文に追記した折り畳みテキスト（子が無ければ null） */
	appended: string | null;
	/** 折り畳んだ子孫ノートの件数 */
	foldedCount: number;
	/** 削除した子孫ノートのID */
	deletedIds: string[];
};

/**
 * 引用ブロックとして子孫リプライを折り畳む。表示順（新しい順・深さ優先）で並べ、
 * 深さに応じて引用のネストを増やす。孫以降も親子関係が分かるようインデントする。
 */
export function buildFoldedReplies(rows: ReplyRow[], rootId: string): string {
	const childrenByParent = new Map<string, ReplyRow[]>();
	for (const row of rows) {
		if (!row.parentId) continue;
		const siblings = childrenByParent.get(row.parentId) ?? [];
		siblings.push(row);
		childrenByParent.set(row.parentId, siblings);
	}
	// 表示順と同じく新しい順（作成が新しいものを先に）
	for (const siblings of childrenByParent.values()) {
		siblings.sort((a, b) => +b.createdAt - +a.createdAt || (a.id < b.id ? 1 : -1));
	}

	const lines: string[] = [];
	const visit = (parentId: string, depth: number) => {
		for (const child of childrenByParent.get(parentId) ?? []) {
			const body = (child.content ?? '').trim();
			if (body) {
				for (const line of body.split(/\r?\n/)) {
					lines.push(`${'> '.repeat(depth)}${line}`.trimEnd());
				}
			}
			visit(child.id, depth + 1);
		}
	};
	visit(rootId, 1);
	return lines.join('\n');
}

/**
 * rootId の子孫（本人のノートのみ）を集める。循環参照があっても無限ループしない。
 */
export async function collectDescendants(userId: string, rootId: string): Promise<ReplyRow[]> {
	const all = await db
		.select({
			id: notes.id,
			parentId: notes.parentId,
			content: notes.content,
			createdAt: notes.createdAt,
			updatedAt: notes.updatedAt
		})
		.from(notes)
		.where(eq(notes.userId, userId));

	const byParent = new Map<string, ReplyRow[]>();
	for (const row of all) {
		if (!row.parentId) continue;
		const siblings = byParent.get(row.parentId) ?? [];
		siblings.push(row);
		byParent.set(row.parentId, siblings);
	}

	const result: ReplyRow[] = [];
	const seen = new Set<string>([rootId]);
	const queue = [rootId];
	while (queue.length > 0) {
		const current = queue.shift() as string;
		for (const child of byParent.get(current) ?? []) {
			if (seen.has(child.id)) continue;
			seen.add(child.id);
			result.push(child);
			queue.push(child.id);
		}
	}
	return result;
}

/**
 * 親ノートの本文末尾に子孫リプライを引用として追記し、子孫ノートを削除する。
 * 呼び出し側で親の status 変更と同一リクエスト内で実行すること。
 * 親本文が空でも追記はそのまま末尾に付く（先頭の余分な空行は入れない）。
 */
export async function foldRepliesIntoParent(
	userId: string,
	rootId: string,
	parentContent: string | null
): Promise<FoldResult> {
	const descendants = await collectDescendants(userId, rootId);
	if (descendants.length === 0) {
		return { appended: null, foldedCount: 0, deletedIds: [] };
	}

	const folded = buildFoldedReplies(descendants, rootId);
	const base = parentContent ?? '';
	const appended = folded ? `\n\n${folded}` : null;
	const nextContent = appended ? `${base}${appended}` : base;

	if (appended) {
		await db
			.update(notes)
			.set({ content: nextContent, contentDoc: null, updatedAt: new Date() })
			.where(and(eq(notes.id, rootId), eq(notes.userId, userId)));
	}

	const deletedIds = descendants.map((d) => d.id);
	await db.delete(notes).where(and(inArray(notes.id, deletedIds), eq(notes.userId, userId)));

	return { appended, foldedCount: descendants.length, deletedIds };
}
