import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { db } from '$lib/server/db/connection';
import { userSettings, themes } from '$lib/server/db/schema';
import { getSessionCached } from '$lib/server/auth-session';
import { eq, and } from 'drizzle-orm';
import { translate } from '$lib/i18n';
import { localeFromRequest } from '$lib/server/locale';
import { DEFAULT_FONT, normalizeFontSetting } from '$lib/utils/font';
import {
	MAX_THEME_JSON_LENGTH,
	MAX_THEME_NAME_LENGTH,
	buildThemeColorsJson,
	isValidThemeColor,
	parseThemeJson,
	toLegacyThemeColumns,
	type ThemeColorKey,
	type ThemeColors
} from '$lib/utils/theme-json';

export const load: PageServerLoad = async ({ request }) => {
	const session = await getSessionCached(request.headers);

	if (!session) {
		throw redirect(302, '/login');
	}

	const settings = await db.query.userSettings.findFirst({
		where: eq(userSettings.userId, session.user.id)
	});

	const userThemes = await db.query.themes.findMany({
		where: eq(themes.userId, session.user.id)
	});

	return {
		settings: settings
			? { ...settings, font: normalizeFontSetting(settings.font) }
			: {
					themeMode: 'system',
					lightThemeId: 'sazanami-days',
					darkThemeId: 'sazanami-night',
					font: DEFAULT_FONT,
					blockHandleEnabled: true,
					broadcastMode: false
				},
		userThemes
	};
};

