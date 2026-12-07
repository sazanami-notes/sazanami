// src/lib/server/viewed.ts
// 閲覧履歴（last_viewed_at）の更新。一覧の「閲覧日（新しい順）」ソート用。
//
// ノート詳細の load で呼ぶため、描画を待たせない（await しない）。
// Cloudflare Workers ではレスポンス後にキャンセルされないよう waitUntil に乗せる。

import { db } from '$lib/server/db';
import { notes } from '$lib/server/db/schema';
import { and, eq } from 'drizzle-orm';

/**
 * 最後に開いた日時を記録する。所有者本人のノートだけを更新する。
 * 対象が無ければ false。
 */
export async function markNoteViewed(userId: string, noteId: string): Promise<boolean> {
	const updated = await db
		.update(notes)
		.set({ lastViewedAt: new Date() })
		.where(and(eq(notes.id, noteId), eq(notes.userId, userId)))
		.returning({ id: notes.id });
	return updated.length > 0;
}

/**
 * 描画を待たせずに閲覧日時を記録する。失敗しても画面には影響させない。
 * platform.ctx.waitUntil（または platform.context.waitUntil）があればそこに乗せる。
 */
export function scheduleNoteViewed(
	platform: App.Platform | undefined,
	userId: string,
	noteId: string
): void {
	const task = markNoteViewed(userId, noteId).catch((error) => {
		console.error('Failed to update last_viewed_at:', noteId, error);
	});

	const ctx = platform as
		| {
				context?: { waitUntil?: (p: Promise<unknown>) => void };
				ctx?: { waitUntil?: (p: Promise<unknown>) => void };
		  }
		| undefined;
	if (ctx?.context?.waitUntil) {
		ctx.context.waitUntil(task);
	} else if (ctx?.ctx?.waitUntil) {
		ctx.ctx.waitUntil(task);
	}
}
