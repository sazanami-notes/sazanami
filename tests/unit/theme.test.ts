import { describe, it, expect } from 'vitest';
import { isDarkModeFor, resolveThemeName } from '$lib/utils/theme';

describe('theme utils', () => {
	it('system はOSの設定に従う', () => {
		expect(isDarkModeFor('system', true)).toBe(true);
		expect(isDarkModeFor('system', false)).toBe(false);
	});

	it('light / dark はOS設定より優先される', () => {
		expect(isDarkModeFor('light', true)).toBe(false);
		expect(isDarkModeFor('dark', false)).toBe(true);
	});

	it('組み込みテーマはそのまま使う', () => {
		expect(resolveThemeName(false, 'sazanami-days', 'sazanami-night')).toEqual({
			name: 'sazanami-days',
			customThemeId: null
		});
		expect(resolveThemeName(true, 'sazanami-days', 'sazanami-night')).toEqual({
			name: 'sazanami-night',
			customThemeId: null
		});
	});

	it('カスタムテーマは土台の組み込みテーマ名＋カスタムIDを返す', () => {
		expect(resolveThemeName(false, 'my-light', 'my-dark')).toEqual({
			name: 'sazanami-days',
			customThemeId: 'my-light'
		});
		expect(resolveThemeName(true, 'my-light', 'my-dark')).toEqual({
			name: 'sazanami-night',
			customThemeId: 'my-dark'
		});
	});
});
