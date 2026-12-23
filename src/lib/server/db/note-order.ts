// src/lib/server/db/note-order.ts
// 一覧（Box・/api/notes）の並び順をここに集約する。
//
// ページングは LIMIT/OFFSET なので、ORDER BY は必ず2段キー（日時 + id）にして
// 一意にする。1段だけだと同じ日時のノートがページ境界で重複・欠落する。
// 並び順は全件に対してサーバーで適用する（読み込み済みの60件だけを並べ替えない）。

import { asc, desc, sql, type SQL } from 'drizzle-orm';
import { notes } from './schema';
import type { SortKey } from '$lib/utils/note-utils';

export const NOTE_LIST_SORTS = [
	'updatedAt_desc',
	'updatedAt_asc',
	'createdAt_desc',
	'createdAt_asc',
	'lastViewedAt_desc',
	'title_asc',
	'title_desc'
] as const satisfies readonly SortKey[];

export type NoteListSort = (typeof NOTE_LIST_SORTS)[number];

/** クエリ文字列から並び順を決める。未知の値・未指定は従来どおり更新日順。 */
export function parseNoteListSort(raw: string | null | undefined): NoteListSort {
	return (NOTE_LIST_SORTS as readonly string[]).includes(raw ?? '')
		? (raw as NoteListSort)
		: 'updatedAt_desc';
}

/** ORDER BY 句。2段キー（並び順のキー + id）で必ず一意にする。 */
export function noteListOrderBy(sort: NoteListSort): SQL[] {
	switch (sort) {
		case 'updatedAt_asc':
			return [asc(notes.updatedAt), asc(notes.id)];
		case 'createdAt_desc':
			return [desc(notes.createdAt), desc(notes.id)];
		case 'createdAt_asc':
			return [asc(notes.createdAt), asc(notes.id)];
		case 'lastViewedAt_desc':
			// 未閲覧（NULL）は COALESCE で 0 に落として末尾へ。
			// last_viewed_at は ms タイムスタンプなので 0 は必ず最古になる。
			return [desc(sql`COALESCE(${notes.lastViewedAt}, 0)`), desc(notes.id)];
		case 'title_asc':
			return [asc(sql`lower(${notes.title})`), asc(notes.id)];
		case 'title_desc':
			return [desc(sql`lower(${notes.title})`), desc(notes.id)];
		case 'updatedAt_desc':
		default:
			// 既定の並び順では、ピン留めしたノートを先頭に固定する（タイムラインと同じ）。
			return [desc(notes.isPinned), desc(notes.updatedAt), desc(notes.id)];
	}
}
