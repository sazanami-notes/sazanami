// Sazanami形式バックアップのインポート（セッション認証）。
// エクスポートしたJSONをそのままPOSTする。ノートID・状態・タグ・返信の親子関係を保ったまま復元する。
import type { RequestHandler } from './$types';
import { db, updateNoteLinks } from '$lib/server/db';
import { notes, tags, noteTags } from '$lib/server/db/schema';
import { and, eq, inArray } from 'drizzle-orm';
import { ulid } from 'ulid';
import { getSessionCached } from '$lib/server/auth-session';
import { isNoteStatus } from '$lib/server/api-notes';
import { generateSlug } from '$lib/utils/slug';
import { syncNoteAttachments } from '$lib/server/note-attachments';
import { BackupFormatError, parseSazanamiBackup, type BackupNote } from '$lib/server/backup';
import { sanitizeContentDoc } from '$lib/server/content-doc';

const MAX_NOTES = 20000;

type Row = {
	id: string;
	userId: string;
	title: string;
	slug: string;
	content: string;
	contentDoc: string | null;
	status: string;
	isPublic: boolean;
	isPinned: boolean;
	createdAt: Date;
	updatedAt: Date;
	context: string | null;
};

function toRow(note: BackupNote, userId: string): Row {
	return {
		id: note.id,
		userId,
		title: note.title,
		slug: note.slug || (note.title ? generateSlug(note.title) : note.id),
		content: note.content,
		contentDoc: sanitizeContentDoc(note.contentDoc),
		status: isNoteStatus(note.status) ? note.status : 'inbox',
		isPublic: note.isPublic,
		isPinned: note.isPinned,
		createdAt: new Date(note.createdAt),
		updatedAt: new Date(note.updatedAt),
		context: note.context
	};
}

