// src/routes/api/link-preview/+server.ts
// Webブックマーク（Notionのブックマーク相当）用に、URL先のOGPを取得する内部API。
// セッションCookie必須・同一オリジンからのみ利用する（CORSは付けない）。
//
// SSRF対策は /api/link-title と同じく safe-fetch.ts に集約（url-guard + DoH + 手動リダイレクト）。
// 取得結果は link_previews にユーザーごとに24時間キャッシュする。
// 取得に失敗しても 4xx/5xx を返すだけで、呼び出し側（エディタ・一覧）は普通のリンクに戻す。
import { json, type RequestHandler } from '@sveltejs/kit';
import { and, eq, gt } from 'drizzle-orm';

import { getSessionCached } from '$lib/server/auth-session';
import { db } from '$lib/server/db/connection';
import { linkPreviews } from '$lib/server/db/schema';
import { parseLinkPreview } from '$lib/server/link-preview';
import { fetchHtmlGuarded, safeFetchStatus } from '$lib/server/safe-fetch';
import { validateTarget } from '$lib/server/url-guard';

/** キャッシュの有効期間（同じURLは24時間取りに行かない） */
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
/** 取得タイムアウト（リダイレクト込み） */
const TIMEOUT_MS = 5_000;
/** 本文の読み込み上限。OGPは<head>内だが、画像URL等を取りこぼさないよう少し広めに取る */
const MAX_BYTES = 128 * 1024;
/** 受け付けるURL長の上限（DBのキー・ログが膨らまないように） */
const MAX_URL_LENGTH = 2_048;

/** DBの行をクライアントへ返す形にする */
function toPreview(row: typeof linkPreviews.$inferSelect) {
	return {
		url: row.url,
		title: row.title,
		description: row.description,
		imageUrl: row.imageUrl,
		siteName: row.siteName,
		fetchedAt: row.fetchedAt.getTime()
	};
}

export const GET: RequestHandler = async ({ request, url }) => {
	const session = await getSessionCached(request.headers);
	if (!session) {
		return json({ ok: false, error: 'unauthorized' }, { status: 401 });
	}
	const userId = session.user.id;

	const raw = url.searchParams.get('url');
	if (!raw) {
		return json({ ok: false, error: 'invalid_url' }, { status: 400 });
	}
	if (raw.length > MAX_URL_LENGTH) {
		return json({ ok: false, error: 'invalid_url' }, { status: 400 });
	}

	// 文字列・リテラル層の検証（file:// / javascript: / 内部IP / 許可外ポートを弾く）
	const target = validateTarget(raw);
	if (!target.ok) {
		return json({ ok: false, error: target.error }, { status: 400 });
	}
	// キャッシュキーは正規化したURL（末尾スラッシュ等の表記ゆれを吸収する）
	const cacheKey = target.url.toString();

	// --- キャッシュ参照 ---
	try {
		const [cached] = await db
			.select()
			.from(linkPreviews)
			.where(
				and(
					eq(linkPreviews.userId, userId),
					eq(linkPreviews.url, cacheKey),
					gt(linkPreviews.fetchedAt, new Date(Date.now() - CACHE_TTL_MS))
				)
			)
			.limit(1);
		if (cached) {
			return json({ ok: true, cached: true, preview: toPreview(cached) });
		}
	} catch (error) {
		// キャッシュが読めなくても取得自体は続行する（表示を止めない）
		console.error('link-preview cache read failed:', error);
	}

	// --- 取得（SSRFガード・タイムアウト・サイズ上限つき） ---
	const fetched = await fetchHtmlGuarded(cacheKey, { timeoutMs: TIMEOUT_MS, maxBytes: MAX_BYTES });
	if (!fetched.ok) {
		return json({ ok: false, error: fetched.error }, { status: safeFetchStatus(fetched.error) });
	}

	const preview = parseLinkPreview(fetched.html, fetched.finalUrl);
	const fetchedAt = new Date();

	// --- キャッシュ保存（失敗してもレスポンスは返す） ---
	try {
		await db
			.insert(linkPreviews)
			.values({
				userId,
				url: cacheKey,
				title: preview.title,
				description: preview.description,
				imageUrl: preview.imageUrl,
				siteName: preview.siteName,
				fetchedAt
			})
			.onConflictDoUpdate({
				target: [linkPreviews.userId, linkPreviews.url],
				set: {
					title: preview.title,
					description: preview.description,
					imageUrl: preview.imageUrl,
					siteName: preview.siteName,
					fetchedAt
				}
			});
	} catch (error) {
		console.error('link-preview cache write failed:', error);
	}

	return json({
		ok: true,
		cached: false,
		preview: {
			url: cacheKey,
			title: preview.title,
			description: preview.description,
			imageUrl: preview.imageUrl,
			siteName: preview.siteName,
			fetchedAt: fetchedAt.getTime()
		}
	});
};
