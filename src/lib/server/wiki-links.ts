// src/lib/server/wiki-links.ts
// WikiLink（[[タイトル]]）のリンク先解決をアプリ内と公開ページで共有する。
//
// 解決できる範囲（同じユーザーの全ノート / 公開ノートだけ）は呼び出し側が決める。
// 公開ページでは必ず publicOnly=true を使い、非公開・inbox ノートの存在を漏らさない。
import { and, eq, inArray, ne, sql, type SQL } from 'drizzle-orm';

import { db } from '$lib/server/db/connection';
import { notes } from '$lib/server/db/schema';

export type WikiLinkTarget = { id: string; title: string };

/**
 * `[[...]]` のタイトル（小文字化済み）に一致するノートを引く。
 * タイトル一致は大文字小文字を無視する（`lower(title)` 同士で比較）。
 *
 * @param userId ノートの所有者。同一ユーザーのノートだけを対象にする
 * @param lowerTitles 小文字化したタイトル一覧（重複は内部で除く）
 * @param options.publicOnly true の時は公開ページに出る条件（is_public=true かつ status='box'）だけ
 */
export async function findWikiLinkTargets(
	userId: string,
	lowerTitles: string[],
	options: { publicOnly?: boolean } = {}
): Promise<WikiLinkTarget[]> {
	const uniqueTitles = [...new Set(lowerTitles.filter(Boolean))];
	if (uniqueTitles.length === 0) return [];

	const filters: SQL[] = [
		eq(notes.userId, userId),
		ne(notes.title, ''),
		inArray(sql`lower(${notes.title})`, uniqueTitles)
	];
	if (options.publicOnly) {
		filters.push(eq(notes.isPublic, true), eq(notes.status, 'box'));
	}

	return db
		.select({ id: notes.id, title: notes.title })
		.from(notes)
		.where(and(...filters));
}
