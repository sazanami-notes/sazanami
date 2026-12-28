// アプリシェル（(app) 配下の全ページ）のレイアウトload。
// 右サイドバー用に連続ログインと直近120日の日別件数だけを軽量に取得する。
import type { LayoutServerLoad } from './$types';
import { getSessionCached } from '$lib/server/auth-session';
import { getSidebarActivity } from '$lib/server/activity';

export const load: LayoutServerLoad = async ({ request, url }) => {
	const sessionData = await getSessionCached(request.headers);
	if (!sessionData?.user) return { sidebar: null };

	// /home/activity はページ側が365日分の activity を取得しているので、
	// ここでは重複取得せずレイアウト側でページデータ（$page.data.activity）を再利用する。
	const path = url.pathname.replace(/\/+$/, '');
	if (path === '/home/activity') return { sidebar: null };

	const sidebar = await getSidebarActivity(sessionData.user.id);
	return { sidebar };
};