export const actions: Actions = {
	saveSettings: async ({ request, cookies }) => {
		const session = await getSessionCached(request.headers);
		const locale = localeFromRequest(cookies, request.headers.get('accept-language'));

		if (!session) {
			return fail(401, { message: translate(locale, 'settings.appearance.errUnauthorized') });
		}

		const formData = await request.formData();
		const themeMode = (formData.get('themeMode') as string) || 'system';
		const lightThemeId = (formData.get('lightThemeId') as string) || 'sazanami-days';
		const darkThemeId = (formData.get('darkThemeId') as string) || 'sazanami-night';
		const font = normalizeFontSetting(formData.get('font') as string | null);
		// ブロックハンドル設定（フォームに含まれるときだけ更新。hidden=false + checkbox=true の2値方式）
		const blockHandleValues = formData.getAll('blockHandleEnabled');
		const blockHandleEnabled =
			blockHandleValues.length === 0 ? undefined : blockHandleValues.includes('true');
		// 配信モード（同じく hidden=false + checkbox=true の2値方式）
		const broadcastModeValues = formData.getAll('broadcastMode');
		const broadcastMode =
			broadcastModeValues.length === 0 ? undefined : broadcastModeValues.includes('true');

		try {
			await db
				.insert(userSettings)
				.values({
					userId: session.user.id,
					themeMode,
					lightThemeId,
					darkThemeId,
					font,
					...(blockHandleEnabled !== undefined ? { blockHandleEnabled } : {}),
					...(broadcastMode !== undefined ? { broadcastMode } : {})
				})
				.onConflictDoUpdate({
					target: userSettings.userId,
					set: {
						themeMode,
						lightThemeId,
						darkThemeId,
						font,
						...(blockHandleEnabled !== undefined ? { blockHandleEnabled } : {}),
						...(broadcastMode !== undefined ? { broadcastMode } : {})
					}
				});

			return { success: true, message: translate(locale, 'settings.appearance.saved') };
		} catch (e) {
			console.error('Failed to update settings:', e);
			return fail(500, { message: translate(locale, 'settings.appearance.saveFailed') });
		}
	},

	createTheme: async ({ request, cookies }) => {
		const session = await getSessionCached(request.headers);
		const locale = localeFromRequest(cookies, request.headers.get('accept-language'));

		if (!session) {
			return fail(401, { message: translate(locale, 'settings.appearance.errUnauthorized') });
		}

		const formData = await request.formData();
		const name =
			typeof formData.get('name') === 'string' ? (formData.get('name') as string).trim() : '';
		if (!name) {
			return fail(400, { message: translate(locale, 'settings.appearance.errThemeNameRequired') });
		}
		if (name.length > MAX_THEME_NAME_LENGTH) {
			return fail(400, {
				message: translate(locale, 'settings.appearance.errThemeNameTooLong', {
					max: MAX_THEME_NAME_LENGTH
				})
			});
		}

		// 旧フォームの5色。空欄は許容し、値があるものだけ検証して保存する
		const legacyFields: Array<[ThemeColorKey, string]> = [
			['primary', 'primaryColor'],
			['secondary', 'secondaryColor'],
			['accent', 'accentColor'],
			['base100', 'backgroundColor'],
			['baseContent', 'textColor']
		];
		const colors: ThemeColors = {};
		for (const [key, field] of legacyFields) {
			const raw = formData.get(field);
			if (typeof raw !== 'string') continue;
			const value = raw.trim();
			if (!value) continue;
			if (!isValidThemeColor(value)) {
				return fail(400, { message: translate(locale, 'settings.appearance.errInvalidColor') });
			}
			colors[key] = value;
		}

		try {
			await db.insert(themes).values({
				userId: session.user.id,
				name,
				...toLegacyThemeColumns(colors),
				colorsJson: buildThemeColorsJson(colors)
			});

			return { success: true, message: translate(locale, 'settings.appearance.themeCreated') };
		} catch (e) {
			console.error('Failed to create theme:', e);
			return fail(500, { message: translate(locale, 'settings.appearance.themeCreateFailed') });
		}
	},

	importTheme: async ({ request, cookies }) => {
		const session = await getSessionCached(request.headers);
		const locale = localeFromRequest(cookies, request.headers.get('accept-language'));

		if (!session) {
			return fail(401, { message: translate(locale, 'settings.appearance.errUnauthorized') });
		}

		const formData = await request.formData();
		let rawJson = '';

		// ファイル選択があれば優先する（JSONファイルのみ。中身は文字列として検証する）
		const fileValue = formData.get('themeFile');
		if (fileValue && typeof fileValue !== 'string' && fileValue.size > 0) {
			if (fileValue.size > MAX_THEME_JSON_LENGTH * 2) {
				return fail(400, {
					message: translate(locale, 'settings.appearance.errThemeJsonTooLarge')
				});
			}
			rawJson = await fileValue.text();
		}

		if (!rawJson.trim()) {
			const textValue = formData.get('themeJson');
			if (typeof textValue === 'string') rawJson = textValue;
		}

		const parsed = parseThemeJson(rawJson);
		if (!parsed.ok) {
			return fail(400, { message: translate(locale, parsed.errorKey, parsed.params) });
		}

		const { theme } = parsed;
		try {
			await db.insert(themes).values({
				userId: session.user.id,
				name: theme.name,
				...toLegacyThemeColumns(theme.colors),
				colorsJson: buildThemeColorsJson(theme.colors)
			});

			return {
				success: true,
				message: translate(locale, 'settings.appearance.themeImported', { name: theme.name })
			};
		} catch (e) {
			console.error('Failed to import theme:', e);
			return fail(500, { message: translate(locale, 'settings.appearance.themeImportFailed') });
		}
	},

	deleteTheme: async ({ request, cookies }) => {
		const session = await getSessionCached(request.headers);
		const locale = localeFromRequest(cookies, request.headers.get('accept-language'));

		if (!session) {
			return fail(401, { message: translate(locale, 'settings.appearance.errUnauthorized') });
		}

		const formData = await request.formData();
		const themeId = formData.get('themeId') as string;

		if (!themeId) {
			return fail(400, { message: translate(locale, 'settings.appearance.errThemeIdRequired') });
		}

		try {
			await db
				.delete(themes)
				.where(and(eq(themes.id, themeId), eq(themes.userId, session.user.id)));

			// 削除したテーマが設定されていた場合のフォールバック
			const settings = await db.query.userSettings.findFirst({
				where: eq(userSettings.userId, session.user.id)
			});

			if (settings) {
				let updateNeeded = false;
				let newLightThemeId = settings.lightThemeId;
				let newDarkThemeId = settings.darkThemeId;

				if (settings.lightThemeId === themeId) {
					newLightThemeId = 'sazanami-days';
					updateNeeded = true;
				}
				if (settings.darkThemeId === themeId) {
					newDarkThemeId = 'sazanami-night';
					updateNeeded = true;
				}

				if (updateNeeded) {
					await db
						.update(userSettings)
						.set({ lightThemeId: newLightThemeId, darkThemeId: newDarkThemeId })
						.where(eq(userSettings.userId, session.user.id));
				}
			}

			return { success: true, message: translate(locale, 'settings.appearance.themeDeleted') };
		} catch (e) {
			console.error('Failed to delete theme:', e);
			return fail(500, { message: translate(locale, 'settings.appearance.themeDeleteFailed') });
		}
	}
};
