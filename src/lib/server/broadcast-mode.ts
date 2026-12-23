// 配信モード: 画面上に非公開ノートが出ないようにするためのユーザー設定。
// 有効なときだけ検索・リンクパネル・関連ノートを「公開ノート」に絞る。
import { and, eq, type SQL } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';

import { db } from '$lib/server/db';
import { notes, userSettings } from '$lib/server/db/schema';

/** ユーザーの配信モード設定を取得する。行が無ければ false（=従来どおり）。 */
export async function getBroadcastMode(userId: string): Promise<boolean> {
	const rows = await db
		.select({ broadcastMode: userSettings.broadcastMode })
		.from(userSettings)
		.where(eq(userSettings.userId, userId))
		.limit(1);

	return rows[0]?.broadcastMode ?? false;
}

/** publicNoteCondition が受け取る最小限の形（notes とそのエイリアスの両方を受ける） */
type PublicNoteColumns = { isPublic: SQLiteColumn; status: SQLiteColumn };

/**
 * 公開ノートの条件（is_public = true かつ status = 'box'）。
 * `/p/[id]` の公開判定と同じ2条件。JOINで別名を付けた notes を渡せる。
 */
export function publicNoteCondition(table: PublicNoteColumns = notes): SQL {
	return and(eq(table.isPublic, true), eq(table.status, 'box'))!;
}

/** publicOnly が受け取る最小限の形（notes とそのエイリアスの両方を受ける） */
type PublicOnlyColumns = { isPublic: SQLiteColumn };

/**
 * 配信モードONのときだけ「is_public = true」の条件を返す。OFFなら空配列。
 *
 * `and()` にそのまま spread できる形にしてある:
 *   `and(eq(notes.userId, userId), ...publicOnly(broadcast))`
 *
 * status は問わない。Box一覧・アーカイブ・ゴミ箱・タスク一覧のように
 * 画面ごとに status が違うため、status 条件は各呼び出し側で付ける。
 */
export function publicOnly(broadcast: boolean, table: PublicOnlyColumns = notes): SQL[] {
	return broadcast ? [eq(table.isPublic, true)] : [];
}
