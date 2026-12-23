import { describe, it, expect } from 'vitest';
import {
	buildThemeColorsJson,
	isValidThemeColor,
	parseThemeColorsJson,
	parseThemeJson,
	sanitizeThemeColors,
	stringifyThemeJson,
	themeColorsFromRecord,
	themeColorsToCssDeclarations,
	themeJsonFileName,
	toLegacyThemeColumns,
	type ThemeColors
} from '$lib/utils/theme-json';

describe('isValidThemeColor', () => {
	it('hex と安全な関数色を受理する', () => {
		for (const value of [
			'#fff',
			'#ffff',
			'#81d5ce',
			'#81d5ceff',
			'#81D5CE',
			'rgb(255, 0, 0)',
			'rgba(0, 0, 0, 0.5)',
			'hsl(200 50% 50%)',
			'oklch(60% 0.2 250)',
			'oklch(60% 0.2 250 / 50%)'
		]) {
			expect(isValidThemeColor(value), value).toBe(true);
		}
	});

	it('CSS断片・インジェクション・空文字・非文字列を拒否する', () => {
		for (const value of [
			'',
			'   ',
			'red',
			'#ggg',
			'#fff; } body { background: red }',
			'#fff;color:red',
			'url(https://evil.example/x.png)',
			'var(--evil)',
			'rgb(0,0,0);}',
			'rgb(0,0,0) }',
			'expression(alert(1))',
			'#fff\n}',
			null,
			123,
			['#fff'],
			{ value: '#fff' }
		]) {
			expect(isValidThemeColor(value), String(value)).toBe(false);
		}
	});
});

describe('parseThemeJson', () => {
	it('name と想定キーの色を読み取る', () => {
		const result = parseThemeJson(
			JSON.stringify({
				name: '  マイテーマ  ',
				colors: {
					primary: ' #81d5ce ',
					base100: '#ffffff',
					baseContent: '#2e2e2e',
					neutral: 'oklch(60% 0.2 250)'
				}
			})
		);
		expect(result).toEqual({
			ok: true,
			theme: {
				name: 'マイテーマ',
				colors: {
					primary: '#81d5ce',
					base100: '#ffffff',
					baseContent: '#2e2e2e',
					neutral: 'oklch(60% 0.2 250)'
				}
			}
		});
	});

	it('想定外の色キーは保存対象にしない（値も解釈しない）', () => {
		const result = parseThemeJson(
			JSON.stringify({
				name: 'X',
				colors: {
					primary: '#ff0000',
					evil: 'url(https://evil.example/x.png)',
					'--color-x': 'red; } body { background: red }'
				}
			})
		);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.theme.colors).toEqual({ primary: '#ff0000' });
	});

	it('不正なJSON・欠落・不正な色はエラーを返す', () => {
		const cases: Array<[string, string]> = [
			['', '入力'],
			['{not json', 'JSON'],
			['[]', 'オブジェクト'],
			[JSON.stringify({ colors: { primary: '#fff' } }), 'テーマ名'],
			[JSON.stringify({ name: 'X' }), 'colors'],
			[JSON.stringify({ name: 'X', colors: [] }), 'colors'],
			[JSON.stringify({ name: 'X', colors: { primary: 'red' } }), 'primary'],
			[JSON.stringify({ name: 'X', colors: { primary: '#fff; } body { color: red' } }), 'primary'],
			[JSON.stringify({ name: 'X', colors: { primary: 123 } }), 'primary'],
			[JSON.stringify({ name: 'X', colors: { evil: '#fff' } }), '1つ以上']
		];
		for (const [input, expected] of cases) {
			const result = parseThemeJson(input);
			expect(result.ok, input).toBe(false);
			if (result.ok) continue;
			expect(result.error).toContain(expected);
		}
	});
});

