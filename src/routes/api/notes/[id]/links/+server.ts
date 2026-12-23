import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getSessionCached } from '$lib/server/auth-session';
import { getNoteLinks, isNoteOwner } from '$lib/server/note-links';

export const GET: RequestHandler = async ({ params, request }) => {
	const session = await getSessionCached(request.headers);
	if (!session?.user) {
		return json({ message: 'Unauthorized' }, { status: 401 });
	}
	const noteId = params.id;
	if (!noteId) {
		return json({ message: 'Note ID is required' }, { status: 400 });
	}

	try {
		// 本人のノート以外は存在自体を隠す（404）。v1 の /api/v1/notes/[id]/links と同じ扱い
		if (!(await isNoteOwner(session.user.id, noteId))) {
			return json({ message: 'Note not found' }, { status: 404 });
		}

		return json(await getNoteLinks(session.user.id, noteId));
	} catch (error) {
		console.error('Error fetching links from DB:', error);
		return json({ message: 'Internal Server Error' }, { status: 500 });
	}
};
