import { describe, expect, it } from 'vitest';

import {
	buildOgImageElement,
	normalizeOgImageText,
	OGP_ICON_PATH,
	OGP_IMAGE_AUTHOR_MAX,
	OGP_IMAGE_DESCRIPTION_MAX,
	OGP_IMAGE_TITLE_MAX
} from '../../../../src/lib/utils/og-image-layout';
import { buildDynamicOgImageUrl } from '../../../../src/lib/utils/ogp';

describe('og-image-layout: テキスト正規化', () => {
	it('改行と連続空白を1行に潰す', () => {
		expect(normalizeOgImageText('  行1\n\n行2\t行3  ', 100)).toBe('行1 行2 行3');
	});

	it('長すぎるテキストは … 付きで maxLength に丸める（コードポイント単位）', () => {
		const text = normalizeOgImageText('あ'.repeat(100), 10);
		expect(Array.from(text)).toHaveLength(10);
		expect(text.endsWith('…')).toBe(true);
	});

	it('空・null は空文字', () => {
		expect(normalizeOgImageText(null, 10)).toBe('');
		expect(normalizeOgImageText('   ', 10)).toBe('');
		expect(normalizeOgImageText(undefined, 10)).toBe('');
	});
});

describe('og-image-layout: 要素ツリー', () => {
	it('タイトル・説明・著者・サイト名が入る', () => {
		const el = buildOgImageElement({
			title: 'テストタイトル',
			description: '説明文です',
			author: 'kaede_vtuber'
		});
		const json = JSON.stringify(el);
		expect(json).toContain('テストタイトル');
		expect(json).toContain('説明文です');
		expect(json).toContain('@kaede_vtuber');
		expect(json).toContain('Sazanami');
	});

	it('タイトルが空なら「無題のノート」、長すぎるタイトルは丸める', () => {
		const empty = buildOgImageElement({ title: '  ' });
		expect(JSON.stringify(empty)).toContain('無題のノート');

		const long = buildOgImageElement({ title: 'あ'.repeat(200) });
		const json = JSON.stringify(long);
		expect(json).toContain('…');
		// 200字の連続ではないこと（丸められている）
		expect(json).not.toContain('あ'.repeat(200));
	});

	it('説明・著者が無ければその行は出さない', () => {
		const el = buildOgImageElement({ title: 'タイトルだけ' });
		const json = JSON.stringify(el);
		expect(json).not.toContain('undefined');
	});

	it('iconSrc を渡すとメインアイコンの img 要素をサイト名の横に出す', () => {
		const json = JSON.stringify(
			buildOgImageElement({ title: 'タイトル' }, 'data:image/png;base64,AAA')
		);
		expect(json).toContain('"type":"img"');
		expect(json).toContain('"src":"data:image/png;base64,AAA"');
		// メインアイコンのパスは static 直下の公式アイコンを指す
		expect(OGP_ICON_PATH).toBe('/sazanami-icon-H185-dark-512x512.png');
	});

	it('iconSrc が無ければ img 要素を出さない', () => {
		const json = JSON.stringify(buildOgImageElement({ title: 'タイトル' }));
		expect(json).not.toContain('"type":"img"');
	});

	it('定数が想定範囲内', () => {
		expect(OGP_IMAGE_TITLE_MAX).toBeGreaterThanOrEqual(40);
		expect(OGP_IMAGE_TITLE_MAX).toBeLessThanOrEqual(80);
		expect(OGP_IMAGE_DESCRIPTION_MAX).toBeGreaterThanOrEqual(60);
		expect(OGP_IMAGE_AUTHOR_MAX).toBeGreaterThanOrEqual(20);
	});
});

describe('ogp: 動的OGP画像URL', () => {
	it('updatedAt のクエリ付きURLを作る', () => {
		expect(
			buildDynamicOgImageUrl('https://sazanami.example', 'abc123', new Date(1700000000000))
		).toBe('https://sazanami.example/p/abc123.png?v=1700000000000');
		expect(buildDynamicOgImageUrl('https://sazanami.example/', 'abc123', 1700000000000)).toBe(
			'https://sazanami.example/p/abc123.png?v=1700000000000'
		);
		expect(buildDynamicOgImageUrl('https://sazanami.example', 'abc123', null)).toBe(
			'https://sazanami.example/p/abc123.png'
		);
	});
});
