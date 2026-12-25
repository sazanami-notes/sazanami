// src/routes/api/v1/images/alt/+server.ts
// ノート本文（Markdown）と content_doc（Tiptap JSON）の画像 alt だけを書き換える。
// 本文の他の部分・タイトル/ステータス等・リンク・埋め込み・通知には触れない。
import type { RequestHandler } from './$types';
import { and, eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { notes } from '$lib/server/db/schema';
import { getPrincipal, hasScope } from '$lib/server/api-auth';
import { apiError, apiJson, preflight } from '$lib/server/api-response';
import {
	normalizeImageAlt,
	normalizeImageKey,
	setImageAltInContentDoc,
	setImageAltInMarkdown
} from '$lib/server/image-alt';

export const OPTIONS: RequestHandler = () => preflight();

type AltBody = {
	noteId?: unknown;
	url?: unknown;
	alt?: unknown;
};

export const PUT: RequestHandler = async ({ request }) => {
	const principal = await getPrincipal(request);
	if (!principal) return apiError(401, 'unauthorized', '認証が必要です');
	if (!hasScope(principal, 'write'))
		return apiError(403, 'insufficient_scope', 'writeスコープが必要です');

	let body: AltBody;
	try {
		body = (await request.json()) as AltBody;
	} catch {
		return apiError(400, 'invalid_json', 'JSONボディが必要です');
	}

	const noteId = typeof body.noteId === 'string' ? body.noteId.trim() : '';
	if (!noteId) return apiError(400, 'note_id_required', 'noteIdが必要です');
	const key = typeof body.url === 'string' ? normalizeImageKey(body.url) : '';
	if (!key) return apiError(400, 'invalid_url', 'urlは /uploads/<key> 形式で指定してください');
	if (typeof body.alt !== 'string')
		return apiError(400, 'invalid_alt', 'altは文字列で指定してください');

	const alt = normalizeImageAlt(body.alt);
	const url = `/uploads/${key}`;

	const [existing] = await db
		.select({
			id: notes.id,
			content: notes.content,
			contentDoc: notes.contentDoc
		})
		.from(notes)
		.where(and(eq(notes.id, noteId), eq(notes.userId, principal.userId)))
		.limit(1);
	if (!existing) return apiError(404, 'not_found', 'ノートが見つかりません');

	const markdownResult = setImageAltInMarkdown(existing.content ?? '', url, alt);
	if (markdownResult.replaced === 0) {
		return apiError(422, 'image_not_found', 'ノート内に該当する画像が見つかりません');
	}
	const nextContent = markdownResult.content;

	// content_doc が null のままなら null のまま（消さない・新規生成もしない）
	const nextDoc =
		existing.contentDoc === null ? null : setImageAltInContentDoc(existing.contentDoc, url, alt);

	const contentChanged = nextContent !== (existing.content ?? '');
	const docChanged = existing.contentDoc !== null && nextDoc !== existing.contentDoc;

	if (contentChanged || docChanged) {
		const fields: Record<string, unknown> = { updatedAt: new Date() };
		if (contentChanged) fields.content = nextContent;
		if (docChanged && nextDoc !== null) fields.contentDoc = nextDoc;
		await db
			.update(notes)
			.set(fields)
			.where(and(eq(notes.id, noteId), eq(notes.userId, principal.userId)));
	}

	return apiJson({ ok: true, noteId, url, alt, updated: markdownResult.replaced });
};
