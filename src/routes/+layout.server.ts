import { getSessionCached } from '$lib/server/auth-session';
import { localeFromRequest } from '$lib/server/locale';
import type { LayoutServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { db } from '$lib/server/db/connection';
import { userSettings, themes } from '$lib/server/db/schema';
import { DEFAULT_FONT, normalizeFontSetting } from '$lib/utils/font';
import { buildCanonicalUrl } from '$lib/utils/structured-data';
import { eq } from 'drizzle-orm';

export const load: LayoutServerLoad = async ({ request, url, cookies }) => {
	const queryParams = url.searchParams.toString();
	const locale = localeFromRequest(cookies, request.headers.get('accept-language'));
	const sessionData = await getSessionCached(request.headers);

	const allowedPaths = ['/login', '/login/two-factor', '/'];
	// セグメントとしての `edit` だけを守る（`/editor` のようなユーザー名を巻き込まない）。
	const isEditPath = /(^|\/)edit(\/|$)/.test(url.pathname);
	const isAllowedPath =
		allowedPaths.includes(url.pathname) ||
		(url.pathname !== '/' && // `/` は上で処理済み
			!url.pathname.startsWith('/home') &&
			!url.pathname.startsWith('/settings') &&
			!isEditPath); // /[username]/edit 等は除外

	if (!sessionData?.session && !isAllowedPath) {
		let redirectUrl = '/login';
		if (queryParams) redirectUrl += `?${queryParams}`;
		throw redirect(302, redirectUrl);
	}

	let settings = null;
	let userThemes: (typeof themes.$inferSelect)[] = [];

	if (sessionData?.user) {
		// 設定とテーマは互いに独立。直列に待つと全ページで1往復分（数十ms）損をする
		const [settingsResult, themesResult] = await Promise.all([
			db.query.userSettings.findFirst({
				where: eq(userSettings.userId, sessionData.user.id)
			}),
			db.query.themes.findMany({
				where: eq(themes.userId, sessionData.user.id)
			})
		]);
		settings = settingsResult ?? null;
		userThemes = themesResult;
	}

	return {
		locale,
		// 公開ページだけ canonical URL を出す（認証ページは null）。
		// クエリは含めず pathname のみ（末尾スラッシュなし）。
		canonicalUrl: buildCanonicalUrl(url.origin, url.pathname),
		session: sessionData?.session || null,
		user: sessionData?.user || null,
		userThemes,
		settings: settings
			? { ...settings, font: normalizeFontSetting(settings.font) }
			: {
					themeMode: 'system',
					lightThemeId: 'sazanami-days',
					darkThemeId: 'sazanami-night',
					font: DEFAULT_FONT,
					blockHandleEnabled: true,
					broadcastMode: false
				}
	};
};
