// src/routes/api/search/+server.ts
// 検索ページから非同期に呼ばれる内部API（セッション認証）。
// ハイブリッド／ベクトル検索を返す。SSR の load はキーワード検索だけで即返し、
// この API の応答が届いたらクライアントが結果を差し替える。
import { json, type RequestHandler } from '@sveltejs/kit';

import { getSessionCached } from '$lib/server/auth-session';
import { getBroadcastMode } from '$lib/server/broadcast-mode';
import { isEmbeddingConfigured } from '$lib/server/embedding-env';
import { keywordSearch, parseSearchMode, SEARCH_PAGE_LIMIT } from '$lib/server/search-keyword';
import { hybridSearchResults, semanticSearchResults } from '$lib/server/search-ranked';

export const GET: RequestHandler = async ({ url, request, platform }) => {
	const sessionData = await getSessionCached(request.headers);
	if (!sessionData?.user) {
		return json({ message: 'Unauthorized' }, { status: 401 });
	}

	const q = (url.searchParams.get('q') ?? '').trim();
	if (!q) {
		return json({ message: 'Search query is required' }, { status: 400 });
	}

	const mode = parseSearchMode(url.searchParams.get('mode'));
	const semanticAvailable = isEmbeddingConfigured(platform?.env);
	const userId = sessionData.user.id;

	try {
		const broadcastMode = await getBroadcastMode(userId);

		// 埋め込み未設定の環境は従来どおりキーワードのみ（埋め込みAPIは呼ばない）
		if (mode === 'keyword' || !semanticAvailable) {
			const page = Math.max(1, Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1);
			const result = await keywordSearch({
				userId,
				q,
				broadcastMode,
				page,
				limit: SEARCH_PAGE_LIMIT
			});
			return json({ q, mode, semanticAvailable, ...result });
		}

		const result =
			mode === 'hybrid'
				? await hybridSearchResults({ userId, q, platformEnv: platform?.env, broadcastMode })
				: await semanticSearchResults({ userId, q, platformEnv: platform?.env, broadcastMode });

		return json({ q, mode, ...result });
	} catch (error) {
		console.error('Search failed:', error);
		return json({ message: 'Search failed' }, { status: 500 });
	}
};
