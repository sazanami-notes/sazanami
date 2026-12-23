import { json, type RequestHandler } from '@sveltejs/kit';

import { db, updateNoteLinks } from '$lib/server/db';
import { notes, tags, noteTags } from '$lib/server/db/schema';
import { noteListOrderBy, parseNoteListSort } from '$lib/server/db/note-order';
import {
	noteListTagConditions,
	parseNoteListTags,
	parseNoteListVisibility,
	visibilityConditions
} from '$lib/server/db/note-filter';
import { eq, or, like, sql, and, inArray, type SQL } from 'drizzle-orm';
import { ulid } from 'ulid';
import { getSessionCached } from '$lib/server/auth-session';
import { getBroadcastMode, publicNoteCondition } from '$lib/server/broadcast-mode';
import { syncNoteAttachments } from '$lib/server/note-attachments';
import { generateSlug } from '$lib/utils/slug'; // スラッグ生成ユーティリティをインポート
import { scheduleNoteEmbedding } from '$lib/server/embeddings';
import { sanitizeContentDoc } from '$lib/server/content-doc';
import { resolveNotificationKind, scheduleNoteNotification } from '$lib/server/notify-webhook';

export const GET: RequestHandler = async ({ url, request }) => {
	const session = await getSessionCached(request.headers);
	if (!session) {
		return json({ message: 'Unauthorized' }, { status: 401 });
	}

	const search = url.searchParams.get('search') || '';
	// クエリ値をそのまま信用しない（巨大limit・NaN・負数で全件走査させられないように）
	const page = Math.max(Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1, 1);
	const limit = Math.min(
		Math.max(Number.parseInt(url.searchParams.get('limit') ?? '20', 10) || 20, 1),
		100
	);
	const offset = (page - 1) * limit;
	// statusフィルタ（一覧ページの追加読み込み用）。許可した値以外は無視する
	const allowedStatuses = ['inbox', 'box', 'box-archived', 'box-deleted'];
	const statusParam = url.searchParams.get('status') || '';
	const status = allowedStatuses.includes(statusParam) ? statusParam : '';
	// 並び順。ボックス一覧の並び替え（全件に対してサーバーで並べる）
	const sort = parseNoteListSort(url.searchParams.get('sort'));
	// タグ・公開範囲の絞り込みも一覧と同じく全件にサーバーで掛ける
	const filterTags = parseNoteListTags(url.searchParams);
	const visibility = parseNoteListVisibility(url.searchParams.get('vis'));

	try {
		// 配信モード中は一覧・検索のどちらでも非公開ノートを返さない（設定OFFなら従来どおり）
		const broadcastMode = await getBroadcastMode(session.session.userId);

		const baseWhere: SQL[] = [eq(notes.userId, session.session.userId)];
		if (status) baseWhere.push(eq(notes.status, status));
		if (search) {
			baseWhere.push(or(like(notes.title, `%${search}%`), like(notes.content, `%${search}%`))!);
		}
		if (broadcastMode) baseWhere.push(publicNoteCondition());
		baseWhere.push(...visibilityConditions(visibility), ...noteListTagConditions(filterTags));

		// 総数は一覧と同じ条件（status・検索・配信モード）で数え、一覧クエリと同時に投げる。
		// 条件は and(...baseWhere) を共有するので結果は同じまま、Tursoへの往復を1回減らせる。
		const [notesList, totalCount] = await Promise.all([
			db
				.select()
				.from(notes)
				.where(and(...baseWhere))
				// ページングで重複しないよう、日時 + id の2段キーで必ず一意にする
				.orderBy(...noteListOrderBy(sort))
				.limit(limit)
				.offset(offset),
			db
				.select({ count: sql<number>`COUNT(*)` })
				.from(notes)
				.where(and(...baseWhere))
		]);

		// タグはノートごとに問い合わせず、1クエリでまとめて取得する（N+1対策）
		const noteIds = notesList.map((note) => note.id);
		const tagRows =
			noteIds.length > 0
				? await db
						.select({ noteId: noteTags.noteId, name: tags.name })
						.from(noteTags)
						.innerJoin(tags, eq(noteTags.tagId, tags.id))
						.where(inArray(noteTags.noteId, noteIds))
				: [];

		const tagsByNote = new Map<string, string[]>();
		for (const row of tagRows) {
			if (!row.name) continue;
			const list = tagsByNote.get(row.noteId) ?? [];
			list.push(row.name);
			tagsByNote.set(row.noteId, list);
		}

		const notesWithTags = notesList.map((note) => ({
			...note,
			tags: tagsByNote.get(note.id) ?? []
		}));

		return json({
			notes: notesWithTags,
			pagination: {
				page,
				limit,
				total: totalCount[0].count,
				totalPages: Math.ceil(totalCount[0].count / limit)
			}
		});
	} catch (error) {
		console.error('Error fetching notes:', error);
		return json({ message: 'Internal Server Error' }, { status: 500 });
	}
};

