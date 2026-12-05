// src/lib/server/db/note-list.ts
// ノート一覧（タイムライン・検索・タスクリスト・アーカイブ・ゴミ箱）で共通の
// select列定義。カラム追加時はここを更新すれば全一覧に反映される
// （resolvedLinks欠落のように、一覧でWikiLinkが解決されない事故を防ぐ）。

import { sql } from 'drizzle-orm';
import { notes, tags } from './schema';

/**
 * 一覧クエリに同梱する総件数。GROUP BY（=ノート1件につき1行）の後に評価されるため、
 * LIMIT を付けても「条件に合う全ノート数」が返る。COUNT の別クエリ（1往復）を削減する。
 * 0件のときは行自体が無く値も取れないため、呼び出し側で 0 として扱う。
 */
export const listTotalCount = sql<number>`COUNT(*) OVER ()`.as('total_count');

export const noteListSelect = {
	id: notes.id,
	title: notes.title,
	content: notes.content,
	updatedAt: notes.updatedAt,
	isPinned: notes.isPinned,
	userId: notes.userId,
	createdAt: notes.createdAt,
	isPublic: notes.isPublic,
	slug: notes.slug,
	status: notes.status,
	resolvedLinks: notes.resolvedLinks,
	parentId: notes.parentId,
	lastViewedAt: notes.lastViewedAt,
	tags: sql<string>`GROUP_CONCAT(${tags.name})`.as('tags')
} as const;
