import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { db } from '$lib/server/db';
import { attachments } from '$lib/server/db/schema';
import { getSessionCached } from '$lib/server/auth-session';
import { getStorageDriver, type R2Bucket } from '$lib/server/storage';
import { ulid } from 'ulid';
import { eq, and, desc } from 'drizzle-orm';
import { getMediaUsage, isOverQuota, resolveMediaQuotaBytes } from '$lib/server/media-quota';

// 許可する MIME タイプ
// SVGは同一オリジンでスクリプトを実行できるため受け付けない（保存型XSS対策）
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif'];

/** Content-Type はクライアント申告なので、先頭バイトで実体を確認する */
function looksLikeImage(buffer: Buffer, mime: string): boolean {
	const b = buffer;
	if (b.length < 12) return false;
	switch (mime) {
		case 'image/png':
			return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
		case 'image/jpeg':
			return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
		case 'image/gif':
			return b.toString('ascii', 0, 4) === 'GIF8';
		case 'image/webp':
			return b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP';
		case 'image/avif': {
			const brand = b.toString('ascii', 8, 12);
			return b.toString('ascii', 4, 8) === 'ftyp' && (brand === 'avif' || brand === 'avis');
		}
		default:
			return false;
	}
}

// 最大ファイルサイズ (10MB)
const MAX_FILE_SIZE = 10 * 1024 * 1024;

// limit/offset は数値以外・負数・NaN を既定値に落として 1〜100 にクランプする
function parseLimit(raw: string | null): number {
	const n = Number.parseInt(raw ?? '', 10);
	if (!Number.isFinite(n) || n < 1) return 50;
	return Math.min(n, 100);
}

function parseOffset(raw: string | null): number {
	const n = Number.parseInt(raw ?? '', 10);
	if (!Number.isFinite(n) || n < 0) return 0;
	return n;
}

// --------------------------------------------------------
// GET /api/attachments - ユーザーの画像一覧
// --------------------------------------------------------
export const GET: RequestHandler = async ({ request, url }) => {
	const session = await getSessionCached(request.headers);
	if (!session?.user) {
		return json({ message: 'Unauthorized' }, { status: 401 });
	}

	const limit = parseLimit(url.searchParams.get('limit'));
	const offset = parseOffset(url.searchParams.get('offset'));

	const rows = await db
		.select()
		.from(attachments)
		.where(eq(attachments.userId, session.user.id))
		.orderBy(desc(attachments.createdAt))
		.limit(limit)
		.offset(offset);

	return json(rows);
};

// --------------------------------------------------------
// POST /api/attachments - ファイルアップロード
// --------------------------------------------------------
export const POST: RequestHandler = async ({ request, platform }) => {
	const session = await getSessionCached(request.headers);
	if (!session?.user) {
		return json({ message: 'Unauthorized' }, { status: 401 });
	}

	try {
		const formData = await request.formData();
		const file = formData.get('file') as File | null;

		if (!file) {
			return json({ message: 'No file uploaded' }, { status: 400 });
		}

		if (!ALLOWED_MIME_TYPES.includes(file.type)) {
			return json({ message: 'File type not allowed' }, { status: 415 });
		}

		if (file.size > MAX_FILE_SIZE) {
			return json({ message: 'File too large (max 10MB)' }, { status: 413 });
		}

		// 容量上限（MEDIA_QUOTA_BYTES）。未設定なら無制限＝集計クエリも走らせない
		const limitBytes = resolveMediaQuotaBytes(platform?.env as Record<string, unknown> | undefined);
		if (limitBytes !== null) {
			const { usedBytes } = await getMediaUsage(session.user.id);
			if (isOverQuota(usedBytes, file.size, limitBytes)) {
				const mb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
				return json(
					{
						message: `メディアの容量上限を超えています（使用 ${mb(usedBytes)} / 上限 ${mb(limitBytes)}）`,
						usedBytes,
						limitBytes
					},
					{ status: 413 }
				);
			}
		}

		const fileId = ulid();
		const buffer = Buffer.from(await file.arrayBuffer());

		if (!looksLikeImage(buffer, file.type)) {
			return json({ message: 'File content does not match its type' }, { status: 415 });
		}

		const storage = await getStorageDriver((platform?.env as { R2?: R2Bucket } | undefined)?.R2);
		const { url, filePath } = await storage.upload({
			fileId,
			fileName: file.name,
			buffer,
			mimeType: file.type
		});

		const newAttachment = {
			id: fileId,
			userId: session.user.id,
			fileName: file.name,
			filePath,
			mimeType: file.type,
			fileSize: file.size,
			createdAt: new Date()
		};

		await db.insert(attachments).values(newAttachment);

		return json({ success: true, url, id: fileId, fileName: file.name }, { status: 201 });
	} catch (error) {
		console.error('Error handling file upload:', error);
		return json({ message: 'Internal Server Error' }, { status: 500 });
	}
};

// --------------------------------------------------------
// DELETE /api/attachments?id=XXX - 画像削除
// --------------------------------------------------------
export const DELETE: RequestHandler = async ({ request, url, platform }) => {
	const session = await getSessionCached(request.headers);
	if (!session?.user) {
		return json({ message: 'Unauthorized' }, { status: 401 });
	}

	const id = url.searchParams.get('id');
	if (!id) {
		return json({ message: 'id is required' }, { status: 400 });
	}

	// 自分のファイルか確認
	const rows = await db
		.select()
		.from(attachments)
		.where(and(eq(attachments.id, id), eq(attachments.userId, session.user.id)))
		.limit(1);

	if (rows.length === 0) {
		return json({ message: 'Not found' }, { status: 404 });
	}

	const attachment = rows[0];

	try {
		const storage = await getStorageDriver((platform?.env as { R2?: R2Bucket } | undefined)?.R2);
		await storage.delete(attachment.filePath);
	} catch (err) {
		console.error('Storage delete error:', err);
		// ストレージ削除失敗でもDBは削除する（孤立ファイルより孤立DBレコードの方がマシ）
	}

	await db
		.delete(attachments)
		.where(and(eq(attachments.id, id), eq(attachments.userId, session.user.id)));

	return json({ success: true });
};
