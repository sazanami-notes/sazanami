import { describe, expect, it } from 'vitest';

import {
	buildNoteOgTitle,
	buildOgDescription,
	buildOgImageUrl,
	extractFirstImage,
	firstLineTitle,
	isUsableOgImage,
	markdownToPlainText,
	OGP_DESCRIPTION_MAX,
	OGP_DEFAULT_IMAGE,
	twitterCardFor
} from '../../../../src/lib/utils/ogp';

describe('ogp: 説明文の整形', () => {
	it('Markdown記号を落としてプレーンテキストにする', () => {
		const md = '# 見出し\n\nこれは**強調**と`コード`を含む本文です。';
		expect(markdownToPlainText(md)).toBe('見出し これは強調とコードを含む本文です。');
	});

	it('画像とリンクを除去する（リンクはテキストだけ残す）', () => {
		const md =
			'前置き ![スクリーンショット](/uploads/a.png) [Sazanami](https://example.com) の話。';
		const text = buildOgDescription(md);
		expect(text).not.toContain('スクリーンショット');
		expect(text).not.toContain('/uploads/a.png');
		expect(text).not.toContain('https://example.com');
		expect(text).toBe('前置き Sazanami の話。');
	});

	it('コードブロックは説明文に含めない', () => {
		const md = '使い方\n\n```ts\nconst hidden = 1;\n```\n\n以上です。';
		expect(buildOgDescription(md)).toBe('使い方 以上です。');
	});

	it('長い本文は160文字以内に「…」付きで丸める', () => {
		const text = buildOgDescription('あ'.repeat(400));
		expect(text).toHaveLength(OGP_DESCRIPTION_MAX);
		expect(text.endsWith('…')).toBe(true);
		expect(OGP_DESCRIPTION_MAX).toBeGreaterThanOrEqual(120);
		expect(OGP_DESCRIPTION_MAX).toBeLessThanOrEqual(160);
	});

	it('GFMテーブルは記号を落としてセルの文字だけ残す', () => {
		const md = '| 名前 | 説明 |\n| --- | --- |\n| あれ | これ |';
		expect(markdownToPlainText(md)).toBe('名前 説明 あれ これ');
	});

	it('空・null は空文字になる', () => {
		expect(buildOgDescription(null)).toBe('');
		expect(buildOgDescription('   \n\n ')).toBe('');
	});
});

describe('ogp: 画像抽出', () => {
	it('最初の /uploads/ 画像を返す', () => {
		const md = '![1枚目](/uploads/first.png)\n\n![2枚目](/uploads/second.png)';
		expect(extractFirstImage(md)).toBe('/uploads/first.png');
	});

	it('画像が無ければ null', () => {
		expect(extractFirstImage('テキストだけのノート')).toBeNull();
		expect(extractFirstImage('')).toBeNull();
		expect(extractFirstImage(null)).toBeNull();
	});

	it('使えないURL（data: / 非画像の外部ページ）は無視して次の画像を探す', () => {
		const md =
			'![data](data:image/png;base64,AAAA) ![ページ](https://example.com/page) ![ok](/uploads/ok.webp)';
		expect(extractFirstImage(md)).toBe('/uploads/ok.webp');
	});

	it('HTMLの<img>も拾う', () => {
		expect(extractFirstImage('<p><img src="/uploads/html.jpg" alt="x"></p>')).toBe(
			'/uploads/html.jpg'
		);
	});

	it('絶対URLの画像はそのまま・既定画像は /ogp-default.png', () => {
		expect(isUsableOgImage('https://cdn.example.com/a.png')).toBe(true);
		expect(buildOgImageUrl('https://sazanami.example', '/uploads/a.png')).toBe(
			'https://sazanami.example/uploads/a.png'
		);
		expect(buildOgImageUrl('https://sazanami.example', null)).toBe(
			`https://sazanami.example${OGP_DEFAULT_IMAGE}`
		);
		expect(twitterCardFor('/uploads/a.png')).toBe('summary_large_image');
		expect(twitterCardFor(null)).toBe('summary');
	});
});

describe('ogp: タイトル', () => {
	it('タイトルが空なら本文の先頭行を使う', () => {
		expect(buildNoteOgTitle('', '# 一行目の見出し\n二行目')).toBe('一行目の見出し');
		expect(firstLineTitle('![img](/uploads/a.png)\n\n本文の書き出し')).toBe('本文の書き出し');
	});

	it('タイトルも本文も無ければ「無題のノート」', () => {
		expect(buildNoteOgTitle('   ', '')).toBe('無題のノート');
		expect(buildNoteOgTitle('タイトルあり', '本文')).toBe('タイトルあり');
	});
});
