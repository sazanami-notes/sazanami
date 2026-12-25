// アカウント削除（退会）の本体処理。
// ユーザーに紐づく全データを明示的に削除する（SQLite の FK カスケード有効/無効に依存しない）。
// user 行は最後に削除するので、途中で失敗しても再実行すれば残りを消せる。
// 添付ファイルの実体（R2/local）は DB 削除後にベストエフォートで消す（失敗はログのみ）。
import { and, eq, inArray, or, sql } from 'drizzle-orm';
import { db } from '$lib/server/db/connection';
import {
	notes,
	tags,
	noteTags,
	noteLinks,
	attachments,
	noteAttachments,
	timeline,
	themes,
	userSettings,
	apiTokens,
	linkPreviews,
	noteEmbeddings,
	userWebhooks,
	noteNotificationQueue,
	user,
	session,
	account,
	verification,
	passkey,
	twoFactor,
	emailChangeRequests
} from '$lib/server/db/schema';
import { getStorageDriver, type R2Bucket } from '$lib/server/storage';

export type DeleteAccountResult = {
	deletedAttachments: number;
	storageErrors: number;
};

export async function deleteAccountData(params: {
	userId: string;
	email: string;
	r2?: R2Bucket;
}): Promise<DeleteAccountResult> {
	const { userId, email, r2 } = params;

	// 削除対象のノート・添付・タグIDを先に収集する（削除後は引けないため）
	const noteRows = await db.select({ id: notes.id }).from(notes).where(eq(notes.userId, userId));
	const noteIds = noteRows.map((n) => n.id);

	const attachmentRows = await db
		.select({ id: attachments.id, filePath: attachments.filePath })
		.from(attachments)
		.where(eq(attachments.userId, userId));
	const attachmentIds = attachmentRows.map((a) => a.id);

	let tagIds: string[] = [];
	if (noteIds.length > 0) {
		const tagRows = await db
			.selectDistinct({ tagId: noteTags.tagId })
			.from(noteTags)
			.where(inArray(noteTags.noteId, noteIds));
		tagIds = tagRows.map((t) => t.tagId);
	}

	// --- ノートに紐づく派生データ（外部キーで消えるが明示的に消す） ---
	if (noteIds.length > 0) {
		await db.delete(noteNotificationQueue).where(inArray(noteNotificationQueue.noteId, noteIds));
		await db.delete(noteEmbeddings).where(inArray(noteEmbeddings.noteId, noteIds));
		await db
			.delete(noteLinks)
			.where(
				or(inArray(noteLinks.sourceNoteId, noteIds), inArray(noteLinks.targetNoteId, noteIds))
			);
		await db.delete(noteTags).where(inArray(noteTags.noteId, noteIds));
	}
	if (noteIds.length > 0) {
		await db.delete(noteAttachments).where(inArray(noteAttachments.noteId, noteIds));
	}
	if (attachmentIds.length > 0) {
		await db.delete(noteAttachments).where(inArray(noteAttachments.attachmentId, attachmentIds));
	}

	// タグは全ユーザー共有テーブル（user_id 無し）。本人のノートにしか使われていない
	// 孤立タグだけを消し、他ユーザーのノートが使っているタグは残す。
	if (tagIds.length > 0) {
		await db
			.delete(tags)
			.where(
				and(
					inArray(tags.id, tagIds),
					sql`not exists (select 1 from ${noteTags} where ${noteTags.tagId} = ${tags.id})`
				)
			);
	}

	// --- ユーザー所有のデータ ---
	await db.delete(timeline).where(eq(timeline.userId, userId));
	await db.delete(attachments).where(eq(attachments.userId, userId));
	await db.delete(notes).where(eq(notes.userId, userId));
	await db.delete(themes).where(eq(themes.userId, userId));
	await db.delete(userSettings).where(eq(userSettings.userId, userId));
	await db.delete(apiTokens).where(eq(apiTokens.userId, userId));
	await db.delete(linkPreviews).where(eq(linkPreviews.userId, userId));
	await db.delete(userWebhooks).where(eq(userWebhooks.userId, userId));

	// --- better-auth の認証データ ---
	await db.delete(passkey).where(eq(passkey.userId, userId));
	await db.delete(twoFactor).where(eq(twoFactor.userId, userId));
	await db.delete(emailChangeRequests).where(eq(emailChangeRequests.userId, userId));
	await db.delete(session).where(eq(session.userId, userId));
	await db.delete(account).where(eq(account.userId, userId));
	// verification は user_id を持たない。メールアドレスを identifier に持つ行だけ消す
	// （magic-link:/reset-password: 等のトークン識別子はユーザーに紐付かないため対象外＝期限切れで消える）
	if (email) {
		await db.delete(verification).where(eq(verification.identifier, email));
	}

	// user 行は最後に消す
	await db.delete(user).where(eq(user.id, userId));

	// --- 添付ファイルの実体をベストエフォート削除 ---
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
			console.error('Failed to initialize storage driver for account deletion:', err);
		}
	}

	return { deletedAttachments: attachmentRows.length, storageErrors };
}
