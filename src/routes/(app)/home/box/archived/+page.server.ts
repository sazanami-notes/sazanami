import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { db } from '$lib/server/db/connection';
import { notes, noteTags, tags } from '$lib/server/db/schema';
import { eq, and, desc } from 'drizzle-orm';
import { getSessionCached } from '$lib/server/auth-session';
export const load: PageServerLoad = async ({ request }) => {
	const sessionData = await getSessionCached(request.headers);

	if (!sessionData?.session) {
		throw redirect(302, '/login');
	}

	// ノート一覧とタグ一覧は独立しているので並列に投げる（Turso は1往復が数十ms）
	const [archivedNotes, userTagsResult] = await Promise.all([
		db
			.select()
			.from(notes)
			.where(and(eq(notes.userId, sessionData.user.id), eq(notes.status, 'box-archived')))
			.orderBy(desc(notes.updatedAt)),
		// Fetch all tags for the user
		db
			.selectDistinct({ name: tags.name })
			.from(tags)
			.innerJoin(noteTags, eq(tags.id, noteTags.tagId))
			.innerJoin(notes, eq(noteTags.noteId, notes.id))
			.where(eq(notes.userId, sessionData.user.id))
	]);

	const allTags = userTagsResult.map((t) => t.name);

	return {
		notes: archivedNotes,
		allTags,
		user: sessionData.user
	};
};
