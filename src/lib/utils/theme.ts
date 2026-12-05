/**
 * テーマ解決の共通ロジック。
 *
 * - ルートレイアウト（アプリ共通）がサーバー設定から `data-theme` を決める
 * - アプリシェルのテーマモード切替が、保存を待たずに同じ結果を即時適用する
 *
 * 両方で同じ計算をするため、ここに集約する（ズレると「切り替えた瞬間だけ色が違う」になる）。
 */

export const BUILTIN_LIGHT_THEME = 'sazanami-days';
export const BUILTIN_DARK_THEME = 'sazanami-night';

/** `system` はOSの設定に従う。 */
export function isDarkModeFor(mode: string | null | undefined, prefersDark: boolean): boolean {
	if (mode === 'dark') return true;
	if (mode === 'light') return false;
	return prefersDark;
}

/**
 * 実際に `<html data-theme>` へ入れるテーマ名と、追加で適用するカスタムテーマIDを返す。
 * カスタムテーマは daisyUI の組み込みテーマ（light/dark）を土台に CSS 変数だけ差し替える。
 */
export function resolveThemeName(
	isDark: boolean,
	lightThemeId: string | null | undefined,
	darkThemeId: string | null | undefined
): { name: string; customThemeId: string | null } {
	const activeThemeId = (isDark ? darkThemeId : lightThemeId) || null;

	if (
		!activeThemeId ||
		activeThemeId === BUILTIN_LIGHT_THEME ||
		activeThemeId === BUILTIN_DARK_THEME
	) {
		return {
			name: isDark ? BUILTIN_DARK_THEME : BUILTIN_LIGHT_THEME,
			customThemeId: null
		};
	}

	return {
		name: isDark ? BUILTIN_DARK_THEME : BUILTIN_LIGHT_THEME,
		customThemeId: activeThemeId
	};
}
