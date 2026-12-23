import { json, type RequestHandler } from '@sveltejs/kit';

import { db, updateNoteLinks } from '$lib/server/db';
import { notes, timeline } from '$lib/server/db/schema';
import { eq, and } from 'drizzle-orm';
import { getSessionCached } from '$lib/server/auth-session';
import { resolveNotificationKind, scheduleNoteNotification } from '$lib/server/notify-webhook';
import { foldRepliesIntoParent } from '$lib/server/reply-fold';
import { syncNoteAttachments } from '$lib/server/note-attachments';
import { scheduleNoteEmbedding } from '$lib/server/embeddings';
export const POST: RequestHandler = async ({ request, params, platform }) => {
	const session = await getSessionCached(request.headers);
	if (!session) {
		return json({ message: 'Unauthorized' }, { status: 401 });
	}

	const noteId = params.id;
	if (!noteId) {
		return json({ message: 'Note ID is required' }, { status: 400 });
	}

	try {
		const body = await request.json();
		const { status } = body as { status: string };

		const validStatuses = ['inbox', 'box', 'archived', 'trash', 'box-archived', 'box-deleted'];
		if (!status || !validStatuses.includes(status)) {
			return json({ message: 'Invalid status provided' }, { status: 400 });
		}

		// 既存のノートの状態を取得
		const existingNote = await db
			.select({
				status: notes.status,
				title: notes.title,
				content: notes.content,
				isPublic: notes.isPublic
			})
			.from(notes)
			.where(and(eq(notes.id, noteId), eq(notes.userId, session.session.userId)))
			.limit(1);

		if (existingNote.length === 0) {
			return json(
				{ message: 'Note not found or you do not have permission to edit it' },
				{ status: 404 }
			);
		}
		const oldStatus = existingNote[0].status;

		// ステータスが実際に変更された場合のみ更新
		if (oldStatus === status) {
			return json({ success: true, message: `Note is already in ${status}` });
		}

		const now = new Date();

		// タイムライン→Box の移動時は、ぶら下がっているリプライ（子孫）を
		// 親の本文に取り込んでから子メモを削除する。親だけ移すとリプライが
		// タイムラインに残り、Boxのノートから見えなくなってしまうため。
		let foldedCount = 0;
		let foldedContent: string | null = null;
		if (status === 'box' && oldStatus === 'inbox') {
			const folded = await foldRepliesIntoParent(
				session.session.userId,
				noteId,
				existingNote[0].content
			);
			foldedCount = folded.foldedCount;
			foldedContent = folded.appended ? `${existingNote[0].content ?? ''}${folded.appended}` : null;
		}

		const result = await db
			.update(notes)
			.set({
				status: status,
				updatedAt: now
			})
			.where(and(eq(notes.id, noteId), eq(notes.userId, session.session.userId)));

		if (result.rowsAffected > 0) {
			// 本文が変わったらリンク・添付・埋め込みを追随させる
			if (foldedContent !== null) {
				await updateNoteLinks(noteId, foldedContent, session.session.userId);
				await syncNoteAttachments(noteId, session.session.userId, foldedContent);
				const fresh = await db
					.select()
					.from(notes)
					.where(and(eq(notes.id, noteId), eq(notes.userId, session.session.userId)))
					.limit(1);
				if (fresh[0]) scheduleNoteEmbedding(platform, fresh[0]);
			}
			// タイムラインイベントを記録
			await db.insert(timeline).values({
				userId: session.session.userId,
				noteId: noteId,
				type: 'note_status_changed',
				createdAt: now,
				metadata: JSON.stringify({ from: oldStatus, to: status })
			});

			// 公開ノートが Box に入って公開ページに出るようになった時に通知する
			// （折り畳みで本文が変わった場合は新しい本文で送る）
			const notifyKind = resolveNotificationKind(
				{ isPublic: Boolean(existingNote[0].isPublic), status: oldStatus },
				{ isPublic: Boolean(existingNote[0].isPublic), status }
			);
			if (notifyKind) {
				scheduleNoteNotification(platform, {
					origin: new URL(request.url).origin,
					note: {
						id: noteId,
						title: existingNote[0].title,
						content: foldedContent !== null ? foldedContent : existingNote[0].content
					},
					kind: notifyKind,
					userId: session.session.userId
				});
			}
		}

		return json({
			success: true,
			message: `Note moved to ${status}`,
			...(foldedCount > 0 ? { foldedReplies: foldedCount } : {})
		});
	} catch (error) {
		console.error('Error updating note status:', error);
		// 内部エラーの詳細はクライアントに返さない（情報漏洩対策）。詳細はサーバーログのみ。
		return json({ message: 'Internal Server Error' }, { status: 500 });
	}
};
