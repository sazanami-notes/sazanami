import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { db } from '$lib/server/db/connection';
import { notes, noteTags, tags } from '$lib/server/db/schema';
import { and, desc, eq, sql } from 'drizzle-orm';

import { getBroadcastMode, publicOnly } from '$lib/server/broadcast-mode';
import { getSessionCached } from '$lib/server/auth-session';

export const load: PageServerLoad = async ({ request }) => {
	const sessionData = await getSessionCached(request.headers);

	if (!sessionData?.session) {
		throw redirect(302, '/login');
	}

	// 配信モードONなら非公開ノートのタグ名・件数は出さない
	const broadcast = await getBroadcastMode(sessionData.user.id);

	// 自分のノートに付いているタグだけを、件数つきで返す
	// ピン留め済みを先頭に、その中は件数降順（Boxのタグ絞り込みに出る順と揃える）
	const tagRows = await db
		.select({
			name: tags.name,
			count: sql<number>`COUNT(DISTINCT ${noteTags.noteId})`,
			pinned: tags.isPinned
		})
		.from(tags)
		.innerJoin(noteTags, eq(noteTags.tagId, tags.id))
		.innerJoin(notes, eq(noteTags.noteId, notes.id))
		.where(and(eq(notes.userId, sessionData.user.id), ...publicOnly(broadcast)))
		.groupBy(tags.id, tags.name, tags.isPinned)
		.orderBy(desc(tags.isPinned), desc(sql`COUNT(DISTINCT ${noteTags.noteId})`), tags.name);

	return {
		tags: tagRows.map((row) => ({
			name: row.name,
			count: Number(row.count),
			pinned: Boolean(row.pinned)
		}))
	};
};
