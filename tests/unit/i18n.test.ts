import { describe, expect, it } from 'vitest';
import {
	LOCALES,
	allMessageKeys,
	rawMessage,
	translate,
	parseLocale,
	localeFromAcceptLanguage
} from '$lib/i18n';

describe('i18n core', () => {
	it('ja と en のキーが一致する（片方だけのキーを作らない）', () => {
		const jaKeys = allMessageKeys().sort();
		const missingEn = jaKeys.filter((k) => rawMessage('en', k) === undefined);
		const enKeys = jaKeys.filter((k) => rawMessage('en', k) !== undefined);
		expect({ missingEn, enCount: enKeys.length }).toEqual({
			missingEn: [],
			enCount: jaKeys.length
		});

		// en 側にしかないキー（ja に無いキー）も検出する
		const jaSet = new Set(jaKeys);
		const enSet = new Set(enKeys);
		expect([...enSet].filter((k) => !jaSet.has(k))).toEqual([]);
	});

	it('未定義キーは ja にフォールバックし、それも無ければキーを返す', () => {
		expect(translate('en', 'no.such.key')).toBe('no.such.key');
		expect(translate('en', 'core.locale.label')).toBe('Display language');
		expect(translate('ja', 'core.locale.label')).toBe('表示言語');
	});

	it('パラメータを展開する', () => {
		expect(translate('ja', 'core.locale.label', { unused: 'x' })).toBe('表示言語');
	});

	it('ロケールの解釈と Accept-Language の推定', () => {
		expect(parseLocale('en')).toBe('en');
		expect(parseLocale('ja-JP')).toBe('ja');
		expect(parseLocale('fr')).toBeNull();
		expect(localeFromAcceptLanguage('en-US,en;q=0.9,ja;q=0.8')).toBe('en');
		expect(localeFromAcceptLanguage('ja,en;q=0.8')).toBe('ja');
		expect(localeFromAcceptLanguage('fr-FR,fr;q=0.9')).toBeNull();
		expect(LOCALES).toEqual(['ja', 'en']);
	});
});
