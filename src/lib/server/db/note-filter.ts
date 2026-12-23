// src/lib/server/db/note-filter.ts
// Box 一覧（SSR の load と /api/notes の追加読み込み）で共有するフィルター条件。
//
// 以前はクライアント側で「読み込み済みの60件」だけを絞り込んでいたため、
// タグ絞り込みをすると2ページ目以降に一致するノートが出てこなかった。
// 条件は必ずサーバーで全件に掛ける。

import { eq, sql, type SQL } from 'drizzle-orm';
import { notes } from './schema';

export type NoteListVisibility = 'all' | 'public' | 'private';

/** ?tag=a&tag=b または ?tag=a,b の両方を受ける（重複は除く）。 */
export function parseNoteListTags(params: URLSearchParams): string[] {
	const seen = new Set<string>();
	for (const raw of params.getAll('tag')) {
		for (const part of raw.split(',')) {
			const tag = part.trim();
			if (tag) seen.add(tag);
		}
	}
	return [...seen];
}

export function parseNoteListVisibility(raw: string | null | undefined): NoteListVisibility {
	return raw === 'public' || raw === 'private' ? raw : 'all';
}

export function visibilityConditions(visibility: NoteListVisibility): SQL[] {
	if (visibility === 'public') return [eq(notes.isPublic, true)];
	if (visibility === 'private') return [eq(notes.isPublic, false)];
	return [];
}

/** 指定タグを「すべて」持つノートだけに絞る（UI の選択は AND 絞り込み）。 */
export function noteListTagConditions(filterTags: string[]): SQL[] {
	if (filterTags.length === 0) return [];
	const list = sql.join(
		filterTags.map((tag) => sql`${tag}`),
		sql`, `
	);
	return [
		sql`${notes.id} IN (
			SELECT nt.note_id FROM note_tags nt INNER JOIN tags t ON t.id = nt.tag_id
			WHERE t.name IN (${list})
			GROUP BY nt.note_id HAVING COUNT(DISTINCT t.name) = ${filterTags.length}
		)`
	];
}
