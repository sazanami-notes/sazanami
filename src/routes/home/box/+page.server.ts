import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { db } from '$lib/server/db/connection';
import { notes, noteTags, tags } from '$lib/server/db/schema';
import { noteListSelect } from '$lib/server/db/note-list';
import { eq, and, desc } from 'drizzle-orm';

import { getSessionCached } from '$lib/server/auth-session';
export const load: PageServerLoad = async ({ request }) => {
	const sessionData = await getSessionCached(request.headers);

	if (!sessionData?.session) {
		throw redirect(302, '/login');
	}

	// Fetch notes for this user that are in the 'box' (active only).
	// 一覧描画に必要な列だけを返す（noteListSelect = 一覧共通の列定義）。
	// ai_suggestions / context などの重い列は取得しない。
	const userNotesResult = await db
		.select({ ...noteListSelect })
		.from(notes)
		.leftJoin(noteTags, eq(notes.id, noteTags.noteId))
		.leftJoin(tags, eq(noteTags.tagId, tags.id))
		.where(and(eq(notes.userId, sessionData.user.id), eq(notes.status, 'box')))
		.groupBy(notes.id)
		.orderBy(desc(notes.updatedAt));

	const userNotes = userNotesResult.map((note) => ({
		...note,
		title: note.title ?? '',
		content: note.content ?? '',
		tags: note.tags ? note.tags.split(',') : []
	}));

	// Fetch all tags for the user
	const userTagsResult = await db
		.selectDistinct({ name: tags.name })
		.from(tags)
		.innerJoin(noteTags, eq(tags.id, noteTags.tagId))
		.innerJoin(notes, eq(noteTags.noteId, notes.id))
		.where(eq(notes.userId, sessionData.user.id));

	const allTags = userTagsResult.map((t) => t.name);

	return {
		notes: userNotes,
		allTags,
		user: sessionData.user
	};
};
