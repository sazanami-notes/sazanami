// フォント設定の解決とフォントスタックの定義（サーバー・クライアント共用）。
//
// 保存値は次の2種:
// - 'Noto Sans' : Noto Sans (Latin) + JP/SC/TC/KR/Arabic を unicode-range で自動フォールバック（既定）
// - 'LINE Seed' : LINE Seed JP (Latin + 日本語) / LINE Seed KR (韓国語)。
//                 中国語など LINE Seed が無いスクリプトは Noto にフォールバックする
//
// 旧値 'Noto Sans JP' / 'noto' / 'sans-serif' / 'serif' / 'monospace' は 'Noto Sans' に統合する
// （システムフォント・明朝・等幅の選択肢は廃止）。

export const FONT_SETTINGS = ['Noto Sans', 'LINE Seed'] as const;
export type FontSetting = (typeof FONT_SETTINGS)[number];

export const DEFAULT_FONT: FontSetting = 'Noto Sans';

/**
 * 保存値・フォーム値を正規化する。
 * - 未設定（null/undefined/空）は既定の Noto Sans
 * - 旧 'Noto Sans JP' / 'noto' / 'sans-serif' / 'serif' / 'monospace' は 'Noto Sans' に統合
 * - LINE Seed の表記ゆれは 'LINE Seed' に統合
 * - 未知の値は既定にフォールバック
 */
export function normalizeFontSetting(value: string | null | undefined): FontSetting {
	if (typeof value !== 'string') return DEFAULT_FONT;
	const trimmed = value.trim();
	const lower = trimmed.toLowerCase();
	if (
		lower === 'line seed' ||
		lower === 'line seed jp' ||
		lower === 'line seed kr' ||
		lower === 'lineseed' ||
		lower === 'lineseedjp' ||
		lower === 'lineseedkr'
	) {
		return 'LINE Seed';
	}
	return DEFAULT_FONT;
}

/** Google Fonts から読み込む Noto ファミリ（Latin → 各スクリプト） */
export const NOTO_FONT_FAMILIES = [
	'Noto Sans',
	'Noto Sans JP',
	'Noto Sans SC',
	'Noto Sans TC',
	'Noto Sans KR',
	'Noto Sans Arabic'
] as const;

/** UI で使うウェイトは 400 / 700 / 800 の3段に揃える（フォント間で見え方を揃えるため） */
export const NOTO_FONT_WEIGHT_RANGE = '400..800';

/**
 * Google Fonts の CSS2 URL。1つの link に全ファミリをまとめる。
 * Google Fonts は unicode-range 付きの @font-face を返すので、
 * 画面に現れた文字のサブセットだけがダウンロードされる。
 */
export const NOTO_GOOGLE_FONTS_URL =
	'https://fonts.googleapis.com/css2?' +
	NOTO_FONT_FAMILIES.map(
		(family) =>
			`family=${encodeURIComponent(family).replace(/%20/g, '+')}:wght@${NOTO_FONT_WEIGHT_RANGE}`
	).join('&') +
	'&display=swap';

// LINE Seed JP は Google Fonts で配信（100/400/700/800 の静的ウェイト）。
// LINE Seed KR は Google Fonts に無いので static/fonts/line-seed-kr に自前ホストする。
export const LINESEED_JP_FONT_WEIGHT_RANGE = '400;700;800';
export const LINESEED_GOOGLE_FONTS_URL =
	'https://fonts.googleapis.com/css2?family=LINE+Seed+JP:wght@' +
	LINESEED_JP_FONT_WEIGHT_RANGE +
	'&display=swap';

// Noto の CJK 優先順位（UI 言語ごと）。共通の漢字を UI 言語の字形で見せる。
// 簡体専用字・繁体専用字は unicode-range で各スクリプトのフォントに当たる。
const CJK_ORDER_BY_LOCALE: Record<string, readonly string[]> = {
	ja: ['Noto Sans JP', 'Noto Sans SC', 'Noto Sans TC', 'Noto Sans KR'],
	'zh-CN': ['Noto Sans SC', 'Noto Sans TC', 'Noto Sans JP', 'Noto Sans KR'],
	'zh-TW': ['Noto Sans TC', 'Noto Sans SC', 'Noto Sans JP', 'Noto Sans KR'],
	ko: ['Noto Sans KR', 'Noto Sans JP', 'Noto Sans SC', 'Noto Sans TC']
};
const DEFAULT_CJK_ORDER = ['Noto Sans JP', 'Noto Sans SC', 'Noto Sans TC', 'Noto Sans KR'];

/** UI 言語に合わせた Noto ファミリの並び（Latin 先頭・Arabic 末尾） */
export function notoFontFamilies(locale?: string | null): readonly string[] {
	const cjk = (locale && CJK_ORDER_BY_LOCALE[locale]) || DEFAULT_CJK_ORDER;
	return ['Noto Sans', ...cjk, 'Noto Sans Arabic'];
}

/** LINE Seed のファミリの並び（UI 言語に合わせる。中国語は LINE Seed が無いので Noto） */
export function lineSeedFontFamilies(locale?: string | null): readonly string[] {
	const noto = notoFontFamilies(locale);
	if (locale === 'zh-CN' || locale === 'zh-TW') return noto;
	if (locale === 'ko') return ['LINE Seed KR', 'LINE Seed JP', ...noto];
	return ['LINE Seed JP', 'LINE Seed KR', ...noto];
}

/** フォント設定と UI 言語からフォントファミリの並びを返す */
export function fontFamilies(setting: FontSetting, locale?: string | null): readonly string[] {
	return setting === 'LINE Seed' ? lineSeedFontFamilies(locale) : notoFontFamilies(locale);
}

/** `:root { font-family: ... }` に渡す CSS フォントスタック */
export function fontStack(setting: FontSetting, locale?: string | null): string {
	return [...fontFamilies(setting, locale).map((family) => `'${family}'`), 'sans-serif'].join(', ');
}

/** Noto Sans 固定のフォントスタック（後方互換・テスト用） */
export function notoFontStack(locale?: string | null): string {
	return fontStack('Noto Sans', locale);
}
