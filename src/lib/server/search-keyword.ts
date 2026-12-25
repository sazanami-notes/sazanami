// キーワード検索（埋め込み API に依存しない）。
// 検索ページの SSR 初期表示と、ハイブリッド／ベクトル検索のフォールバックで使う。
import { and, desc, eq, like, or, sql, type SQL } from 'drizzle-orm';

import { db } from '$lib/server/db';
import { notes, noteTags, tags } from '$lib/server/db/schema';
import { listTotalCount, noteListSelect } from '$lib/server/db/note-list';
import { publicNoteCondition, publicOnlyForUser } from '$lib/server/broadcast-mode';

export type SearchMode = 'keyword' | 'hybrid' | 'semantic';

/** URL の mode を解釈する。未指定・不明な値は keyword（既定はキーワード検索） */
export function parseSearchMode(raw: string | null | undefined): SearchMode {
	if (raw === 'hybrid' || raw === 'semantic') return raw;
	return 'keyword';
}

export const SEARCH_PAGE_LIMIT = 20;

export type KeywordSearchParams = {
	userId: string;
	q: string;
	page?: number;
	limit?: number;
};

/**
 * キーワード検索（タイトル・本文の LIKE）。更新日時の降順でページングする。
 * 埋め込み・ベクトル検索は一切呼ばないので、SSR の初期表示を待たせない。
 */
export async function keywordSearch({
	userId,
	q,
	page = 1,
	limit = SEARCH_PAGE_LIMIT
}: KeywordSearchParams) {
	const safePage = Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
	const safeLimit = Number.isFinite(limit) && limit >= 1 ? Math.floor(limit) : SEARCH_PAGE_LIMIT;
	const offset = (safePage - 1) * safeLimit;

	const conditions: (SQL | undefined)[] = [
		eq(notes.userId, userId),
		// 配信モードONなら公開かつBoxだけ（判定は user_settings のサブクエリで同梱し別往復なし）
		publicOnlyForUser(userId, notes, publicNoteCondition())
	];
	if (q) {
		conditions.push(or(like(notes.title, `%${q}%`), like(notes.content, `%${q}%`)));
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
		.limit(safeLimit)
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

	const totalPages = Math.max(1, Math.ceil(total / safeLimit));

	const mappedNotes = notesResult.map(({ totalCount: _totalCount, ...note }) => ({
		...note,
		title: note.title ?? '',
		content: note.content ?? '',
		tags: note.tags ? note.tags.split(',') : []
	}));

	return {
		notes: mappedNotes,
		pagination: {
			page: safePage,
			limit: safeLimit,
			total,
			totalPages
		}
	};
}
