// Sazanami の軽量 i18n コア。
// - 文言は `messages/<ns>.ts`（名前空間ごとのファイル）に `{ ja, en, ko, 'zh-TW', 'zh-CN', es }` で持つ。
// - コンポーネントからは `$lib/i18n/t.svelte` の `t()` を呼ぶ（現在ロケールは page.data.locale）。
// - サーバー（load / action など）からは `translate(locale, key, params)` を使う。
// - 未翻訳のキーは ja にフォールバックし、それも無ければキー文字列をそのまま返す。

import { core } from './messages/core';
import { home } from './messages/home';
import { editor } from './messages/editor';
import { browse } from './messages/browse';
import { settings } from './messages/settings';
import { settingsTools } from './messages/settingsTools';
import { note } from './messages/note';
import { auth } from './messages/auth';

export type Locale = 'ja' | 'en' | 'ko' | 'zh-TW' | 'zh-CN' | 'es';
export const LOCALES: Locale[] = ['ja', 'en', 'ko', 'zh-TW', 'zh-CN', 'es'];
export const DEFAULT_LOCALE: Locale = 'ja';
/** 言語設定の Cookie 名（hooks / layout / API で共用）。 */
export const LOCALE_COOKIE = 'sznm_lang';

/** 言語そのものの名称（翻訳しない自称）。言語切替ページの表示に使う。 */
export const LOCALE_NATIVE_NAMES: Record<Locale, string> = {
	ja: '日本語',
	en: 'English',
	ko: '한국어',
	'zh-TW': '繁體中文',
	'zh-CN': '简体中文',
	es: 'Español'
};

/** 各言語の英語名（言語切替ページで補助ラベルとして出す）。 */
export const LOCALE_ENGLISH_NAMES: Record<Locale, string> = {
	ja: 'Japanese',
	en: 'English',
	ko: 'Korean',
	'zh-TW': 'Traditional Chinese',
	'zh-CN': 'Simplified Chinese',
	es: 'Spanish'
};

export type MessageDict = Record<string, string>;
export type MessageParams = Record<string, string | number>;

/** 名前空間ファイルを1つの辞書にまとめる。キーは名前空間内で一意にすること。 */
function mergeMessages(parts: MessageDict[]): MessageDict {
	const out: MessageDict = {};
	for (const part of parts) Object.assign(out, part);
	return out;
}

const namespaces = [core, home, editor, note, browse, settings, settingsTools, auth];

const messages = Object.fromEntries(
	LOCALES.map((locale) => [locale, mergeMessages(namespaces.map((ns) => ns[locale]))])
) as Record<Locale, MessageDict>;

// ロケールの別名（小文字化して比較）。BCP47 の地域・文字表記付きタグもここで吸収する。
const LOCALE_ALIASES: Record<string, Locale> = {
	ja: 'ja',
	'ja-jp': 'ja',
	jp: 'ja',
	en: 'en',
	'en-us': 'en',
	'en-gb': 'en',
	ko: 'ko',
	'ko-kr': 'ko',
	kr: 'ko',
	'zh-tw': 'zh-TW',
	'zh-hant': 'zh-TW',
	'zh-hk': 'zh-TW',
	'zh-mo': 'zh-TW',
	'zh-cn': 'zh-CN',
	'zh-hans': 'zh-CN',
	'zh-sg': 'zh-CN',
	zh: 'zh-CN',
	es: 'es',
	'es-es': 'es',
	'es-mx': 'es',
	'es-419': 'es'
};

/** 文字列をロケールとして解釈する（不明なら null）。 */
export function parseLocale(value: unknown): Locale | null {
	if (typeof value !== 'string') return null;
	const v = value.trim().toLowerCase();
	const direct = LOCALE_ALIASES[v];
	if (direct) return direct;

	// `en-AU` / `es-AR` / `zh-Hant-TW` のような地域・文字指定付きのタグを言語と文字表記から推定する。
	const [base, ...subtags] = v.split('-');
	if (!base) return null;
	if (base === 'zh') {
		const traditional = subtags.some((tag) => ['hant', 'tw', 'hk', 'mo'].includes(tag));
		return traditional ? 'zh-TW' : 'zh-CN';
	}
	if (base === 'ja' || base === 'en' || base === 'ko' || base === 'es') return base;
	return null;
}

/** Accept-Language から最初に対応しているロケールを選ぶ（Cookie が無い時の推定用）。 */
export function localeFromAcceptLanguage(header: string | null | undefined): Locale | null {
	if (!header) return null;
	for (const part of header.split(',')) {
		const tag = part.split(';')[0]?.trim().toLowerCase() ?? '';
		const picked = parseLocale(tag);
		if (picked) return picked;
	}
	return null;
}

/**
 * 翻訳する。
 * params があるときは `{name}` 形式のプレースホルダを置換する。
 */
export function translate(locale: Locale, key: string, params?: MessageParams): string {
	const dict = messages[locale] ?? messages[DEFAULT_LOCALE];
	let value = dict[key];
	if (value === undefined) value = messages[DEFAULT_LOCALE][key];
	if (value === undefined) return key;
	if (params) {
		value = value.replace(/\{(\w+)\}/g, (whole, name: string) => {
			const v = params[name];
			return v === undefined ? whole : String(v);
		});
	}
	return value;
}

// Intl.DateTimeFormat / toLocaleDateString などに渡す BCP47 タグ。
const INTL_LOCALES: Record<Locale, string> = {
	ja: 'ja-JP',
	en: 'en-US',
	ko: 'ko-KR',
	'zh-TW': 'zh-TW',
	'zh-CN': 'zh-CN',
	es: 'es-ES'
};

/** 日付・数値の Intl 整形に使うロケールタグ。 */
export function intlLocale(locale: Locale): string {
	return INTL_LOCALES[locale] ?? INTL_LOCALES[DEFAULT_LOCALE];
}

// OGP の og:locale は「言語_地域」形式。
const OG_LOCALES: Record<Locale, string> = {
	ja: 'ja_JP',
	en: 'en_US',
	ko: 'ko_KR',
	'zh-TW': 'zh_TW',
	'zh-CN': 'zh_CN',
	es: 'es_ES'
};

/** OGP の og:locale 値。 */
export function ogLocale(locale: Locale): string {
	return OG_LOCALES[locale] ?? OG_LOCALES[DEFAULT_LOCALE];
}

/** テスト用: 辞書の全キー（ja）を返す。 */
export function allMessageKeys(): string[] {
	return Object.keys(messages.ja);
}

/** テスト用: 指定ロケールの生の値を返す（キー欠落の検出に使う）。 */
export function rawMessage(locale: Locale, key: string): string | undefined {
	return messages[locale]?.[key];
}
