import { describe, expect, it } from 'vitest';
import {
	DEFAULT_FONT,
	FONT_SETTINGS,
	LINESEED_GOOGLE_FONTS_URL,
	LINESEED_JP_FONT_WEIGHT_RANGE,
	NOTO_FONT_FAMILIES,
	NOTO_FONT_WEIGHT_RANGE,
	NOTO_GOOGLE_FONTS_URL,
	fontFamilies,
	fontStack,
	lineSeedFontFamilies,
	normalizeFontSetting,
	notoFontFamilies,
	notoFontStack
} from '$lib/utils/font';

describe('フォント設定の正規化', () => {
	it('選択肢は Noto Sans と LINE Seed の2つだけ', () => {
		expect(FONT_SETTINGS).toEqual(['Noto Sans', 'LINE Seed']);
		expect(DEFAULT_FONT).toBe('Noto Sans');
	});

	it('未設定は既定の Noto Sans になる', () => {
		expect(normalizeFontSetting(undefined)).toBe('Noto Sans');
		expect(normalizeFontSetting(null)).toBe('Noto Sans');
		expect(normalizeFontSetting('')).toBe('Noto Sans');
		expect(normalizeFontSetting('   ')).toBe('Noto Sans');
	});

	it('旧 Noto Sans JP は Noto Sans（全言語）へ統合する', () => {
		expect(normalizeFontSetting('Noto Sans JP')).toBe('Noto Sans');
		expect(normalizeFontSetting('noto')).toBe('Noto Sans');
		expect(normalizeFontSetting('Noto Sans')).toBe('Noto Sans');
	});

	it('廃止したシステムフォント・明朝・等幅は Noto Sans に寄せる', () => {
		expect(normalizeFontSetting('sans-serif')).toBe('Noto Sans');
		expect(normalizeFontSetting('serif')).toBe('Noto Sans');
		expect(normalizeFontSetting('monospace')).toBe('Noto Sans');
	});

	it('LINE Seed の表記ゆれを統合する', () => {
		for (const value of ['LINE Seed', 'line seed', 'LINE Seed JP', 'LINE Seed KR', 'lineseed']) {
			expect(normalizeFontSetting(value), value).toBe('LINE Seed');
		}
	});

	it('未知の値は既定にフォールバックする', () => {
		expect(normalizeFontSetting('Comic Sans MS')).toBe('Noto Sans');
	});
});

describe('Noto フォントスタック（スクリプト別フォールバック）', () => {
	it('既定（ja）は Latin → JP → SC → TC → KR → Arabic → sans-serif の順', () => {
		expect(notoFontFamilies('ja')).toEqual([
			'Noto Sans',
			'Noto Sans JP',
			'Noto Sans SC',
			'Noto Sans TC',
			'Noto Sans KR',
			'Noto Sans Arabic'
		]);
		expect(notoFontStack('ja')).toBe(
			"'Noto Sans', 'Noto Sans JP', 'Noto Sans SC', 'Noto Sans TC', 'Noto Sans KR', 'Noto Sans Arabic', sans-serif"
		);
	});

	it('ロケール未指定・英語・スペイン語は既定順', () => {
		for (const locale of [undefined, null, 'en', 'es']) {
			expect(notoFontStack(locale)).toBe(notoFontStack('ja'));
		}
	});

	it('UI 言語に合わせて CJK の優先順を並べ替える（Arabic は常に末尾）', () => {
		expect(notoFontFamilies('zh-CN')).toEqual([
			'Noto Sans',
			'Noto Sans SC',
			'Noto Sans TC',
			'Noto Sans JP',
			'Noto Sans KR',
			'Noto Sans Arabic'
		]);
		expect(notoFontFamilies('zh-TW')).toEqual([
			'Noto Sans',
			'Noto Sans TC',
			'Noto Sans SC',
			'Noto Sans JP',
			'Noto Sans KR',
			'Noto Sans Arabic'
		]);
		expect(notoFontFamilies('ko')).toEqual([
			'Noto Sans',
			'Noto Sans KR',
			'Noto Sans JP',
			'Noto Sans SC',
			'Noto Sans TC',
			'Noto Sans Arabic'
		]);
	});

	it('全ロケールで6ファミリ＋sans-serif を含み、重複が無い', () => {
		for (const locale of [undefined, 'ja', 'en', 'ko', 'zh-TW', 'zh-CN', 'es']) {
			const families = notoFontFamilies(locale);
			expect(new Set(families).size, String(locale)).toBe(6);
			expect(families).toContain('Noto Sans Arabic');
			expect(families.at(-1)).toBe('Noto Sans Arabic');
			expect(notoFontStack(locale).endsWith("'Noto Sans Arabic', sans-serif")).toBe(true);
		}
	});
});

