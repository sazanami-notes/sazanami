/**
 * ユーザーテーマのJSON形式（DaisyUIのテーマ変数名ベース）を扱う共通ロジック。
 *
 * - テーマエディタ（/themes/editor）がJSONを出力する
 * - 設定→外観の「テーマをJSONで追加」がJSONを取り込む
 * - ルートレイアウトが保存済みテーマを `--color-*` のCSS変数へ展開する
 *
 * 取り込みは「想定キーの色文字列」だけを受理する。CSSは一切実行しない。
 * 色の値は hex / rgb() / hsl() / oklch() 等の安全な形式に限定する。
 */

export const THEME_COLOR_KEYS = [
	'base100',
	'base200',
	'base300',
	'baseContent',
	'primary',
	'primaryContent',
	'secondary',
	'secondaryContent',
	'accent',
	'accentContent',
	'neutral',
	'neutralContent',
	'info',
	'infoContent',
	'success',
	'successContent',
	'warning',
	'warningContent',
	'error',
	'errorContent'
] as const;

export type ThemeColorKey = (typeof THEME_COLOR_KEYS)[number];

export type ThemeColors = Partial<Record<ThemeColorKey, string>>;

export interface ThemeJson {
	name: string;
	colors: ThemeColors;
}

/** DaisyUI 5 の CSS 変数（app.css の @plugin 'daisyui/theme' と同じ名前）。 */
export const THEME_COLOR_CSS_VARS: Record<ThemeColorKey, string> = {
	base100: '--color-base-100',
	base200: '--color-base-200',
	base300: '--color-base-300',
	baseContent: '--color-base-content',
	primary: '--color-primary',
	primaryContent: '--color-primary-content',
	secondary: '--color-secondary',
	secondaryContent: '--color-secondary-content',
	accent: '--color-accent',
	accentContent: '--color-accent-content',
	neutral: '--color-neutral',
	neutralContent: '--color-neutral-content',
	info: '--color-info',
	infoContent: '--color-info-content',
	success: '--color-success',
	successContent: '--color-success-content',
	warning: '--color-warning',
	warningContent: '--color-warning-content',
	error: '--color-error',
	errorContent: '--color-error-content'
};

export const MAX_THEME_JSON_LENGTH = 64 * 1024;
export const MAX_THEME_NAME_LENGTH = 100;

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const FUNCTION_COLOR_RE = /^(?:rgb|rgba|hsl|hsla|oklch|oklab|lab|lch)\(\s*[0-9a-zA-Z.%+\-/,\s]+\)$/;

/**
 * 色の値として受理できる文字列か。
 * `;` `{}` `url()` `var()` などを含むCSS断片は拒否する。
 */
