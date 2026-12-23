import { json, type RequestHandler } from '@sveltejs/kit';

import { db, updateNoteLinks, updateBacklinksOnTitleChange } from '$lib/server/db';
import { notes, tags, noteTags, timeline } from '$lib/server/db/schema';
import { eq, and, ne, inArray } from 'drizzle-orm';
import { ulid } from 'ulid';
import { getSessionCached } from '$lib/server/auth-session';
import { syncNoteAttachments } from '$lib/server/note-attachments';
import { generateSlug } from '$lib/utils/slug'; // スラッグ生成ユーティリティをインポート
import { scheduleNoteEmbedding } from '$lib/server/embeddings';
import { resolveNotificationKind, scheduleNoteNotification } from '$lib/server/notify-webhook';
import { sanitizeContentDoc } from '$lib/server/content-doc';

export const GET: RequestHandler = async ({ params, request }) => {
	const session = await getSessionCached(request.headers);
	if (!session) {
		return new Response('Unauthorized', { status: 401 });
	}

	if (!params.id) {
		return new Response('Note ID is required', { status: 400 });
	}

	const noteId = params.id; // 型を固定するためにローカル変数に代入

	try {
		const note = await db
			.select()
			.from(notes)
			.where(and(eq(notes.id, noteId), eq(notes.userId, session.session.userId)))
			.limit(1);

		if (note.length === 0) {
			return new Response('Note not found', { status: 404 });
		}

		// タグを取得
		const noteTagsList = await db
			.select({ name: tags.name })
			.from(noteTags)
			.leftJoin(tags, eq(noteTags.tagId, tags.id))
			.where(eq(noteTags.noteId, noteId));

		const noteWithTags = {
			...note[0],
			tags: [...new Set(noteTagsList.map((nt) => nt.name).filter(Boolean))]
		};

		return json(noteWithTags);
	} catch (error) {
		console.error('Error fetching note:', error);
		return new Response('Internal Server Error', { status: 500 });
	}
};