export const POST: RequestHandler = async ({ request, platform }) => {
	const session = await getSessionCached(request.headers);
	if (!session) {
		return json({ message: 'Unauthorized - No session found' }, { status: 401 });
	}

	try {
		let body;
		try {
			body = await request.json();
		} catch (parseError) {
			console.error('JSON parse error:', parseError);
			return json({ message: 'Invalid JSON format' }, { status: 400 });
		}

		if (typeof body !== 'object' || body === null) {
			return json({ message: 'Invalid request body' }, { status: 400 });
		}
		const {
			id,
			title,
			content,
			contentDoc,
			tags: tagNames,
			status,
			parentId
		} = body as {
			id?: string;
			title?: string;
			content?: string;
			contentDoc?: string | null;
			tags?: string[];
			skipTimeline?: boolean;
			status?: string;
			parentId?: string;
		};

		// IDのバリデーション
		let noteId: string;
		if (id) {
			// クライアントから送信されたIDを使用
			// ULIDの形式を簡易的にチェック（実際のプロジェクトではより厳密なバリデーションを推奨）
			if (!/^[0-9A-HJKMNP-TV-Z]{26}$/i.test(id)) {
				return json({ message: 'Invalid ID format' }, { status: 400 });
			}
			noteId = id;
		} else {
			// IDが提供されていない場合は、従来通りサーバー側で生成
			noteId = ulid();
		}

		const now = new Date();
		let noteTitle = title;
		const noteContent = content || '';
		// 編集の正本（TiptapドキュメントJSON）。無効な値なら保存しない
		const noteContentDoc = sanitizeContentDoc(contentDoc);

		// タイムラインや新規作成からのポストの場合、タイトルが未指定（undefined または空文字）であれば自動生成...しない
		if (title === undefined || title.trim() === '') {
			noteTitle = '';
		} else {
			noteTitle = title.trim();
		}

		const noteSlug = noteTitle ? generateSlug(noteTitle) : noteId; // タイトルが空の場合はIDをスラッグにする

		// Boxノートのバリデーション
		if (status === 'box') {
			// タイトルが必須
			if (!noteTitle || noteTitle.trim() === '') {
				return json({ message: 'Boxノートにはタイトルが必要です' }, { status: 400 });
			}
			// タイトルの一意性チェック
			const existingWithSameTitle = await db
				.select({ id: notes.id })
				.from(notes)
				.where(
					and(
						eq(notes.userId, session.session.userId),
						eq(notes.status, 'box'),
						eq(notes.title, noteTitle)
					)
				)
				.limit(1);
			if (existingWithSameTitle.length > 0) {
				return json(
					{ message: `「${noteTitle}」というタイトルのノートが既に存在します` },
					{ status: 409 }
				);
			}
		}

		// リプライの場合、親ノート（自分のもの）の存在チェック
		let parentNoteId: string | null = null;
		if (parentId) {
			const parent = await db
				.select({ id: notes.id })
				.from(notes)
				.where(and(eq(notes.id, parentId), eq(notes.userId, session.session.userId)))
				.limit(1);
			if (parent.length > 0) {
				parentNoteId = parent[0].id;
			}
		}

		// 新規メモを作成（作成行をそのまま返す）
		const [created] = await db
			.insert(notes)
			.values({
				id: noteId,
				userId: session.session.userId,
				title: noteTitle,
				slug: noteSlug, // スラッグを保存
				content: noteContent,
				contentDoc: noteContentDoc,
				createdAt: now,
				updatedAt: now,
				isPublic: false,
				parentId: parentNoteId,
				...(status ? { status } : {})
			})
			.returning();

		// タグの処理（既存タグを一括取得 → 新規タグをまとめて作成）
		if (tagNames && Array.isArray(tagNames) && tagNames.length > 0) {
			const names = [...new Set(tagNames.map((t) => (t || '').trim()).filter(Boolean))];
			if (names.length > 0) {
				const existingTags = await db.select().from(tags).where(inArray(tags.name, names));
				const tagIdByName = new Map(existingTags.map((t) => [t.name, t.id]));
				const newTags = names
					.filter((name) => !tagIdByName.has(name))
					.map((name) => ({ id: ulid(), name, createdAt: now }));
				if (newTags.length > 0) {
					await db.insert(tags).values(newTags);
					newTags.forEach((t) => tagIdByName.set(t.name, t.id));
				}
				await db
					.insert(noteTags)
					.values(names.map((name) => ({ noteId, tagId: tagIdByName.get(name)! })));
			}
		}

		// リンクの解決（新規ノートでリンクが無ければ内部でスキップ）
		await updateNoteLinks(noteId, noteContent, session.session.userId, { isNew: true });

		// 本文が参照している画像をノートに紐付ける（/uploads の公開判定に使う）
		await syncNoteAttachments(noteId, session.session.userId, noteContent);

		// 保存レスポンスは待たせず、裏で埋め込みを更新する
		scheduleNoteEmbedding(platform, created);

		// 公開ページに出る状態で作成された時だけ Discord へ通知する（通常の POST は isPublic=false）
		const notifyKind = resolveNotificationKind(
			{ isPublic: false, status: created.status },
			{ isPublic: Boolean(created.isPublic), status: created.status }
		);
		if (notifyKind) {
			scheduleNoteNotification(platform, {
				origin: new URL(request.url).origin,
				note: created,
				kind: notifyKind,
				userId: session.session.userId
			});
		}

		return json(created, { status: 201 });
	} catch (error) {
		// [デバッグ用ログ] エラー詳細を出力
		console.error('Error creating note:', error);
		// 内部エラーの詳細はクライアントに返さない（情報漏洩対策）。詳細はサーバーログのみ。
		return json({ message: 'Internal Server Error' }, { status: 500 });
	}
};
