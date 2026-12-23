// Sazanami の軽量 i18n コア。
// - 文言は `messages/<ns>.ts`（名前空間ごとのファイル）に `{ ja, en }` で持つ。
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

export type Locale = 'ja' | 'en';
export const LOCALES: Locale[] = ['ja', 'en'];
export const DEFAULT_LOCALE: Locale = 'ja';
/** 言語設定の Cookie 名（hooks / layout / API で共用）。 */
export const LOCALE_COOKIE = 'sznm_lang';

export type MessageDict = Record<string, string>;
export type MessageParams = Record<string, string | number>;

/** 名前空間ファイルを1つの辞書にまとめる。キーは名前空間内で一意にすること。 */
function mergeMessages(parts: MessageDict[]): MessageDict {
	const out: MessageDict = {};
	for (const part of parts) Object.assign(out, part);
	return out;
}

const messages: Record<Locale, MessageDict> = {
	ja: mergeMessages([
		core.ja,
		home.ja,
		editor.ja,
		note.ja,
		browse.ja,
		settings.ja,
		settingsTools.ja,
		auth.ja
	]),
	en: mergeMessages([
		core.en,
		home.en,
		editor.en,
		note.en,
		browse.en,
		settings.en,
		settingsTools.en,
		auth.en
	])
};

/** 文字列をロケールとして解釈する（不明なら null）。 */
export function parseLocale(value: unknown): Locale | null {
	if (typeof value !== 'string') return null;
	const v = value.trim().toLowerCase();
	if (v === 'ja' || v === 'ja-jp' || v === 'jp') return 'ja';
	if (v === 'en' || v === 'en-us' || v === 'en-gb') return 'en';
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

/** テスト用: 辞書の全キー（ja）を返す。 */
export function allMessageKeys(): string[] {
	return Object.keys(messages.ja);
}

/** テスト用: 指定ロケールの生の値を返す（キー欠落の検出に使う）。 */
export function rawMessage(locale: Locale, key: string): string | undefined {
	return messages[locale]?.[key];
}
