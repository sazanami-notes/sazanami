import { json, type RequestHandler } from '@sveltejs/kit';

import { db } from '$lib/server/db';
import { notes, tags, noteTags } from '$lib/server/db/schema';
import { and, desc, eq, sql } from 'drizzle-orm';
import { getSessionCached } from '$lib/server/auth-session';

// タグ名はobsidian互換のため # を許可しない（付いていたら落とす）
const MAX_TAG_LENGTH = 50;

function normalizeTagName(value: unknown): string {
	return typeof value === 'string' ? value.trim().replace(/^#+/, '').trim() : '';
}

/** タグ一覧（ノート件数つき）。自分のノートに付いているタグだけ返す。 */
export const GET: RequestHandler = async ({ request }) => {
	const session = await getSessionCached(request.headers);
	if (!session) {
		return json({ message: 'Unauthorized' }, { status: 401 });
	}

	const rows = await db
		.select({
			name: tags.name,
			count: sql<number>`COUNT(DISTINCT ${noteTags.noteId})`,
			pinned: tags.isPinned
		})
		.from(tags)
		.innerJoin(noteTags, eq(noteTags.tagId, tags.id))
		.innerJoin(notes, eq(noteTags.noteId, notes.id))
		.where(eq(notes.userId, session.session.userId))
		.groupBy(tags.id, tags.name, tags.isPinned)
		.orderBy(desc(sql`COUNT(DISTINCT ${noteTags.noteId})`), tags.name);

	return json({
		tags: rows.map((row) => ({
			name: row.name,
			count: Number(row.count),
			pinned: Boolean(row.pinned)
		}))
	});
};

/**
 * タグ名の変更（PATCH）。
 * 変更先が既にあるタグなら「統合」する（自分のノート側の紐付けだけを移す）。
 */
export const PATCH: RequestHandler = async ({ request }) => {
	const session = await getSessionCached(request.headers);
	if (!session) {
		return json({ message: 'Unauthorized' }, { status: 401 });
	}
	const userId = session.session.userId;

	const body = (await request.json().catch(() => ({}))) as {
		from?: string;
		to?: string;
		name?: string;
		pinned?: unknown;
	};

	// ピン切替: { name, pinned }（Boxのタグ絞り込みに出すタグを選ぶ）
	if (typeof body.pinned === 'boolean') {
		const pinName = normalizeTagName(body.name);
		if (!pinName) {
			return json({ message: 'タグ名を指定してください' }, { status: 400 });
		}

		// 自分のノートに付いているタグだけを対象にする（他人のタグには触らない）
		const [ownTag] = await db
			.select({ id: tags.id })
			.from(tags)
			.innerJoin(noteTags, eq(noteTags.tagId, tags.id))
			.innerJoin(notes, eq(noteTags.noteId, notes.id))
			.where(and(eq(tags.name, pinName), eq(notes.userId, userId)))
			.limit(1);

		if (!ownTag) {
			return json({ message: 'タグが見つかりません' }, { status: 404 });
		}

		await db.update(tags).set({ isPinned: body.pinned }).where(eq(tags.id, ownTag.id));
		return json({ ok: true, name: pinName, pinned: body.pinned });
	}

	// 改名・統合: { from, to }
	const from = normalizeTagName(body.from);
	const to = normalizeTagName(body.to);

	if (!from || !to) {
		return json({ message: 'タグ名を指定してください' }, { status: 400 });
	}
	if (to.length > MAX_TAG_LENGTH) {
		return json({ message: `タグ名は${MAX_TAG_LENGTH}文字以内にしてください` }, { status: 400 });
	}
	if (from === to) {
		return json({ ok: true, merged: false, name: to });
	}

	const [fromRow] = await db.select().from(tags).where(eq(tags.name, from)).limit(1);
	if (!fromRow) {
		return json({ message: 'タグが見つかりません' }, { status: 404 });
	}

	const [toRow] = await db.select().from(tags).where(eq(tags.name, to)).limit(1);

	if (toRow) {
		// 統合: 自分のノートに付いている from を to に付け替える（重複は無視）
		// note_tags に複合主キーが無い環境（旧スキーマ）でも重複しないよう NOT EXISTS で絞る
		await db.run(sql`INSERT INTO note_tags (note_id, tag_id)
			SELECT nt.note_id, ${toRow.id}
			FROM note_tags nt
			JOIN notes n ON n.id = nt.note_id
			WHERE nt.tag_id = ${fromRow.id} AND n.user_id = ${userId}
			AND NOT EXISTS (
				SELECT 1 FROM note_tags x WHERE x.note_id = nt.note_id AND x.tag_id = ${toRow.id}
			)`);
		await db.run(sql`DELETE FROM note_tags
			WHERE tag_id = ${fromRow.id}
			AND note_id IN (SELECT id FROM notes WHERE user_id = ${userId})`);
	} else {
		await db.update(tags).set({ name: to }).where(eq(tags.id, fromRow.id));
	}

	// 誰のノートからも参照されなくなったタグは掃除する
	await db.run(sql`DELETE FROM tags
		WHERE id = ${fromRow.id}
		AND NOT EXISTS (SELECT 1 FROM note_tags WHERE tag_id = ${fromRow.id})`);

	return json({ ok: true, merged: Boolean(toRow), name: to });
};

/** タグの削除（DELETE ?name=xxx）。自分のノートから外すだけで、他人のタグには触らない。 */
export const DELETE: RequestHandler = async ({ url, request }) => {
	const session = await getSessionCached(request.headers);
	if (!session) {
		return json({ message: 'Unauthorized' }, { status: 401 });
	}
	const userId = session.session.userId;
	const name = normalizeTagName(url.searchParams.get('name'));

	if (!name) {
		return json({ message: 'タグ名を指定してください' }, { status: 400 });
	}

	const [tagRow] = await db.select().from(tags).where(eq(tags.name, name)).limit(1);
	if (!tagRow) {
		return json({ ok: true });
	}

	await db.run(sql`DELETE FROM note_tags
		WHERE tag_id = ${tagRow.id}
		AND note_id IN (SELECT id FROM notes WHERE user_id = ${userId})`);

	await db.run(sql`DELETE FROM tags
		WHERE id = ${tagRow.id}
		AND NOT EXISTS (SELECT 1 FROM note_tags WHERE tag_id = ${tagRow.id})`);

	return json({ ok: true });
};
