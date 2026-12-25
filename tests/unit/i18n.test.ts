import { describe, expect, it } from 'vitest';
import {
	LOCALES,
	DEFAULT_LOCALE,
	allMessageKeys,
	rawMessage,
	translate,
	parseLocale,
	localeFromAcceptLanguage,
	intlLocale,
	ogLocale,
	LOCALE_NATIVE_NAMES,
	type Locale
} from '$lib/i18n';

const NEW_LOCALES: Locale[] = ['ko', 'zh-TW', 'zh-CN', 'es'];

/** `{name}` 形式のプレースホルダを抽出する（出現順）。 */
function placeholders(text: string): string[] {
	return (text.match(/\{\w+\}/g) ?? []).sort();
}

describe('i18n core', () => {
	it('全ロケールに同じキーが揃っている（キーの欠落・余分なキーを作らない）', () => {
		const jaKeys = allMessageKeys().sort();
		for (const locale of LOCALES) {
			const missing = jaKeys.filter((k) => rawMessage(locale, k) === undefined);
			expect({ locale, missing }).toEqual({ locale, missing: [] });

			const localeKeys = jaKeys.filter((k) => rawMessage(locale, k) !== undefined);
			expect({ locale, count: localeKeys.length, expected: jaKeys.length }).toEqual({
				locale,
				count: jaKeys.length,
				expected: jaKeys.length
			});

			// ja に無いキーが混ざっていないことも検出する
			const jaSet = new Set(jaKeys);
			expect([...localeKeys].filter((k) => !jaSet.has(k))).toEqual([]);
		}
	});

	it('全ロケール・全キーが空でない翻訳を持つ', () => {
		const empty: { locale: Locale; key: string }[] = [];
		for (const locale of LOCALES) {
			for (const key of allMessageKeys()) {
				const value = rawMessage(locale, key);
				if (value === undefined || value.trim() === '') empty.push({ locale, key });
			}
		}
		expect(empty).toEqual([]);
	});

	it('プレースホルダと改行の数が ja と一致する（翻訳で埋め込みを壊さない）', () => {
		const mismatches: { locale: Locale; key: string; ja: string[]; value: string[] }[] = [];
		for (const key of allMessageKeys()) {
			const ja = rawMessage('ja', key) ?? '';
			for (const locale of LOCALES) {
				const value = rawMessage(locale, key) ?? '';
				if (
					placeholders(ja).join(',') !== placeholders(value).join(',') ||
					(ja.match(/\n/g) ?? []).length !== (value.match(/\n/g) ?? []).length
				) {
					mismatches.push({
						locale,
						key,
						ja: placeholders(ja),
						value: placeholders(value)
					});
				}
			}
		}
		expect(mismatches).toEqual([]);
	});

	it('新4言語（ko / zh-TW / zh-CN / es）は ja / en の引き写しではない', () => {
		// 固有名詞・記号だけの語など、同じ文字列で自然なものだけを許可する。
		// （zh-TW / zh-CN は漢字を共有するので ja と同じ文字列になるのは自然）
		const identicalToEn = new Set([
			'core.locale.japaneseShort',
			'core.docs.loadErrorSuffix',
			'core.docs.noscriptSuffix',
			'settingsTools.import.intoBoxSuffix',
			'settingsTools.import.resultBoxSuffix'
		]);
		const identicalToJa = new Set([
			'core.locale.japanese',
			'core.locale.english',
			'core.nav.box',
			'core.sidebar.waveSound'
		]);
		const leaked: string[] = [];
		for (const key of allMessageKeys()) {
			const ja = rawMessage('ja', key);
			const en = rawMessage('en', key);
			if (ja === en) continue;
			for (const locale of NEW_LOCALES) {
				const value = rawMessage(locale, key);
				if (value === en && !identicalToEn.has(key)) leaked.push(`${locale}:${key}`);
				if (value === ja && !identicalToJa.has(key) && (locale === 'ko' || locale === 'es')) {
					leaked.push(`${locale}:${key}`);
				}
			}
		}
		expect(leaked.slice(0, 30)).toEqual([]);
	});

	it('未定義キーは ja にフォールバックし、それも無ければキーを返す', () => {
		expect(translate('en', 'no.such.key')).toBe('no.such.key');
		expect(translate('ko', 'no.such.key')).toBe('no.such.key');
		expect(translate('en', 'core.locale.label')).toBe('Display language');
		expect(translate('ja', 'core.locale.label')).toBe('表示言語');
		expect(translate('ko', 'core.locale.label')).toBe('표시 언어');
		expect(translate('zh-TW', 'core.locale.label')).toBe('顯示語言');
		expect(translate('zh-CN', 'core.locale.label')).toBe('显示语言');
		expect(translate('es', 'core.locale.label')).toBe('Idioma de la interfaz');
	});

	it('パラメータを展開する', () => {
		expect(translate('ja', 'core.locale.label', { unused: 'x' })).toBe('表示言語');
		expect(translate('es', 'core.layout.syncSuccess', { count: 3 })).toContain('3');
		expect(translate('ko', 'browse.tags.count', { count: 5 })).toContain('5');
		expect(translate('zh-TW', 'browse.tags.count', { count: 5 })).toContain('5');
	});

	it('ロケールの解釈と Accept-Language の推定', () => {
		expect(parseLocale('en')).toBe('en');
		expect(parseLocale('ja-JP')).toBe('ja');
		expect(parseLocale('fr')).toBeNull();

		// 新4言語とその地域・文字表記付きタグ
		expect(parseLocale('ko')).toBe('ko');
		expect(parseLocale('ko-KR')).toBe('ko');
		expect(parseLocale('KR')).toBe('ko');
		expect(parseLocale('zh-TW')).toBe('zh-TW');
		expect(parseLocale('zh-Hant')).toBe('zh-TW');
		expect(parseLocale('zh-HK')).toBe('zh-TW');
		expect(parseLocale('zh-Hant-TW')).toBe('zh-TW');
		expect(parseLocale('zh-CN')).toBe('zh-CN');
		expect(parseLocale('zh-Hans')).toBe('zh-CN');
		expect(parseLocale('zh-SG')).toBe('zh-CN');
		expect(parseLocale('zh')).toBe('zh-CN');
		expect(parseLocale('es')).toBe('es');
		expect(parseLocale('es-MX')).toBe('es');
		expect(parseLocale('es-419')).toBe('es');
		expect(parseLocale('es-AR')).toBe('es');

		// 未知の値・非文字列は null
		expect(parseLocale('de-DE')).toBeNull();
		expect(parseLocale('')).toBeNull();
		expect(parseLocale(null)).toBeNull();
		expect(parseLocale(123)).toBeNull();

		expect(localeFromAcceptLanguage('en-US,en;q=0.9,ja;q=0.8')).toBe('en');
		expect(localeFromAcceptLanguage('ja,en;q=0.8')).toBe('ja');
		expect(localeFromAcceptLanguage('fr-FR,fr;q=0.9')).toBeNull();
		expect(localeFromAcceptLanguage('ko-KR,ko;q=0.9,en;q=0.8')).toBe('ko');
		expect(localeFromAcceptLanguage('zh-TW,zh;q=0.9')).toBe('zh-TW');
		expect(localeFromAcceptLanguage('zh-CN,zh;q=0.9,en;q=0.8')).toBe('zh-CN');
		expect(localeFromAcceptLanguage('es-ES,es;q=0.9,en;q=0.8')).toBe('es');
		expect(localeFromAcceptLanguage(null)).toBeNull();
	});

	it('ロケール一覧は6言語で、既定は ja', () => {
		expect(LOCALES).toEqual(['ja', 'en', 'ko', 'zh-TW', 'zh-CN', 'es']);
		expect(DEFAULT_LOCALE).toBe('ja');
		expect(Object.keys(LOCALE_NATIVE_NAMES).sort()).toEqual([...LOCALES].sort());
	});

	it('Intl 用ロケールタグと og:locale をロケールごとに返す', () => {
		expect(LOCALES.map((l) => intlLocale(l))).toEqual([
			'ja-JP',
			'en-US',
			'ko-KR',
			'zh-TW',
			'zh-CN',
			'es-ES'
		]);
		expect(LOCALES.map((l) => ogLocale(l))).toEqual([
			'ja_JP',
			'en_US',
			'ko_KR',
			'zh_TW',
			'zh_CN',
			'es_ES'
		]);
	});
});
