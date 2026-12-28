// インポート共通のDB書き込み（Cosense / Notion のインポートから使う）。
// ノートをBOXに作成し、全挿入後に WikiLink 解決・添付の紐付け・埋め込みスケジュールを行う。
import { eq } from 'drizzle-orm';
import { ulid } from 'ulid';
import { db, updateNoteLinks } from '$lib/server/db';
import { notes } from '$lib/server/db/schema';
import { generateSlug } from '$lib/utils/slug';
import { syncNoteAttachments } from '$lib/server/note-attachments';
import { scheduleNoteEmbedding } from '$lib/server/embeddings';

export type ImportNoteInput = {
	title: string;
	content: string;
	createdAt?: Date;
	updatedAt?: Date;
};

export type ImportNotesResult = {
	imported: number;
	skipped: number;
	skippedTitles: string[];
	failed: number;
	errors: string[];
};

export async function importNotes(
	userId: string,
	inputs: ImportNoteInput[],
	platform?: App.Platform
): Promise<ImportNotesResult> {
	const existingRows = await db
		.select({ title: notes.title })
		.from(notes)
		.where(eq(notes.userId, userId));
	const existingTitles = new Set(existingRows.map((row) => row.title));

	const inserted: {
		id: string;
		content: string;
		note: typeof notes.$inferSelect;
	}[] = [];
	const skippedTitles: string[] = [];
	const errors: string[] = [];
	let imported = 0;
	let skipped = 0;

	for (const input of inputs) {
		const title = input.title.trim();
		if (!title) {
			skipped++;
			continue;
		}
		// 同じタイトルのノートが既にあれば上書きせずスキップ（Obsidianインポートと同じ扱い）
		if (existingTitles.has(title)) {
			skipped++;
			skippedTitles.push(title);
			continue;
		}

		const noteId = ulid();
		const now = new Date();
		const createdAt = input.createdAt ?? now;
		const updatedAt = input.updatedAt ?? createdAt;
		try {
			const [created] = await db
				.insert(notes)
				.values({
					id: noteId,
					userId,
					title,
					slug: generateSlug(title) || noteId,
					content: input.content,
					contentDoc: null,
					status: 'box',
					isPublic: false,
					isPinned: false,
					createdAt,
					updatedAt
				})
				.returning();
			existingTitles.add(title);
			inserted.push({ id: noteId, content: input.content, note: created });
			imported++;
		} catch (error) {
			errors.push(`${title}: ${error instanceof Error ? error.message : String(error)}`);
		}
	}

	// パス2: 全挿入後に WikiLink を解決（相互リンクも解決される）
	for (const item of inserted) {
		if (item.content.includes('[[')) {
			try {
				await updateNoteLinks(item.id, item.content, userId, { isNew: true });
			} catch (error) {
				errors.push(
					`${item.note.title}: ${error instanceof Error ? error.message : String(error)}`
				);
			}
		}
		if (item.content.includes('/uploads/')) {
			try {
				await syncNoteAttachments(item.id, userId, item.content);
			} catch (error) {
				errors.push(
					`${item.note.title}: ${error instanceof Error ? error.message : String(error)}`
				);
			}
		}
		scheduleNoteEmbedding(platform, item.note);
	}

	return {
		imported,
		skipped,
		skippedTitles,
		failed: errors.length,
		errors
	};
}
