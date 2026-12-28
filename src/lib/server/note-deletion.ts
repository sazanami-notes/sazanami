// ログイン中ユーザーの全ノート（ゴミ箱・アーカイブ含む）を完全削除する処理。
// アカウント削除（account-deletion.ts）と同じく、SQLite の FK カスケード有効/無効に
// 依存しないよう関連データを明示的に消す。ただしタグ自体・設定・アカウントは残す。
//
// 大量のノート・添付があっても Turso のバインド変数上限に当たらないよう、
// ID の一覧を inArray に渡すのではなく「自分のノート/添付」を引くサブクエリで
// 一括 DELETE する。
import { count, eq, inArray, or } from 'drizzle-orm';
import { db } from '$lib/server/db/connection';
import {
	attachments,
	noteAttachments,
	noteEmbeddings,
	noteLinks,
	noteNotificationQueue,
	noteTags,
	notes,
	timeline
} from '$lib/server/db/schema';
import { getStorageDriver, type R2Bucket } from '$lib/server/storage';

export type DeleteAllNotesResult = {
	deletedNotes: number;
	deletedAttachments: number;
	storageErrors: number;
};

export async function deleteAllNotes(params: {
	userId: string;
	r2?: R2Bucket;
}): Promise<DeleteAllNotesResult> {
	const { userId, r2 } = params;

	// 削除前に件数と添付（ストレージの実体パス）を控える
	const [noteCountRows, attachmentRows] = await Promise.all([
		db.select({ count: count() }).from(notes).where(eq(notes.userId, userId)),
		db
			.select({ id: attachments.id, filePath: attachments.filePath })
			.from(attachments)
			.where(eq(attachments.userId, userId))
	]);
	const deletedNotes = Number(noteCountRows[0]?.count ?? 0);

	// サブクエリは DELETE 実行時に評価されるので、notes を消す前に使う
	const ownedNoteIds = () =>
		db.select({ id: notes.id }).from(notes).where(eq(notes.userId, userId));
	const ownedAttachmentIds = () =>
		db.select({ id: attachments.id }).from(attachments).where(eq(attachments.userId, userId));

	// --- ノートに紐づく派生データ ---
	await db
		.delete(noteNotificationQueue)
		.where(inArray(noteNotificationQueue.noteId, ownedNoteIds()));
	await db.delete(noteEmbeddings).where(inArray(noteEmbeddings.noteId, ownedNoteIds()));
	await db
		.delete(noteLinks)
		.where(
			or(
				inArray(noteLinks.sourceNoteId, ownedNoteIds()),
				inArray(noteLinks.targetNoteId, ownedNoteIds())
			)
		);
	// タグ付け（中間テーブル）だけ消す。tags 自体は残す
	await db.delete(noteTags).where(inArray(noteTags.noteId, ownedNoteIds()));
	await db.delete(timeline).where(inArray(timeline.noteId, ownedNoteIds()));
	await db
		.delete(noteAttachments)
		.where(
			or(
				inArray(noteAttachments.noteId, ownedNoteIds()),
				inArray(noteAttachments.attachmentId, ownedAttachmentIds())
			)
		);

	// --- 添付行とノート本体 ---
	await db.delete(attachments).where(eq(attachments.userId, userId));
	await db.delete(notes).where(eq(notes.userId, userId));

	// --- 添付ファイルの実体をベストエフォート削除（失敗はログのみ） ---
	let storageErrors = 0;
	if (attachmentRows.length > 0) {
		try {
			const storage = await getStorageDriver(r2);
			for (const row of attachmentRows) {
				try {
					await storage.delete(row.filePath);
				} catch (err) {
					storageErrors++;
					console.error(`Failed to delete attachment file (${row.filePath}):`, err);
				}
			}
		} catch (err) {
			storageErrors = attachmentRows.length;
			console.error('Failed to initialize storage driver for note deletion:', err);
		}
	}

	return { deletedNotes, deletedAttachments: attachmentRows.length, storageErrors };
}