export const PUT: RequestHandler = async ({ params, request, platform }) => {
	const session = await getSessionCached(request.headers);
	if (!session) {
		return new Response('Unauthorized', { status: 401 });
	}

	if (!params.id) {
		return new Response('Note ID is required', { status: 400 });
	}

	const noteId = params.id; // 型を固定するためにローカル変数に代入

	try {
		const body = await request.json();
		if (typeof body !== 'object' || body === null) {
			return new Response('Invalid request body', { status: 400 });
		}
		const {
			title,
			content,
			contentDoc,
			tags: tagNames,
			context,
			isPublic
		} = body as {
			title?: string;
			content?: string;
			contentDoc?: string | null;
			tags?: string[];
			context?: string | null;
			isPublic?: boolean;
		};

		// ノートが存在するか確認
		const existingNote = await db
			.select()
			.from(notes)
			.where(and(eq(notes.id, noteId), eq(notes.userId, session.session.userId)))
			.limit(1);

		if (existingNote.length === 0) {
			return new Response('Note not found', { status: 404 });
		}

		const now = new Date();
		const titleChanged = title !== undefined && title !== existingNote[0].title;
		const contentChanged = content !== undefined && content !== existingNote[0].content;
		// content_doc（編集の正本）。未指定なら触らない。
		// Markdownのcontentだけが更新された時は content_doc を消して、次回Markdownから読み直させる
		const contentDocProvided = contentDoc !== undefined;
		const nextContentDoc = contentDocProvided ? sanitizeContentDoc(contentDoc) : null;
		const contentDocChanged =
			contentDocProvided && nextContentDoc !== (existingNote[0].contentDoc ?? null);
		const contextChanged = context !== undefined && context !== existingNote[0].context;
		const isPublicChanged =
			typeof isPublic === 'boolean' && isPublic !== Boolean(existingNote[0].isPublic);
		const tagsProvided = Array.isArray(tagNames);

		const updatedFields: Record<string, unknown> = {};
		const metadata: {
			changes: Record<string, unknown>;
		} = {
			changes: {}
		};

		if (titleChanged) {
			updatedFields.title = title;
			updatedFields.slug = generateSlug(title);
			metadata.changes.title = { before: existingNote[0].title, after: title };
		}
		if (contentChanged) {
			updatedFields.content = content;
			if (!contentDocProvided) updatedFields.contentDoc = null;
			// metadata.changes.content = true;
		}
		if (contentDocChanged) {
			updatedFields.contentDoc = nextContentDoc;
		}
		if (contextChanged) {
			updatedFields.context = context;
			metadata.changes.context = { before: existingNote[0].context, after: context };
		}
		if (isPublicChanged) {
			updatedFields.isPublic = isPublic;
			metadata.changes.isPublic = {
				before: Boolean(existingNote[0].isPublic),
				after: isPublic
			};
		}
		if (contentChanged) {
			// updatedFields.content = content; handled above
			// metadata.changes.content = true; // コンテンツの変更は差分ではなく変更があったことだけ記録
		}

		if (titleChanged || contentChanged || contentDocChanged || contextChanged || isPublicChanged) {
			updatedFields.updatedAt = now;
		}

		// Boxノートのタイトル変更時に一意性チェック
		if (titleChanged && existingNote[0].status === 'box' && title.trim() !== '') {
			const duplicate = await db
				.select({ id: notes.id })
				.from(notes)
				.where(
					and(
						eq(notes.userId, session.session.userId),
						eq(notes.status, 'box'),
						eq(notes.title, title.trim()),
						ne(notes.id, noteId) // 自分自身は除外
					)
				)
				.limit(1);
			if (duplicate.length > 0) {
				return json(
					{ message: `「${title.trim()}」というタイトルのノートが既に存在します` },
					{ status: 409 }
				);
			}
		}

		if (
			!titleChanged &&
			!contentChanged &&
			!contentDocChanged &&
			!tagsProvided &&
			!contextChanged &&
			!isPublicChanged
		) {
			const noteTagsList = await db
				.select({ name: tags.name })
				.from(noteTags)
				.leftJoin(tags, eq(noteTags.tagId, tags.id))
				.where(eq(noteTags.noteId, noteId));

			return json({
				...existingNote[0],
				tags: [...new Set(noteTagsList.map((nt) => nt.name).filter(Boolean))],
				resolvedLinks: existingNote[0].resolvedLinks
			});
		}

		// ノートを更新
		if (Object.keys(updatedFields).length > 0) {
			await db
				.update(notes)
				.set(updatedFields)
				.where(and(eq(notes.id, noteId), eq(notes.userId, session.session.userId)));
		}

		// 本文が変わったら、参照している画像の紐付けを更新する
		if (contentChanged) {
			await syncNoteAttachments(noteId, session.session.userId, content);
		}

		// タイムラインイベントを記録
		if (Object.keys(metadata.changes).length > 0) {
			await db.insert(timeline).values({
				userId: session.session.userId,
				noteId: noteId,
				type: 'note_updated',
				createdAt: now,
				metadata: JSON.stringify(metadata)
			});
		}

		// タグの変更を検知してタイムラインに記録
		let tagsChanged = false;
		if (tagsProvided) {
			const oldTagsResult = await db
				.select({ name: tags.name })
				.from(noteTags)
				.leftJoin(tags, eq(noteTags.tagId, tags.id))
				.where(eq(noteTags.noteId, noteId));
			const oldTagNames = new Set(oldTagsResult.map((t) => t.name).filter(Boolean) as string[]);
			const newTagNames = new Set(tagNames.map((t) => t.trim()).filter(Boolean));

			const addedTags = [...newTagNames].filter((t) => !oldTagNames.has(t));
			const removedTags = [...oldTagNames].filter((t) => !newTagNames.has(t));
			tagsChanged = addedTags.length > 0 || removedTags.length > 0;

			if (tagsChanged) {
				await db.insert(timeline).values({
					userId: session.session.userId,
					noteId: noteId,
					type: 'note_tags_updated',
					createdAt: now,
					metadata: JSON.stringify({
						added: addedTags,
						removed: removedTags
					})
				});
			}

			if (tagsChanged) {
				await db
					.update(notes)
					.set({ updatedAt: now })
					.where(and(eq(notes.id, noteId), eq(notes.userId, session.session.userId)));
			}

			// 既存のタグをクリア
			await db.delete(noteTags).where(eq(noteTags.noteId, noteId));

			// 新しいタグを設定（タグごとに3往復せず、一括取得→一括作成→一括紐付け＝N+1対策）
			const normalizedTagNames = [
				...new Set(tagNames.map((t) => (t || '').trim()).filter(Boolean))
			];
			if (normalizedTagNames.length > 0) {
				const existingTags = await db
					.select()
					.from(tags)
					.where(inArray(tags.name, normalizedTagNames));
				const tagIdByName = new Map(existingTags.map((t) => [t.name, t.id]));
				const newTags = normalizedTagNames
					.filter((name) => !tagIdByName.has(name))
					.map((name) => ({ id: ulid(), name, createdAt: now }));
				if (newTags.length > 0) {
					await db.insert(tags).values(newTags);
					newTags.forEach((t) => tagIdByName.set(t.name, t.id));
				}
				await db
					.insert(noteTags)
					.values(normalizedTagNames.map((name) => ({ noteId, tagId: tagIdByName.get(name)! })));
			}
		}

		// After updating the note, update its links
		if (contentChanged) {
			const finalContent = content !== undefined ? content : existingNote[0].content;
			await updateNoteLinks(noteId, finalContent || '', session.session.userId);
		}

		// タイトルが変更された場合、他のノートからのWikiLink（バックリンク）を更新
		if (titleChanged && existingNote[0].title) {
			await updateBacklinksOnTitleChange(
				noteId,
				existingNote[0].title,
				title,
				session.session.userId
			);
		}

		const updatedNote = await db
			.select()
			.from(notes)
			.where(and(eq(notes.id, noteId), eq(notes.userId, session.session.userId)))
			.limit(1);

		// タグを取得
		const noteTagsList = await db
			.select({ name: tags.name })
			.from(noteTags)
			.leftJoin(tags, eq(noteTags.tagId, tags.id))
			.where(eq(noteTags.noteId, noteId));

		const noteWithTags = {
			...updatedNote[0],
			tags: [...new Set(noteTagsList.map((nt) => nt.name).filter(Boolean))],
			resolvedLinks: updatedNote[0].resolvedLinks // ここで明示的に含める（select * なので本来含まれるが確認用）
		};

		// 保存レスポンスは待たせず、裏で埋め込みを更新する
		scheduleNoteEmbedding(platform, noteWithTags);

		// 公開通知: false→true は「公開」、既に公開のノートの更新は「更新」。
		// 非公開化・変更なし（早期リターン済み）では送らない。
		const didUpdate = Object.keys(updatedFields).length > 0 || tagsChanged;
		const notifyKind = resolveNotificationKind(
			{
				isPublic: Boolean(existingNote[0].isPublic),
				status: existingNote[0].status ?? 'inbox'
			},
			{ isPublic: Boolean(noteWithTags.isPublic), status: noteWithTags.status }
		);
		if (didUpdate && notifyKind) {
			scheduleNoteNotification(platform, {
				origin: new URL(request.url).origin,
				note: noteWithTags,
				kind: notifyKind,
				userId: session.session.userId
			});
		}

		return json(noteWithTags);
	} catch (error) {
		console.error('Error updating note:', error);
		return new Response('Internal Server Error', { status: 500 });
	}
};

