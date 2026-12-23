// エクスポート（セッション認証）。
//   GET /api/export?format=sazanami  … Sazanami形式の完全バックアップJSON（インポートで復元可能）
//   GET /api/export?format=obsidian  … Obsidian形式（frontmatter付き .md のZIP、画像は _attachments/ に同梱）
import type { RequestHandler } from './$types';
import { db } from '$lib/server/db';
import { notes, tags } from '$lib/server/db/schema';
import { asc, eq } from 'drizzle-orm';
import JSZip from 'jszip';
import { getSessionCached } from '$lib/server/auth-session';
import { getTagsMap } from '$lib/server/api-notes';
import type { R2Bucket } from '$lib/server/storage';
import {
	referencedUploadKeys,
	rewriteUploadPaths,
	toObsidianFiles,
	toSazanamiBackup
} from '$lib/server/backup';

const MAX_NOTES = 20000;

function today(): string {
	return new Date().toISOString().slice(0, 10);
}

export const GET: RequestHandler = async ({ request, url, platform }) => {
	const session = await getSessionCached(request.headers);
	if (!session?.user) {
		return new Response(JSON.stringify({ message: 'Unauthorized' }), {
			status: 401,
			headers: { 'content-type': 'application/json' }
		});
	}
	const userId = session.user.id;
	const format = url.searchParams.get('format') === 'obsidian' ? 'obsidian' : 'sazanami';

	const rows = await db
		.select()
		.from(notes)
		.where(eq(notes.userId, userId))
		.orderBy(asc(notes.id))
		.limit(MAX_NOTES);
	const tagsMap = await getTagsMap(rows.map((row) => row.id));

	if (format === 'sazanami') {
		const pinned = await db.select({ name: tags.name }).from(tags).where(eq(tags.isPinned, true));
		const backup = toSazanamiBackup(
			rows,
			tagsMap,
			pinned.map((t) => t.name)
		);
		return new Response(JSON.stringify(backup, null, 2), {
			headers: {
				'content-type': 'application/json; charset=utf-8',
				'content-disposition': `attachment; filename="sazanami-backup-${today()}.json"`,
				'cache-control': 'no-store'
			}
		});
	}

	// Obsidian形式（Markdown + 画像）
	const files = toObsidianFiles(rows, tagsMap);
	const zip = new JSZip();
	const r2 = (platform?.env as { R2?: R2Bucket } | undefined)?.R2;
	let includedImages = 0;
	const attachmentKeys = r2 ? referencedUploadKeys(rows.map((row) => row.content ?? '')) : [];
	const availableKeys = new Set<string>();
	if (r2) {
		for (const key of attachmentKeys) {
			const object = await r2.get(`uploads/${key}`);
			if (!object) continue;
			zip.file(`_attachments/${key}`, await new Response(object.body).arrayBuffer());
			availableKeys.add(key);
			includedImages++;
		}
	}
	for (const file of files) {
		const content = r2 ? rewriteUploadPaths(file.content) : file.content;
		zip.file(file.name, content);
	}
	const data = await zip.generateAsync({ type: 'arraybuffer' });
	return new Response(data, {
		headers: {
			'content-type': 'application/zip',
			'content-disposition': `attachment; filename="sazanami-obsidian-${today()}.zip"`,
			'cache-control': 'no-store',
			// 画像を同梱できたかどうかをUIから確認できるようにする
			'x-sazanami-attachments': r2 ? `included:${includedImages}` : 'skipped'
		}
	});
};
