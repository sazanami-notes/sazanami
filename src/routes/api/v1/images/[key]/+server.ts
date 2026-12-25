// src/routes/api/v1/images/[key]/+server.ts
// Bearer（read）トークンでも所有者本人の画像バイトを取得できる配信エンドポイント。
// /uploads/<key> は公開ノート限定＋セッション前提なので、外部AI/MCP向けに別ルートを用意する。
// 他人の画像・存在しない key は同じ404（存在確認もさせない）。
import type { RequestHandler } from './$types';
import type { R2Bucket } from '$lib/server/storage';
import { and, eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { attachments } from '$lib/server/db/schema';
import { getPrincipal, hasScope } from '$lib/server/api-auth';
import { CORS_HEADERS, apiError, preflight } from '$lib/server/api-response';
import { imageContentType, normalizeImageKey } from '$lib/server/image-alt';

export const OPTIONS: RequestHandler = () => preflight();

export const GET: RequestHandler = async ({ request, params, platform }) => {
	const principal = await getPrincipal(request);
	if (!principal) return apiError(401, 'unauthorized', '認証が必要です');
	if (!hasScope(principal, 'read'))
		return apiError(403, 'insufficient_scope', 'readスコープが必要です');

	// `..` を含む・スラッシュを含む等の不正キーは400。拡張子も許可画像のみ。
	const key = normalizeImageKey(params.key);
	if (!key) return apiError(400, 'invalid_key', '画像キーが不正です');
	const contentType = imageContentType(key);
	if (!contentType) return apiError(400, 'invalid_key', '許可されていない画像形式です');

	const [row] = await db
		.select({ id: attachments.id })
		.from(attachments)
		.where(
			and(eq(attachments.userId, principal.userId), eq(attachments.filePath, `uploads/${key}`))
		)
		.limit(1);
	if (!row) return apiError(404, 'not_found', '画像が見つかりません');

	const bucket = (platform?.env as { R2?: R2Bucket } | undefined)?.R2;
	if (!bucket) return apiError(404, 'not_found', '画像が見つかりません');

	const object = await bucket.get(`uploads/${key}`);
	if (!object) return apiError(404, 'not_found', '画像が見つかりません');

	const headers: Record<string, string> = {
		...CORS_HEADERS,
		'content-type': contentType,
		'content-length': String(object.size),
		'x-content-type-options': 'nosniff',
		'content-security-policy': "default-src 'none'; sandbox",
		etag: object.httpEtag,
		'cache-control': 'private, max-age=60'
	};

	return new Response(object.body, { headers });
};