export const DELETE: RequestHandler = async ({ params, request }) => {
	const session = await getSessionCached(request.headers);
	if (!session) {
		return new Response('Unauthorized', { status: 401 });
	}

	if (!params.id) {
		return new Response('Note ID is required', { status: 400 });
	}

	const noteId = params.id; // 型を固定するためにローカル変数に代入

	try {
		// ノートが存在するか確認
		const existingNote = await db
			.select()
			.from(notes)
			.where(and(eq(notes.id, noteId), eq(notes.userId, session.session.userId)))
			.limit(1);

		if (existingNote.length === 0) {
			return new Response('Note not found', { status: 404 });
		}

		// 関連するタグの関連付けを削除
		await db.delete(noteTags).where(eq(noteTags.noteId, noteId));

		// タイムラインイベントを記録 (ノート削除前に)
		await db.insert(timeline).values({
			userId: session.session.userId,
			noteId: noteId,
			type: 'note_deleted',
			createdAt: new Date(),
			metadata: JSON.stringify({ title: existingNote[0].title })
		});

		// ノートを削除
		await db
			.delete(notes)
			.where(and(eq(notes.id, noteId), eq(notes.userId, session.session.userId)));

		return new Response(null, { status: 204 });
	} catch (error) {
		console.error('Error deleting note:', error);
		return new Response('Internal Server Error', { status: 500 });
	}
};
