import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { db } from '$lib/server/db/connection';
import { notes, noteTags, tags } from '$lib/server/db/schema';
import { desc, eq, sql } from 'drizzle-orm';

import { getSessionCached } from '$lib/server/auth-session';

export const load: PageServerLoad = async ({ request }) => {
	const sessionData = await getSessionCached(request.headers);

	if (!sessionData?.session) {
		throw redirect(302, '/login');
	}

	// 自分のノートに付いているタグだけを、件数つきで返す
	const tagRows = await db
		.select({ name: tags.name, count: sql<number>`COUNT(DISTINCT ${noteTags.noteId})` })
		.from(tags)
		.innerJoin(noteTags, eq(noteTags.tagId, tags.id))
		.innerJoin(notes, eq(noteTags.noteId, notes.id))
		.where(eq(notes.userId, sessionData.user.id))
		.groupBy(tags.id, tags.name)
		.orderBy(desc(sql`COUNT(DISTINCT ${noteTags.noteId})`), tags.name);

	return {
		tags: tagRows.map((row) => ({ name: row.name, count: Number(row.count) }))
	};
};