describe('LINE Seed フォントスタック', () => {
	it('ja は LINE Seed JP が先頭、ko は LINE Seed KR が先頭', () => {
		expect(lineSeedFontFamilies('ja').slice(0, 3)).toEqual([
			'LINE Seed JP',
			'LINE Seed KR',
			'Noto Sans'
		]);
		expect(lineSeedFontFamilies('ko').slice(0, 3)).toEqual([
			'LINE Seed KR',
			'LINE Seed JP',
			'Noto Sans'
		]);
	});

	it('日本語・英語・スペイン語は JP 優先（Latin は LINE Seed JP に含まれる）', () => {
		for (const locale of ['ja', 'en', 'es']) {
			expect(fontFamilies('LINE Seed', locale)[0], String(locale)).toBe('LINE Seed JP');
		}
	});

	it('中国語は LINE Seed が無いので Noto（SC/TC）にフォールバックする', () => {
		expect(fontFamilies('LINE Seed', 'zh-CN')).toEqual(notoFontFamilies('zh-CN'));
		expect(fontFamilies('LINE Seed', 'zh-TW')).toEqual(notoFontFamilies('zh-TW'));
	});

	it('fontStack は Noto 設定なら従来どおりの並び', () => {
		expect(fontStack('Noto Sans', 'ja')).toBe(notoFontStack('ja'));
		expect(fontStack('LINE Seed', 'ja')).toContain("'LINE Seed JP', 'LINE Seed KR'");
	});
});

describe('Google Fonts の読み込み URL', () => {
	it('Noto は 6ファミリを同じウェイト範囲・1つの URL にまとめる', () => {
		expect(NOTO_FONT_FAMILIES).toEqual([
			'Noto Sans',
			'Noto Sans JP',
			'Noto Sans SC',
			'Noto Sans TC',
			'Noto Sans KR',
			'Noto Sans Arabic'
		]);
		expect(NOTO_FONT_WEIGHT_RANGE).toBe('400..800');

		const url = new URL(NOTO_GOOGLE_FONTS_URL);
		expect(url.origin + url.pathname).toBe('https://fonts.googleapis.com/css2');
		expect(url.searchParams.get('display')).toBe('swap');

		const families = url.searchParams.getAll('family');
		expect(families).toEqual([
			'Noto Sans:wght@400..800',
			'Noto Sans JP:wght@400..800',
			'Noto Sans SC:wght@400..800',
			'Noto Sans TC:wght@400..800',
			'Noto Sans KR:wght@400..800',
			'Noto Sans Arabic:wght@400..800'
		]);
	});

	it('LINE Seed JP は 400/700/800 の静的ウェイトで読み込む', () => {
		expect(LINESEED_JP_FONT_WEIGHT_RANGE).toBe('400;700;800');
		const url = new URL(LINESEED_GOOGLE_FONTS_URL);
		expect(url.origin + url.pathname).toBe('https://fonts.googleapis.com/css2');
		expect(url.searchParams.getAll('family')).toEqual(['LINE Seed JP:wght@400;700;800']);
		expect(url.searchParams.get('display')).toBe('swap');
	});
});
