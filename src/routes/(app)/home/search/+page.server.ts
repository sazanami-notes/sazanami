import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getSessionCached } from '$lib/server/auth-session';
import { isEmbeddingConfigured } from '$lib/server/embedding-env';
import { getBroadcastMode } from '$lib/server/broadcast-mode';
import { keywordSearch, parseSearchMode, SEARCH_PAGE_LIMIT } from '$lib/server/search-keyword';

export const load: PageServerLoad = async ({ request, url, platform, setHeaders }) => {
	const timings: string[] = [];
	const mark = (name: string, startedAt: number) =>
		timings.push(`${name};dur=${(performance.now() - startedAt).toFixed(1)}`);
	/** 計測値を Server-Timing で返す（実機でボトルネックを特定するため） */
	const flushTimings = () => {
		if (timings.length > 0) setHeaders({ 'server-timing': timings.join(', ') });
	};
	const sessionData = await getSessionCached(request.headers);

	if (!sessionData?.session) {
		throw redirect(302, '/login');
	}

	// 配信モード中は公開ノート（公開かつBox）だけを出す
	const tBroadcast = performance.now();
	const broadcastMode = await getBroadcastMode(sessionData.user.id);
	mark('broadcast', tBroadcast);

	const q = (url.searchParams.get('q') || '').trim();
	const mode = parseSearchMode(url.searchParams.get('mode'));
	const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10));

	// 初期表示はキーワード検索のみで即返す（埋め込みAPIの応答を待たない）。
	// ハイブリッド／ベクトル検索は、表示後にブラウザから /api/search を非同期で取得して
	// 結果を差し替える（+page.svelte の $effect）。
	const tRows = performance.now();
	const result = await keywordSearch({
		userId: sessionData.user.id,
		q,
		broadcastMode,
		page,
		limit: SEARCH_PAGE_LIMIT
	});
	mark('rows', tRows);

	flushTimings();
	return {
		q,
		mode,
		// 埋め込みが使える環境かの判定は環境変数を見るだけ（API呼び出しはしない）
		semanticAvailable: isEmbeddingConfigured(platform?.env),
		notes: result.notes,
		pagination: result.pagination
	};
};
