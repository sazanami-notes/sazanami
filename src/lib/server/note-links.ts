// src/lib/server/note-links.ts
// ノート詳細のリンクパネル（1-hop / 被リンク / 2-hop）を組み立てる。
//
// 以前は `/api/notes/[id]/links` をページの load から fetch していたが、
// Cloudflare Workers + リモートTurso では「内部HTTP呼び出し＋その中での
// セッション再解決」が丸ごと画面表示の待ち時間になっていた。
// ここにロジックを置き、APIルートとページ load の両方から直接呼ぶ。
import { and, eq, inArray, not, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';

import { db } from '$lib/server/db';
import { noteLinks, notes, noteTags, tags } from '$lib/server/db/schema';
import { getBroadcastMode, publicNoteCondition } from '$lib/server/broadcast-mode';
import type { Note } from '$lib/types';

export type NoteLinksResult = {
	oneHopLinks: Note[];
	backlinks: Note[];
	twoHopLinks: Note[];
};

/** リンクが1本も無いときの戻り値（呼び出し側で共有しても壊れないよう毎回作る） */
export function emptyNoteLinks(): NoteLinksResult {
	return { oneHopLinks: [], backlinks: [], twoHopLinks: [] };
}

/**
 * 2-hop の上限。
 * 2-hop は「1-hopの各ノートがさらにリンクしているノート」で、本文のリンクが増えると
 * 行数が掛け算で膨らむ（DB往復1回で数百行返ることもある）。
 * パネルは一覧の補助なので、起点を絞り総件数も上限で切る。
 */
const TWO_HOP_MAX_SOURCES = 12;
const TWO_HOP_MAX_TOTAL = 60;

/** 起点ノートを本人が所有しているか（他人のノートは存在自体を隠すため 404 判定に使う） */
export async function isNoteOwner(userId: string, noteId: string): Promise<boolean> {
	const owned = await db
		.select({ id: notes.id })
		.from(notes)
		.where(and(eq(notes.id, noteId), eq(notes.userId, userId)))
		.limit(1);
	return owned.length > 0;
}

/**
 * ノートID群にタグをまとめて付ける。
 * 1-hop と backlinks で別々に問い合わせていたのを1クエリに統合する（DB往復を減らす）。
 */
async function fetchTagMap(noteIds: string[]): Promise<Map<string, string[]>> {
	const map = new Map<string, string[]>();
	const uniqueIds = [...new Set(noteIds)];
	if (uniqueIds.length === 0) return map;

	const rows = await db
		.select({ noteId: noteTags.noteId, tagName: tags.name })
		.from(noteTags)
		.innerJoin(tags, eq(noteTags.tagId, tags.id))
		.where(inArray(noteTags.noteId, uniqueIds));

	for (const row of rows) {
		const list = map.get(row.noteId);
		if (list) list.push(row.tagName);
		else map.set(row.noteId, [row.tagName]);
	}
	return map;
}

function withTags(
	noteRecords: (typeof notes.$inferSelect)[],
	tagMap: Map<string, string[]>
): Note[] {
	return noteRecords.map((n) => ({ ...n, tags: tagMap.get(n.id) ?? [] }) as Note);
}

/**
 * リンクパネル用のデータを取得する。
 * 所有チェックはしない（APIルートは isNoteOwner を先に呼ぶ。ページは取得済みのノートで確認済み）。
 */
export async function getNoteLinks(userId: string, noteId: string): Promise<NoteLinksResult> {
	const targetNote = alias(notes, 'targetNote');
	const sourceNote = alias(notes, 'sourceNote');

	// 配信モード中は「出てくる相手側」だけを公開ノートに絞る（起点ノートは絞らない）
	const broadcastMode = await getBroadcastMode(userId);
	const broadcastFilter: SQL[] = broadcastMode ? [publicNoteCondition(targetNote)] : [];
	const backlinkFilter: SQL[] = broadcastMode ? [publicNoteCondition(sourceNote)] : [];

	// 1-hop と backlinks は互いに独立なので並列に取得する（DB往復を直列に重ねない）
	const [oneHopLinksData, backlinksData] = await Promise.all([
		db
			.select({ note: targetNote })
			.from(noteLinks)
			.innerJoin(targetNote, eq(noteLinks.targetNoteId, targetNote.id))
			.where(and(eq(noteLinks.sourceNoteId, noteId), ...broadcastFilter)),
		db
			.select({ note: sourceNote })
			.from(noteLinks)
			.innerJoin(sourceNote, eq(noteLinks.sourceNoteId, sourceNote.id))
			.where(and(eq(noteLinks.targetNoteId, noteId), ...backlinkFilter))
	]);

	// タグは 1-hop と backlinks をまとめて1クエリで引く
	const firstHopTagMap = await fetchTagMap([
		...oneHopLinksData.map((d) => d.note.id),
		...backlinksData.map((d) => d.note.id)
	]);

	// 2-hop: 起点IDは取得済みの1-hop結果から作る（同じ note_links を二度引かない）
	const oneHopLinkTargetIds = [...new Set(oneHopLinksData.map((d) => d.note.id))].slice(
		0,
		TWO_HOP_MAX_SOURCES
	);

	let twoHopLinksData: { note: typeof notes.$inferSelect }[] = [];
	if (oneHopLinkTargetIds.length > 0) {
		const twoHopTargetNote = alias(notes, 'twoHopTargetNote');
		twoHopLinksData = await db
			.select({ note: twoHopTargetNote })
			.from(noteLinks)
			.innerJoin(twoHopTargetNote, eq(noteLinks.targetNoteId, twoHopTargetNote.id))
			.where(
				and(
					inArray(noteLinks.sourceNoteId, oneHopLinkTargetIds),
					not(eq(noteLinks.targetNoteId, noteId)), // Exclude links back to the original note
					not(inArray(noteLinks.targetNoteId, oneHopLinkTargetIds)), // Exclude direct 1-hop links
					...(broadcastMode ? [publicNoteCondition(twoHopTargetNote)] : [])
				)
			)
			// 件数が読めないので上限を切る。並びは環境依存にしない（切り口を安定させる）
			.orderBy(noteLinks.sourceNoteId, twoHopTargetNote.id)
			.limit(TWO_HOP_MAX_TOTAL);
	}

	const twoHopTagMap = await fetchTagMap(twoHopLinksData.map((d) => d.note.id));

	// Deduplicate 2-hop links
	const uniqueTwoHopLinks = new Map<string, Note>();
	withTags(
		twoHopLinksData.map((d) => d.note),
		twoHopTagMap
	).forEach((link) => {
		uniqueTwoHopLinks.set(link.slug, link);
	});

	return {
		oneHopLinks: withTags(
			oneHopLinksData.map((d) => d.note),
			firstHopTagMap
		),
		backlinks: withTags(
			backlinksData.map((d) => d.note),
			firstHopTagMap
		),
		twoHopLinks: Array.from(uniqueTwoHopLinks.values())
	};
}