export const POST: RequestHandler = async ({ request }) => {
	const session = await getSessionCached(request.headers);
	if (!session?.user) return Response.json({ message: 'Unauthorized' }, { status: 401 });
	const userId = session.user.id;

	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return Response.json({ message: 'JSONボディが必要です' }, { status: 400 });
	}

	let notesIn: BackupNote[];
	let backupTags: { name: string; pinned: boolean }[];
	try {
		const parsed = parseSazanamiBackup(body);
		notesIn = parsed.notes;
		backupTags = parsed.tags;
	} catch (error) {
		if (error instanceof BackupFormatError)
			return Response.json({ message: error.message }, { status: 400 });
		throw error;
	}
	if (notesIn.length === 0) return Response.json({ message: 'notes が空です' }, { status: 400 });
	if (notesIn.length > MAX_NOTES)
		return Response.json({ message: `1回のインポートは${MAX_NOTES}件までです` }, { status: 400 });

	const existing = await db
		.select({ id: notes.id, title: notes.title, status: notes.status })
		.from(notes)
		.where(eq(notes.userId, userId));
	const existingById = new Map(existing.map((row) => [row.id, row]));
	const boxTitleOwner = new Map(
		existing.filter((row) => row.status === 'box').map((row) => [row.title, row.id])
	);
	const allIds = new Set(existing.map((row) => row.id));

	// --- タグ（名前はグローバルに一意） ---
	const tagRows = await db
		.select({ id: tags.id, name: tags.name, isPinned: tags.isPinned })
		.from(tags);
	const tagIdByName = new Map(tagRows.map((row) => [row.name, row.id]));
	const pinnedByName = new Map(tagRows.map((row) => [row.name, row.isPinned]));
	const newTagNames = new Set<string>();
	const tagNamesNeeded = new Set<string>();
	for (const note of notesIn) for (const name of note.tags) tagNamesNeeded.add(name);
	for (const tag of backupTags) tagNamesNeeded.add(tag.name);
	for (const name of tagNamesNeeded) {
		if (!tagIdByName.has(name)) newTagNames.add(name);
	}
	const now = new Date();
	if (newTagNames.size > 0) {
		const rowsToInsert = [...newTagNames].map((name) => {
			const id = ulid();
			tagIdByName.set(name, id);
			return { id, name, createdAt: now };
		});
		for (let i = 0; i < rowsToInsert.length; i += 100) {
			await db.insert(tags).values(rowsToInsert.slice(i, i + 100));
		}
	}
	for (const tag of backupTags) {
		const id = tagIdByName.get(tag.name);
		if (!id) continue;
		if (pinnedByName.get(tag.name) !== tag.pinned) {
			await db.update(tags).set({ isPinned: tag.pinned }).where(eq(tags.id, id));
		}
	}

	// --- ノート本体 ---
	const inserts: Row[] = [];
	const updates: { id: string; note: BackupNote }[] = [];
	const skipped: { id: string; title: string; reason: string }[] = [];
	const errors: { id: string; message: string }[] = [];

	for (const note of notesIn) {
		const row = toRow(note, userId);
		if (existingById.has(note.id)) {
			// Boxのタイトル一意制約に引っかかるなら衝突としてスキップ
			const owner = boxTitleOwner.get(row.title);
			if (row.status === 'box' && owner && owner !== note.id) {
				skipped.push({
					id: note.id,
					title: row.title,
					reason: '同じタイトルのノートが既にあります'
				});
				continue;
			}
			updates.push({ id: note.id, note });
		} else if (row.status === 'box' && boxTitleOwner.has(row.title)) {
			skipped.push({ id: note.id, title: row.title, reason: '同じタイトルのノートが既にあります' });
		} else {
			inserts.push(row);
			if (row.status === 'box') boxTitleOwner.set(row.title, row.id);
			allIds.add(row.id);
		}
	}

	let imported = 0;
	for (let i = 0; i < inserts.length; i += 50) {
		const chunk = inserts.slice(i, i + 50);
		try {
			await db.insert(notes).values(chunk.map((row) => ({ ...row, parentId: null })));
			imported += chunk.length;
		} catch (error) {
			// まとめて入らなければ1件ずつ試し、失敗は記録する
			for (const row of chunk) {
				try {
					await db.insert(notes).values({ ...row, parentId: null });
					imported++;
				} catch (inner) {
					errors.push({
						id: row.id,
						message: inner instanceof Error ? inner.message : String(inner)
					});
				}
			}
			void error;
		}
	}

	let updated = 0;
	for (const { id, note } of updates) {
		const row = toRow(note, userId);
		try {
			await db
				.update(notes)
				.set({
					title: row.title,
					slug: row.slug,
					content: row.content,
					contentDoc: row.contentDoc,
					status: row.status,
					isPublic: row.isPublic,
					isPinned: row.isPinned,
					context: row.context,
					createdAt: row.createdAt,
					updatedAt: row.updatedAt
				})
				.where(and(eq(notes.id, id), eq(notes.userId, userId)));
			if (row.status === 'box') boxTitleOwner.set(row.title, id);
			updated++;
		} catch (error) {
			errors.push({ id, message: error instanceof Error ? error.message : String(error) });
		}
	}

	// --- 返信の親子関係（挿入後にもう一度当てる） ---
	const importedIds = new Set([...inserts.map((r) => r.id), ...updates.map((u) => u.id)]);
	for (const note of notesIn) {
		if (!note.parentId || !importedIds.has(note.id)) continue;
		if (!allIds.has(note.parentId)) continue;
		try {
			await db
				.update(notes)
				.set({ parentId: note.parentId })
				.where(and(eq(notes.id, note.id), eq(notes.userId, userId)));
		} catch (error) {
			errors.push({ id: note.id, message: error instanceof Error ? error.message : String(error) });
		}
	}

	// --- タグの紐付け（入れ替え） ---
	const touchedIds = [...importedIds];
	for (let i = 0; i < touchedIds.length; i += 100) {
		await db.delete(noteTags).where(inArray(noteTags.noteId, touchedIds.slice(i, i + 100)));
	}
	const pairs: { noteId: string; tagId: string }[] = [];
	for (const note of notesIn) {
		if (!importedIds.has(note.id)) continue;
		for (const name of new Set(note.tags)) {
			const tagId = tagIdByName.get(name);
			if (tagId) pairs.push({ noteId: note.id, tagId });
		}
	}
	for (let i = 0; i < pairs.length; i += 200) {
		await db.insert(noteTags).values(pairs.slice(i, i + 200));
	}

	// --- リンク解決・添付の紐付け（必要なものだけ） ---
	for (const note of notesIn) {
		if (!importedIds.has(note.id)) continue;
		if (note.content.includes('[[')) {
			try {
				await updateNoteLinks(note.id, note.content, userId, { isNew: false });
			} catch (error) {
				errors.push({
					id: note.id,
					message: error instanceof Error ? error.message : String(error)
				});
			}
		}
		if (note.content.includes('/uploads/')) {
			try {
				await syncNoteAttachments(note.id, userId, note.content);
			} catch (error) {
				errors.push({
					id: note.id,
					message: error instanceof Error ? error.message : String(error)
				});
			}
		}
	}

	return Response.json({
		imported,
		updated,
		skipped: skipped.length,
		skippedNotes: skipped.slice(0, 20),
		failed: errors.length,
		errors: errors.slice(0, 20)
	});
};