describe('stringifyThemeJson', () => {
	it('パース可能な整形JSONを返し、往復できる', () => {
		const json = stringifyThemeJson({
			name: '  My Theme ',
			colors: { base100: '#fff', primary: '#81d5ce', bogus: '#000' } as unknown as ThemeColors
		});
		const parsed = JSON.parse(json) as { name: string; colors: Record<string, string> };
		expect(parsed).toEqual({
			name: 'My Theme',
			colors: { base100: '#fff', primary: '#81d5ce' }
		});
		const roundtrip = parseThemeJson(json);
		expect(roundtrip.ok).toBe(true);
		if (roundtrip.ok) {
			expect(roundtrip.theme).toEqual({
				name: 'My Theme',
				colors: { base100: '#fff', primary: '#81d5ce' }
			});
		}
	});
});

describe('保存済みテーマの読み出し', () => {
	it('旧5色カラムだけのテーマも読める', () => {
		const colors = themeColorsFromRecord({
			primaryColor: '#111111',
			secondaryColor: '#222222',
			accentColor: '#333333',
			backgroundColor: '#ffffff',
			textColor: '#000000'
		});
		expect(colors).toEqual({
			primary: '#111111',
			secondary: '#222222',
			accent: '#333333',
			base100: '#ffffff',
			baseContent: '#000000'
		});
	});

	it('colors_json を優先し、不正値は無視する', () => {
		const colors = themeColorsFromRecord({
			primaryColor: '#111111',
			backgroundColor: '#ffffff',
			colorsJson: JSON.stringify({
				primary: '#81d5ce',
				base200: '#f5f4f1',
				base300: 'red; }'
			})
		});
		expect(colors).toEqual({
			primary: '#81d5ce',
			base100: '#ffffff',
			base200: '#f5f4f1'
		});
	});

	it('壊れた colors_json は無視して旧カラムにフォールバックする', () => {
		expect(themeColorsFromRecord({ primaryColor: '#111111', colorsJson: '{broken' })).toEqual({
			primary: '#111111'
		});
		expect(parseThemeColorsJson('{"primary":"#fff"}')).toEqual({ primary: '#fff' });
		expect(parseThemeColorsJson('null')).toEqual({});
	});

	it('保存用ヘルパーは検証済みの値だけを返す', () => {
		expect(
			sanitizeThemeColors({
				primary: '#111111',
				base100: '#ffffff',
				baseContent: '#000000',
				evil: 'x'
			})
		).toEqual({ primary: '#111111', base100: '#ffffff', baseContent: '#000000' });
		expect(buildThemeColorsJson({ primary: '#111111', evil: 'x' } as unknown as ThemeColors)).toBe(
			JSON.stringify({ primary: '#111111' })
		);
		expect(buildThemeColorsJson({})).toBeNull();
		expect(
			toLegacyThemeColumns({ primary: '#111111', base100: '#ffffff', baseContent: '#000000' })
		).toEqual({
			primaryColor: '#111111',
			secondaryColor: null,
			accentColor: null,
			backgroundColor: '#ffffff',
			textColor: '#000000'
		});
	});
});

describe('CSS変数への展開', () => {
	it('想定キーだけをDaisyUI変数へ展開する', () => {
		const css = themeColorsToCssDeclarations({
			primary: '#81d5ce',
			base100: '#ffffff',
			baseContent: '#2e2e2e',
			evil: 'red'
		} as unknown as ThemeColors);
		expect(css).toContain('--color-base-100: #ffffff;');
		expect(css).toContain('--color-base-content: #2e2e2e;');
		expect(css).toContain('--color-primary: #81d5ce;');
		expect(css).not.toContain('evil');
		expect(css).not.toContain('important');

		const important = themeColorsToCssDeclarations({ primary: '#81d5ce' }, true);
		expect(important).toBe('--color-primary: #81d5ce !important;');
	});

	it('不正な値はCSSに出さない', () => {
		const css = themeColorsToCssDeclarations({
			primary: '#fff; } body { background: red }',
			base100: '#ffffff'
		} as unknown as ThemeColors);
		expect(css).toBe('--color-base-100: #ffffff;');
	});
});

describe('themeJsonFileName', () => {
	it('安全なファイル名にする', () => {
		expect(themeJsonFileName('My Ocean Theme!')).toBe('My-Ocean-Theme.json');
		expect(themeJsonFileName('マイテーマ')).toBe('sazanami-theme.json');
		expect(themeJsonFileName('  ')).toBe('sazanami-theme.json');
	});
});
