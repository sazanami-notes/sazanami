import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { db } from '$lib/server/db/connection';
import { userSettings, themes } from '$lib/server/db/schema';
import { getSessionCached } from '$lib/server/auth-session';
import { eq, and } from 'drizzle-orm';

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
		settings: settings || {
			themeMode: 'system',
			lightThemeId: 'sazanami-days',
			darkThemeId: 'sazanami-night',
			font: 'sans-serif',
			blockHandleEnabled: true,
			broadcastMode: false
		},
		userThemes
	};
};

export const actions: Actions = {
	saveSettings: async ({ request }) => {
		const session = await getSessionCached(request.headers);

		if (!session) {
			return fail(401, { message: 'Unauthorized' });
		}

		const formData = await request.formData();
		const themeMode = (formData.get('themeMode') as string) || 'system';
		const lightThemeId = (formData.get('lightThemeId') as string) || 'sazanami-days';
		const darkThemeId = (formData.get('darkThemeId') as string) || 'sazanami-night';
		const font = (formData.get('font') as string) || 'sans-serif';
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

			return { success: true, message: '設定を保存しました。' };
		} catch (e) {
			console.error('Failed to update settings:', e);
			return fail(500, { message: '設定の保存に失敗しました。' });
		}
	},

	createTheme: async ({ request }) => {
		const session = await getSessionCached(request.headers);

		if (!session) {
			return fail(401, { message: 'Unauthorized' });
		}

		const formData = await request.formData();
		const name = formData.get('name') as string;
		if (!name || name.trim() === '') {
			return fail(400, { message: 'テーマ名を入力してください。' });
		}

		const primaryColor = formData.get('primaryColor') as string | null;
		const secondaryColor = formData.get('secondaryColor') as string | null;
		const accentColor = formData.get('accentColor') as string | null;
		const backgroundColor = formData.get('backgroundColor') as string | null;
		const textColor = formData.get('textColor') as string | null;

		try {
			await db.insert(themes).values({
				userId: session.user.id,
				name,
				primaryColor: primaryColor || null,
				secondaryColor: secondaryColor || null,
				accentColor: accentColor || null,
				backgroundColor: backgroundColor || null,
				textColor: textColor || null
			});

			return { success: true, message: '新しいテーマを作成しました。' };
		} catch (e) {
			console.error('Failed to create theme:', e);
			return fail(500, { message: 'テーマの作成に失敗しました。' });
		}
	},

	deleteTheme: async ({ request }) => {
		const session = await getSessionCached(request.headers);

		if (!session) {
			return fail(401, { message: 'Unauthorized' });
		}

		const formData = await request.formData();
		const themeId = formData.get('themeId') as string;

		if (!themeId) {
			return fail(400, { message: 'テーマIDが指定されていません。' });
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

			return { success: true, message: 'テーマを削除しました。' };
		} catch (e) {
			console.error('Failed to delete theme:', e);
			return fail(500, { message: 'テーマの削除に失敗しました。' });
		}
	}
};
