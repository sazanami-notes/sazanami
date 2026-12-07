import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { db } from '$lib/server/db';
import { notes, noteTags, tags } from '$lib/server/db/schema';
import { noteListSelect, listTotalCount } from '$lib/server/db/note-list';
import { and, eq, desc, sql, like, or, inArray, type SQL } from 'drizzle-orm';
import { getSessionCached } from '$lib/server/auth-session';
import { semanticSearch } from '$lib/server/embeddings';
import { getBroadcastMode, publicNoteCondition } from '$lib/server/broadcast-mode';
export const load: PageServerLoad = async ({ request, url, platform }) => {
	const sessionData = await getSessionCached(request.headers);

	if (!sessionData?.session) {
		throw redirect(302, '/login');
	}

	// 配信モード中は公開ノート（公開かつBox）だけを出す
	const broadcastMode = await getBroadcastMode(sessionData.user.id);

	const q = (url.searchParams.get('q') || '').trim();
	const mode = url.searchParams.get('mode') === 'semantic' ? 'semantic' : 'keyword';
	const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10));
	const limit = 20;
	const offset = (page - 1) * limit;

	// 意味検索（埋め込みが使える環境のみ）。ページングはせず上位N件を返す。
	const ai = platform?.env?.AI;
	if (q && mode === 'semantic' && ai) {
		const hits = await semanticSearch(ai, sessionData.user.id, q, 30);
		if (hits.length === 0) {
			return {
				q,
				mode,
				semanticAvailable: true,
				notes: [],
				pagination: { page: 1, limit: 30, total: 0, totalPages: 1 }
			};
		}

		const rows = await db
			.select({ ...noteListSelect })
			.from(notes)
			.leftJoin(noteTags, eq(notes.id, noteTags.noteId))
			.leftJoin(tags, eq(noteTags.tagId, tags.id))
			.where(
				and(
					eq(notes.userId, sessionData.user.id),
					inArray(
						notes.id,
						hits.map((hit) => hit.id)
					),
					...(broadcastMode ? [publicNoteCondition()] : [])
				)
			)
			.groupBy(notes.id);

		const byId = new Map(rows.map((row) => [row.id, row]));
		const ordered = hits.flatMap((hit) => {
			const row = byId.get(hit.id);
			if (!row) return [];
			return [
				{
					...row,
					title: row.title ?? '',
					content: row.content ?? '',
					tags: row.tags ? row.tags.split(',') : [],
					score: Number((1 - hit.distance).toFixed(3))
				}
			];
		});

		return {
			q,
			mode,
			semanticAvailable: true,
			notes: ordered,
			pagination: { page: 1, limit: 30, total: ordered.length, totalPages: 1 }
		};
	}

	const conditions: (SQL | undefined)[] = [eq(notes.userId, sessionData.user.id)];
	if (q) {
		conditions.push(or(like(notes.title, `%${q}%`), like(notes.content, `%${q}%`)));
	}
	if (broadcastMode) {
		conditions.push(publicNoteCondition());
	}

	// 総件数は COUNT(*) OVER () で一覧クエリに同梱する（別クエリの1往復を削減）。
	const notesResult = await db
		.select({ ...noteListSelect, totalCount: listTotalCount })
		.from(notes)
		.leftJoin(noteTags, eq(notes.id, noteTags.noteId))
		.leftJoin(tags, eq(noteTags.tagId, tags.id))
		.where(and(...conditions))
		.groupBy(notes.id)
		.orderBy(desc(notes.updatedAt))
		.limit(limit)
		.offset(offset);

	// 範囲外のページでは行が返らずウィンドウ関数の値も取れないため、その時だけ件数を引く
	// （通常のページ表示は1往復のまま）。
	let total = Number(notesResult[0]?.totalCount ?? 0);
	if (notesResult.length === 0 && offset > 0) {
		const countResult = await db
			.select({ count: sql<number>`COUNT(*)` })
			.from(notes)
			.where(and(...conditions));
		total = Number(countResult[0]?.count ?? 0);
	}

	const totalPages = Math.max(1, Math.ceil(total / limit));

	const notesWithTags = notesResult.map(({ totalCount: _totalCount, ...note }) => ({
		...note,
		title: note.title ?? '',
		content: note.content ?? '',
		tags: note.tags ? note.tags.split(',') : []
	}));

	return {
		q,
		mode,
		semanticAvailable: Boolean(platform?.env?.AI),
		notes: notesWithTags,
		pagination: {
			page,
			limit,
			total,
			totalPages
		}
	};
};
