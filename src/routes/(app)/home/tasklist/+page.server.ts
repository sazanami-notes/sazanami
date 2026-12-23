import { redirect, type ServerLoad } from '@sveltejs/kit';
import { db } from '$lib/server/db';
import { notes, noteTags, tags } from '$lib/server/db/schema';
import { noteListSelect } from '$lib/server/db/note-list';
import { and, eq, desc, like, or } from 'drizzle-orm';
import { getBroadcastMode, publicOnly } from '$lib/server/broadcast-mode';
import { getSessionCached } from '$lib/server/auth-session';
export const load: ServerLoad = async ({ request }) => {
	const sessionData = await getSessionCached(request.headers);

	if (!sessionData?.session) {
		throw redirect(302, '/login');
	}

	// 配信モードONなら非公開ノートはタスク一覧にも出さない
	const broadcast = await getBroadcastMode(sessionData.user.id);

	const notesResult = await db
		.select({ ...noteListSelect })
		.from(notes)
		.leftJoin(noteTags, eq(notes.id, noteTags.noteId))
		.leftJoin(tags, eq(noteTags.tagId, tags.id))
		.where(
			and(
				eq(notes.userId, sessionData.user.id),
				eq(notes.status, 'inbox'),
				...publicOnly(broadcast),
				or(
					like(notes.content, '%data-type="taskList"%'),
					like(notes.content, '%data-type="taskItem"%'),
					like(notes.content, '%- [ ] %'),
					like(notes.content, '%- [x] %'),
					like(notes.content, '%- [X] %'),
					like(notes.content, '%* [ ] %'),
					like(notes.content, '%* [x] %'),
					like(notes.content, '%* [X] %'),
					like(notes.content, '%+ [ ] %'),
					like(notes.content, '%+ [x] %'),
					like(notes.content, '%+ [X] %')
				)
			)
		)
		.groupBy(notes.id)
		.orderBy(desc(notes.isPinned), desc(notes.updatedAt))
		.limit(100);

	const notesWithTags = notesResult.map((note) => ({
		...note,
		title: note.title ?? '',
		content: note.content ?? '',
		tags: note.tags ? note.tags.split(',') : []
	}));

	return {
		notes: notesWithTags,
		user: sessionData.user,
		session: sessionData.session
	};
};
