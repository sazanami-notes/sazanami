import type { PageServerLoad, Actions } from './$types';
import { getNoteById, updateNote, updateNoteLinks } from '$lib/server/db';
import { db } from '$lib/server/db/connection';
import { notes, noteTags, tags } from '$lib/server/db/schema';
import { desc, eq, sql } from 'drizzle-orm';
import { error, redirect, isRedirect } from '@sveltejs/kit';
import type { Note } from '$lib/types';
import { scheduleNoteViewed } from '$lib/server/viewed';

export const load: PageServerLoad = async ({ params, locals, fetch, platform }) => {
	if (!locals.user) {
		throw error(401, 'Unauthorized');
	}

	try {
		const note = await getNoteById(locals.user.id, params.id);
		if (!note) {
			throw error(404, 'Note not found');
		}

		// 閲覧履歴を記録（一覧の「閲覧日（新しい順）」ソート用）。
		// await しない: 1回の書き込みのために画面表示を遅らせない。
		scheduleNoteViewed(platform, locals.user.id, note.id);

		// このノートのタグと、サジェスト用のタグ一覧（件数つき）を取得。
		// タグの取得に失敗してもノート本文は読めるべきなので、失敗時は空で続行する。
		let noteTagRows: { name: string }[] = [];
		let allTagRows: { name: string; count: number }[] = [];
		try {
			[noteTagRows, allTagRows] = await Promise.all([
				db
					.select({ name: tags.name })
					.from(noteTags)
					.innerJoin(tags, eq(noteTags.tagId, tags.id))
					.where(eq(noteTags.noteId, note.id)),
				db
					.select({ name: tags.name, count: sql<number>`COUNT(DISTINCT ${noteTags.noteId})` })
					.from(tags)
					.innerJoin(noteTags, eq(noteTags.tagId, tags.id))
					.innerJoin(notes, eq(noteTags.noteId, notes.id))
					.where(eq(notes.userId, locals.user.id))
					.groupBy(tags.id, tags.name)
					.orderBy(desc(sql`COUNT(DISTINCT ${noteTags.noteId})`), tags.name)
			]);
		} catch (tagError) {
			console.error('Failed to load tags for note:', tagError);
		}

		const noteWithTags = {
			...note,
			// 旧スキーマで重複行があっても表示は1つに畳む
			tags: [...new Set(noteTagRows.map((row) => row.name).filter(Boolean))]
		};
		const allTags = allTagRows.map((row) => ({ name: row.name, count: Number(row.count) }));

		// Fetch link data
		const linksResponse = await fetch(`/api/notes/${note.id}/links`);
		if (!linksResponse.ok) {
			// Don't fail the whole page, just log the error and return empty links
			console.error('Failed to fetch links:', await linksResponse.text());
			return {
				note: noteWithTags,
				allTags,
				links: { oneHopLinks: [], backlinks: [], twoHopLinks: [] }
			};
		}
		const links = (await linksResponse.json()) as {
			oneHopLinks: Note[];
			backlinks: Note[];
			twoHopLinks: Note[];
		};

		return { note: noteWithTags, allTags, links };
	} catch (err) {
		// If the note itself fails to load, we should still throw an error
		console.error('Failed to load note or links:', err);
		throw error(500, 'Failed to load note');
	}
};

export const actions: Actions = {
	default: async ({ request, params, locals }) => {
		if (!locals.user) {
			throw error(401, 'Unauthorized');
		}

		try {
			// Get form data
			const formData = await request.formData();
			const title = formData.get('title')?.toString() || '';
			const content = formData.get('content')?.toString() || '';

			// Get existing note
			const existingNote = await getNoteById(locals.user.id, params.id);
			if (!existingNote) {
				throw error(404, 'Note not found');
			}

			// Update note
			await updateNote(existingNote.id, locals.user.id, {
				title,
				content
			});

			try {
				// After updating the note, update its links
				await updateNoteLinks(existingNote.id, content, locals.user.id);
			} catch (linkError) {
				console.error('Failed to update note links, but note was saved:', linkError);
				// We don't throw here to allow the note save to succeed even if link parsing fails
			}

			// Redirect to the updated note page
			throw redirect(303, `/home/note/${existingNote.id}`);
		} catch (err) {
			if (isRedirect(err)) {
				throw err; // Re-throw redirects
			}
			console.error('Error updating note:', err);
			throw error(500, 'Failed to update note');
		}
	}
};
