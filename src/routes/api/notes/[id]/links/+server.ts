import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { db } from '$lib/server/db';
import { notes, noteLinks, tags, noteTags } from '$lib/server/db/schema';
import { eq, and, not, inArray, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import { getSessionCached } from '$lib/server/auth-session';
import { getBroadcastMode, publicNoteCondition } from '$lib/server/broadcast-mode';
import type { Note } from '$lib/types';

export const GET: RequestHandler = async ({ params, request }) => {
	const session = await getSessionCached(request.headers);
	if (!session?.user) {
		return json({ message: 'Unauthorized' }, { status: 401 });
	}
	const noteId = params.id;
	if (!noteId) {
		return json({ message: 'Note ID is required' }, { status: 400 });
	}

	try {
		// 本人のノート以外は存在自体を隠す（404）。v1 の /api/v1/notes/[id]/links と同じ扱い
		const owned = await db
			.select({ id: notes.id })
			.from(notes)
			.where(and(eq(notes.id, noteId), eq(notes.userId, session.user.id)))
			.limit(1);
		if (owned.length === 0) {
			return json({ message: 'Note not found' }, { status: 404 });
		}

		const attachTags = async (noteRecords: (typeof notes.$inferSelect)[]) => {
			if (noteRecords.length === 0) return [];
			const noteIds = noteRecords.map((r) => r.id);
			const tagsResult = await db
				.select({
					noteId: noteTags.noteId,
					tagName: tags.name
				})
				.from(noteTags)
				.innerJoin(tags, eq(noteTags.tagId, tags.id))
				.where(inArray(noteTags.noteId, noteIds));

			const tagsMap = new Map<string, string[]>();
			for (const row of tagsResult) {
				if (!tagsMap.has(row.noteId)) {
					tagsMap.set(row.noteId, []);
				}
				tagsMap.get(row.noteId)!.push(row.tagName);
			}

			return noteRecords.map((n) => ({
				...n,
				tags: tagsMap.get(n.id) || []
			}));
		};

		// 1-hop と backlinks は互いに独立なので並列に取得する（DB往復を直列に重ねない）
		const targetNote = alias(notes, 'targetNote');
		const sourceNote = alias(notes, 'sourceNote');
		// 配信モード中は「出てくる相手側」だけを公開ノートに絞る（起点ノートは絞らない）
		const broadcastMode = await getBroadcastMode(session.user.id);
		const broadcastFilter: SQL[] = broadcastMode ? [publicNoteCondition(targetNote)] : [];
		const backlinkFilter: SQL[] = broadcastMode ? [publicNoteCondition(sourceNote)] : [];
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

		// タグ付与も互いに独立なのでまとめて待つ
		const [oneHopLinksResult, backlinksResult] = await Promise.all([
			attachTags(oneHopLinksData.map((d) => d.note)),
			attachTags(backlinksData.map((d) => d.note))
		]);

		// 3. Get 2-hop links
		// 起点IDは取得済みの1-hop結果から作る（同じ note_links を二度引かない）
		const oneHopLinkTargetIds = oneHopLinksData.map((d) => d.note.id);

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
				);
		}

		const twoHopLinksRaw = await attachTags(twoHopLinksData.map((d) => d.note));

		// Deduplicate 2-hop links
		const uniqueTwoHopLinks = new Map<string, Note>();
		twoHopLinksRaw.forEach((link) => {
			uniqueTwoHopLinks.set(link.slug, link);
		});

		return json({
			oneHopLinks: oneHopLinksResult,
			backlinks: backlinksResult,
			twoHopLinks: Array.from(uniqueTwoHopLinks.values())
		});
	} catch (error) {
		console.error('Error fetching links from DB:', error);
		return json({ message: 'Internal Server Error' }, { status: 500 });
	}
};
