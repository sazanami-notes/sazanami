// src/lib/server/db/note-order.ts
// 一覧（Box・/api/notes）の並び順をここに集約する。
//
// ページングは LIMIT/OFFSET なので、ORDER BY は必ず2段キー（日時 + id）にして
// 一意にする。1段だけだと同じ日時のノートがページ境界で重複・欠落する。

import { desc, sql, type SQL } from 'drizzle-orm';
import { notes } from './schema';

export const NOTE_LIST_SORTS = ['updatedAt_desc', 'lastViewedAt_desc'] as const;
export type NoteListSort = (typeof NOTE_LIST_SORTS)[number];

/** クエリ文字列から並び順を決める。未知の値・未指定は従来どおり更新日順。 */
export function parseNoteListSort(raw: string | null | undefined): NoteListSort {
	return raw === 'lastViewedAt_desc' ? 'lastViewedAt_desc' : 'updatedAt_desc';
}

/** ORDER BY 句。2段キー（並び順のキー + id DESC）で必ず一意にする。 */
export function noteListOrderBy(sort: NoteListSort): SQL[] {
	if (sort === 'lastViewedAt_desc') {
		// 未閲覧（NULL）は COALESCE で 0 に落として末尾へ。
		// last_viewed_at は ms タイムスタンプなので 0 は必ず最古になる。
		return [desc(sql`COALESCE(${notes.lastViewedAt}, 0)`), desc(notes.id)];
	}
	return [desc(notes.updatedAt), desc(notes.id)];
}