export function isValidThemeColor(value: unknown): value is string {
	if (typeof value !== 'string') return false;
	const trimmed = value.trim();
	if (trimmed.length === 0 || trimmed.length > 64) return false;
	return HEX_COLOR_RE.test(trimmed) || FUNCTION_COLOR_RE.test(trimmed);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isThemeColorKey(key: string): key is ThemeColorKey {
	return (THEME_COLOR_KEYS as readonly string[]).includes(key);
}

/** 想定キーの色だけを、決まった順序で抜き出して返す（不正値は落とす）。 */
export function sanitizeThemeColors(input: unknown): ThemeColors {
	const colors: ThemeColors = {};
	if (!isPlainObject(input)) return colors;
	for (const key of THEME_COLOR_KEYS) {
		const value = input[key];
		if (isValidThemeColor(value)) {
			colors[key] = value.trim();
		}
	}
	return colors;
}

/** DBの `themes.colors_json`（色マップのJSON）を安全に読む。壊れていれば空。 */
export function parseThemeColorsJson(input: string | null | undefined): ThemeColors {
	if (!input || typeof input !== 'string') return {};
	try {
		return sanitizeThemeColors(JSON.parse(input));
	} catch {
		return {};
	}
}

export function buildThemeColorsJson(colors: ThemeColors): string | null {
	const sanitized = sanitizeThemeColors(colors);
	if (Object.keys(sanitized).length === 0) return null;
	return JSON.stringify(sanitized);
}

export function normalizeThemeName(name: unknown): string {
	if (typeof name !== 'string') return '';
	return name.trim();
}

/**
 * テーマJSONの文字列を検証してパースする。
 * トップレベルは `{ name, colors: { ... } }`。未知の色キーは保存対象にしない。
 */
export function parseThemeJson(
	input: string
):
	| { ok: true; theme: ThemeJson }
	| { ok: false; error: string; errorKey: string; params?: Record<string, string | number> } {
	if (typeof input !== 'string' || input.trim() === '') {
		return {
			ok: false,
			error: 'テーマJSONを入力してください。',
			errorKey: 'settingsTools.themeJson.required'
		};
	}
	if (input.length > MAX_THEME_JSON_LENGTH) {
		return {
			ok: false,
			error: 'テーマJSONが大きすぎます（64KB以内にしてください）。',
			errorKey: 'settingsTools.themeJson.tooLarge'
		};
	}

	let parsed: unknown;
	try {
		parsed = JSON.parse(input);
	} catch {
		return {
			ok: false,
			error: 'テーマJSONの形式が正しくありません（JSONとして読み込めません）。',
			errorKey: 'settingsTools.themeJson.invalidJson'
		};
	}

	if (!isPlainObject(parsed)) {
		return {
			ok: false,
			error: 'テーマJSONはオブジェクト形式で指定してください。',
			errorKey: 'settingsTools.themeJson.notObject'
		};
	}

	const name = normalizeThemeName(parsed.name);
	if (!name) {
		return {
			ok: false,
			error: 'テーマ名（name）を入力してください。',
			errorKey: 'settingsTools.themeJson.nameRequired'
		};
	}
	if (name.length > MAX_THEME_NAME_LENGTH) {
		return {
			ok: false,
			error: `テーマ名は${MAX_THEME_NAME_LENGTH}文字以内にしてください。`,
			errorKey: 'settingsTools.themeJson.nameTooLong',
			params: { max: MAX_THEME_NAME_LENGTH }
		};
	}

	if (!isPlainObject(parsed.colors)) {
		return {
			ok: false,
			error: 'colors オブジェクトを指定してください。',
			errorKey: 'settingsTools.themeJson.colorsRequired'
		};
	}

	const colors: ThemeColors = {};
	const colorsInput = parsed.colors;
	for (const key of Object.keys(colorsInput)) {
		// 想定外のキーは取り込まない（CSSとしても解釈しない）
		if (!isThemeColorKey(key)) continue;
		const value = colorsInput[key];
		if (!isValidThemeColor(value)) {
			return {
				ok: false,
				error: `colors.${key} は色の値（例: #336699）で指定してください。`,
				errorKey: 'settingsTools.themeJson.colorInvalid',
				params: { key }
			};
		}
		colors[key] = value.trim();
	}

	if (Object.keys(colors).length === 0) {
		return {
			ok: false,
			error: 'colors に色を1つ以上指定してください。',
			errorKey: 'settingsTools.themeJson.colorsEmpty'
		};
	}

	return { ok: true, theme: { name, colors } };
}

/** テーマJSONを安定したキー順の整形済み文字列にする。 */
export function stringifyThemeJson(theme: ThemeJson): string {
	const colors: ThemeColors = {};
	for (const key of THEME_COLOR_KEYS) {
		const value = theme.colors[key];
		if (isValidThemeColor(value)) {
			colors[key] = value.trim();
		}
	}
	return JSON.stringify({ name: theme.name.trim(), colors }, null, 2);
}

type LegacyThemeRecord = {
	colorsJson?: string | null;
	primaryColor?: string | null;
	secondaryColor?: string | null;
	accentColor?: string | null;
	backgroundColor?: string | null;
	textColor?: string | null;
};

/**
 * DBのテーマ行から色マップを得る。
 * 旧形式（5色カラムのみ）も読み、colors_json があればそちらを優先する。
 */
export function themeColorsFromRecord(record: LegacyThemeRecord): ThemeColors {
	const colors: ThemeColors = {};

	const legacy: Array<[ThemeColorKey, string | null | undefined]> = [
		['primary', record.primaryColor],
		['secondary', record.secondaryColor],
		['accent', record.accentColor],
		['base100', record.backgroundColor],
		['baseContent', record.textColor]
	];
	for (const [key, value] of legacy) {
		if (isValidThemeColor(value)) colors[key] = value.trim();
	}

	const fromJson = parseThemeColorsJson(record.colorsJson);
	Object.assign(colors, fromJson);
	return colors;
}

/** `--color-primary: #fff;` のようなCSS宣言列。`!important` はルート適用時のみ使う。 */
export function themeColorsToCssDeclarations(colors: ThemeColors, important = false): string {
	const lines: string[] = [];
	for (const key of THEME_COLOR_KEYS) {
		const value = colors[key];
		if (!isValidThemeColor(value)) continue;
		lines.push(`${THEME_COLOR_CSS_VARS[key]}: ${value.trim()}${important ? ' !important' : ''};`);
	}
	return lines.join('\n');
}

export function toLegacyThemeColumns(colors: ThemeColors): {
	primaryColor: string | null;
	secondaryColor: string | null;
	accentColor: string | null;
	backgroundColor: string | null;
	textColor: string | null;
} {
	const sanitized = sanitizeThemeColors(colors);
	return {
		primaryColor: sanitized.primary ?? null,
		secondaryColor: sanitized.secondary ?? null,
		accentColor: sanitized.accent ?? null,
		backgroundColor: sanitized.base100 ?? null,
		textColor: sanitized.baseContent ?? null
	};
}

/** ダウンロード時のファイル名（安全なASCIIのみ。空になったら既定名）。 */
export function themeJsonFileName(name: string): string {
	const base = name
		.trim()
		.replace(/[^a-zA-Z0-9_-]+/g, '-')
		.replace(/^-+|-+$/g, '');
	return `${base || 'sazanami-theme'}.json`;
}
