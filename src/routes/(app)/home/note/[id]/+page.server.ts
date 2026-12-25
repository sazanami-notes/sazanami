import type { PageServerLoad, Actions } from './$types';
import { getNoteById, updateNote, updateNoteLinks } from '$lib/server/db';
import { db } from '$lib/server/db/connection';
import { notes, noteTags, tags } from '$lib/server/db/schema';
import { and, desc, eq, sql } from 'drizzle-orm';
import { error, redirect, isRedirect } from '@sveltejs/kit';
import { scheduleNoteViewed } from '$lib/server/viewed';
import { emptyNoteLinks, getNoteLinks } from '$lib/server/note-links';
import { localeFromRequest } from '$lib/server/locale';
import { translate } from '$lib/i18n';

export const load: PageServerLoad = async ({ params, locals, platform, cookies, request }) => {
	const locale = localeFromRequest(cookies, request?.headers?.get('accept-language') ?? null);

	if (!locals.user) {
		throw error(401, translate(locale, 'note.server.unauthorized'));
	}

	const userId = locals.user.id;

	// ノート本体・タグ・リンクは互いに独立なので、直列に待たず同時に投げる。
	// タグはノート取得前でも params.id で引けるため、ノートの到着を待たない。
	// タグの取得に失敗してもノート本文は読めるべきなので、失敗時は空で続行する。
	const tagsPromise = (async () => {
		try {
			const [noteTagRows, allTagRows, pinnedTagRows] = await Promise.all([
				db
					.select({ name: tags.name })
					.from(noteTags)
					.innerJoin(tags, eq(noteTags.tagId, tags.id))
					.where(eq(noteTags.noteId, params.id)),
				db
					.select({ name: tags.name, count: sql<number>`COUNT(DISTINCT ${noteTags.noteId})` })
					.from(tags)
					.innerJoin(noteTags, eq(noteTags.tagId, tags.id))
					.innerJoin(notes, eq(noteTags.noteId, notes.id))
					.where(eq(notes.userId, userId))
					.groupBy(tags.id, tags.name)
					.orderBy(desc(sql`COUNT(DISTINCT ${noteTags.noteId})`), tags.name),
				// タグ登録欄に常設する「ピン留めされたタグ」（自分のノートに付いているタグだけ）
				db
					.selectDistinct({ name: tags.name })
					.from(tags)
					.innerJoin(noteTags, eq(noteTags.tagId, tags.id))
					.innerJoin(notes, eq(noteTags.noteId, notes.id))
					.where(and(eq(notes.userId, userId), eq(tags.isPinned, true)))
					.orderBy(tags.name)
			]);
			return { noteTagRows, allTagRows, pinnedTagRows };
		} catch (tagError) {
			console.error('Failed to load tags for note:', tagError);
			return {
				noteTagRows: [] as { name: string }[],
				allTagRows: [] as { name: string; count: number }[],
				pinnedTagRows: [] as { name: string }[]
			};
		}
	})();

	// リンクは /api/notes/[id]/links を fetch せず、同じ関数を直接呼ぶ。
	// 内部HTTP呼び出しはワーカー内でも往復し、その中でセッション解決（DB数クエリ）が
	// もう一度走るため、ノート1枚開くたびに数百ms〜数秒の待ちになっていた。
	// リンクの失敗でノート本文を読めなくしない。
	const linksPromise = getNoteLinks(userId, params.id).catch((linkError) => {
		console.error('Failed to load links for note:', linkError);
		return emptyNoteLinks();
	});

	try {
		const [note, tagData, links] = await Promise.all([
			getNoteById(userId, params.id),
			tagsPromise,
			linksPromise
		]);
		if (!note) {
			throw error(404, translate(locale, 'note.server.noteNotFound'));
		}

		// 閲覧履歴を記録（一覧の「閲覧日（新しい順）」ソート用）。
		// await しない: 1回の書き込みのために画面表示を遅らせない。
		scheduleNoteViewed(platform, userId, note.id);

		const noteWithTags = {
			...note,
			// 旧スキーマで重複行があっても表示は1つに畳む
			tags: [...new Set(tagData.noteTagRows.map((row) => row.name).filter(Boolean))]
		};
		const allTags = tagData.allTagRows.map((row) => ({ name: row.name, count: Number(row.count) }));
		const pinnedTags = [...new Set(tagData.pinnedTagRows.map((row) => row.name).filter(Boolean))];

		return { note: noteWithTags, allTags, pinnedTags, links };
	} catch (err) {
		// If the note itself fails to load, we should still throw an error
		console.error('Failed to load note or links:', err);
		throw error(500, translate(locale, 'note.server.loadFailed'));
	}
};

export const actions: Actions = {
	default: async ({ request, params, locals, cookies }) => {
		const locale = localeFromRequest(cookies, request.headers.get('accept-language'));

		if (!locals.user) {
			throw error(401, translate(locale, 'note.server.unauthorized'));
		}

		try {
			// Get form data
			const formData = await request.formData();
			const title = formData.get('title')?.toString() || '';
			const content = formData.get('content')?.toString() || '';

			// Get existing note
			const existingNote = await getNoteById(locals.user.id, params.id);
			if (!existingNote) {
				throw error(404, translate(locale, 'note.server.noteNotFound'));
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
			throw error(500, translate(locale, 'note.server.updateFailed'));
		}
	}
};
