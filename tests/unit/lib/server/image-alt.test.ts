import { describe, expect, it } from 'vitest';
import {
	extractMarkdownImages,
	imageContentType,
	isMissingAlt,
	isValidImageKey,
	normalizeImageAlt,
	normalizeImageKey,
	setImageAltInContentDoc,
	setImageAltInMarkdown
} from '$lib/server/image-alt';

const KEY = '01J8Z3K4Q5R6S7T8V9W0X1Y2Z3.png';

describe('normalizeImageKey', () => {
	it('/uploads/<key> を key に正規化する', () => {
		expect(normalizeImageKey(`/uploads/${KEY}`)).toBe(KEY);
	});

	it('絶対URL・クエリ・uploads/ 前置きも同じ key にする', () => {
		expect(normalizeImageKey(`https://sazanami-note.app/uploads/${KEY}`)).toBe(KEY);
		expect(normalizeImageKey(`https://sazanami-note.app/uploads/${KEY}?v=1`)).toBe(KEY);
		expect(normalizeImageKey(`uploads/${KEY}`)).toBe(KEY);
		expect(normalizeImageKey(KEY)).toBe(KEY);
	});

	it('uploads 以外・不正な key は空文字', () => {
		expect(normalizeImageKey('https://example.com/a.png')).toBe('');
		expect(normalizeImageKey('/other/a.png')).toBe('');
		expect(normalizeImageKey('../secret.png')).toBe('');
		expect(normalizeImageKey('/uploads/../secret.png')).toBe('');
		expect(normalizeImageKey('')).toBe('');
		expect(normalizeImageKey(null)).toBe('');
	});
});

describe('isValidImageKey / imageContentType', () => {
	it('安全な key だけ許可する', () => {
		expect(isValidImageKey(KEY)).toBe(true);
		expect(isValidImageKey('../a.png')).toBe(false);
		expect(isValidImageKey('a/b.png')).toBe(false);
		expect(isValidImageKey('a\\b.png')).toBe(false);
		expect(isValidImageKey('a b.png')).toBe(false);
		expect(isValidImageKey('')).toBe(false);
	});

	it('許可画像拡張子から Content-Type を決める', () => {
		expect(imageContentType('a.png')).toBe('image/png');
		expect(imageContentType('a.JPG')).toBe('image/jpeg');
		expect(imageContentType('a.jpeg')).toBe('image/jpeg');
		expect(imageContentType('a.gif')).toBe('image/gif');
		expect(imageContentType('a.webp')).toBe('image/webp');
		expect(imageContentType('a.avif')).toBe('image/avif');
		expect(imageContentType('a.svg')).toBeNull();
		expect(imageContentType('a')).toBeNull();
	});
});

describe('extractMarkdownImages', () => {
	it('空alt・通常altを本文順に抽出する', () => {
		const content = `前 ![](/uploads/${KEY}) 中 ![説明](/uploads/01OTHER.webp) 後`;
		expect(extractMarkdownImages(content)).toEqual([
			{ url: `/uploads/${KEY}`, key: KEY, alt: '' },
			{ url: '/uploads/01OTHER.webp', key: '01OTHER.webp', alt: '説明' }
		]);
	});

	it('入れ子の角括弧を含む alt を扱える', () => {
		expect(extractMarkdownImages('![a [b] c](/uploads/x.png)')).toEqual([
			{ url: '/uploads/x.png', key: 'x.png', alt: 'a [b] c' }
		]);
	});

	it('エスケープされた角括弧を表示用に戻す', () => {
		expect(extractMarkdownImages('![a \\[b\\] c](/uploads/x.png)')[0].alt).toBe('a [b] c');
	});

	it('絶対URLも同じ key に正規化する', () => {
		expect(extractMarkdownImages(`![alt](https://sazanami-note.app/uploads/${KEY})`)).toEqual([
			{ url: `/uploads/${KEY}`, key: KEY, alt: 'alt' }
		]);
	});

	it('uploads 以外の画像は抽出しない', () => {
		expect(extractMarkdownImages('![ext](https://example.com/a.png)')).toEqual([]);
		expect(extractMarkdownImages('')).toEqual([]);
		expect(extractMarkdownImages(null)).toEqual([]);
	});

	it('タイトル付きの画像URLからURLだけを取る', () => {
		expect(extractMarkdownImages('![alt](/uploads/x.png "タイトル")')).toEqual([
			{ url: '/uploads/x.png', key: 'x.png', alt: 'alt' }
		]);
	});
});

describe('isMissingAlt', () => {
	const opts = { fileName: 'photo.PNG', key: KEY };

	it('空・未設定は missing', () => {
		expect(isMissingAlt('', opts)).toBe(true);
		expect(isMissingAlt('   ', opts)).toBe(true);
		expect(isMissingAlt(null, opts)).toBe(true);
		expect(isMissingAlt(undefined, opts)).toBe(true);
	});

	it('ファイル名と一致（拡張子あり・なし・大小無視）は missing', () => {
		expect(isMissingAlt('photo.PNG', opts)).toBe(true);
		expect(isMissingAlt('photo.png', opts)).toBe(true);
		expect(isMissingAlt('PHOTO', opts)).toBe(true);
		expect(isMissingAlt('  photo  ', opts)).toBe(true);
	});

	it('key やその basename と一致は missing', () => {
		expect(isMissingAlt(KEY, opts)).toBe(true);
		expect(isMissingAlt(KEY.toUpperCase(), opts)).toBe(true);
		expect(isMissingAlt('01J8Z3K4Q5R6S7T8V9W0X1Y2Z3', opts)).toBe(true);
	});

	it('説明文・日本語の alt は missing ではない', () => {
		expect(isMissingAlt('美しい夕焼けの写真', opts)).toBe(false);
		expect(isMissingAlt('photo of a cat', opts)).toBe(false);
	});

	it('fileName が無くても key で判定できる', () => {
		expect(isMissingAlt(KEY, { key: KEY })).toBe(true);
		expect(isMissingAlt('説明', { key: KEY })).toBe(false);
	});
});

describe('normalizeImageAlt', () => {
	it(']・改行・制御文字を除去し前後をtrimする', () => {
		expect(normalizeImageAlt('  a]b\nc\r\td\x07  ')).toBe('abcd');
	});

	it('300字を超えたら切り詰める', () => {
		const long = 'あ'.repeat(400);
		expect(normalizeImageAlt(long).length).toBe(300);
	});

	it('文字列以外は空文字', () => {
		expect(normalizeImageAlt(null)).toBe('');
		expect(normalizeImageAlt(undefined)).toBe('');
	});
});

describe('setImageAltInMarkdown', () => {
	it('該当画像すべての alt だけを置換し、他の本文は変えない', () => {
		const before = `前文 ![](/uploads/${KEY}) 中身 ![${KEY}](/uploads/${KEY}) 後文`;
		const result = setImageAltInMarkdown(before, `/uploads/${KEY}`, '夕焼けの写真');
		expect(result.replaced).toBe(2);
		expect(result.content).toBe(
			`前文 ![夕焼けの写真](/uploads/${KEY}) 中身 ![夕焼けの写真](/uploads/${KEY}) 後文`
		);
	});

	it('他の画像・リンク・見出しには触れない', () => {
		const before = `# 見出し\n![old](/uploads/other.png)\n[リンク](https://example.com)`;
		const result = setImageAltInMarkdown(before, '/uploads/other.png', '新');
		expect(result.replaced).toBe(1);
		expect(result.content).toBe(
			'# 見出し\n![新](/uploads/other.png)\n[リンク](https://example.com)'
		);
	});

	it('絶対URLの画像も key で一致する', () => {
		const before = `![x](https://sazanami-note.app/uploads/${KEY})`;
		const result = setImageAltInMarkdown(before, KEY, '新');
		expect(result.replaced).toBe(1);
		expect(result.content).toBe(`![新](https://sazanami-note.app/uploads/${KEY})`);
	});

	it('入れ子の角括弧を含む既存altを丸ごと置換できる', () => {
		const result = setImageAltInMarkdown('![a [b] c](/uploads/x.png)', '/uploads/x.png', '新');
		expect(result.content).toBe('![新](/uploads/x.png)');
	});

	it('タイトル付き画像はタイトルを保つ', () => {
		const result = setImageAltInMarkdown('![old](/uploads/x.png "タイトル")', 'x.png', '新');
		expect(result.content).toBe('![新](/uploads/x.png "タイトル")');
	});

	it('alt の危険文字を除去し300字で切り詰める', () => {
		const result = setImageAltInMarkdown(
			'![old](/uploads/x.png)',
			'x.png',
			`a]b\nc${'あ'.repeat(400)}`
		);
		expect(result.content).toBe(`![abc${'あ'.repeat(297)}](/uploads/x.png)`);
	});

	it('該当が無ければ content はそのまま・replaced は0', () => {
		const before = '![a](/uploads/x.png)';
		const result = setImageAltInMarkdown(before, '/uploads/y.png', '新');
		expect(result.replaced).toBe(0);
		expect(result.content).toBe(before);
	});

	it('空の alt で装飾画像として alt を消せる', () => {
		const result = setImageAltInMarkdown('![説明](/uploads/x.png)', '/uploads/x.png', '');
		expect(result.content).toBe('![](/uploads/x.png)');
	});
});

describe('setImageAltInContentDoc', () => {
	const makeDoc = (src = `/uploads/${KEY}`, alt = KEY) =>
		JSON.stringify({
			type: 'doc',
			content: [
				{
					type: 'paragraph',
					content: [{ type: 'text', text: '本文テキスト' }]
				},
				{
					type: 'image',
					attrs: { src, alt, title: null }
				}
			]
		});

	it('image ノードの attrs.alt だけを書き換える', () => {
		const before = makeDoc();
		const next = setImageAltInContentDoc(before, `/uploads/${KEY}`, '説明');
		expect(next).not.toBeNull();
		const parsed = JSON.parse(next as string) as {
			content: Array<{ type: string; attrs?: Record<string, unknown>; content?: unknown }>;
		};
		expect(parsed.content[0]).toEqual({
			type: 'paragraph',
			content: [{ type: 'text', text: '本文テキスト' }]
		});
		expect(parsed.content[1].attrs).toEqual({
			src: `/uploads/${KEY}`,
			alt: '説明',
			title: null
		});
	});

	it('絶対URLの src も一致として扱う', () => {
		const before = makeDoc(`https://sazanami-note.app/uploads/${KEY}`);
		const next = setImageAltInContentDoc(before, KEY, '説明');
		const parsed = JSON.parse(next as string) as {
			content: Array<{ attrs?: Record<string, unknown> }>;
		};
		expect(parsed.content[1].attrs?.alt).toBe('説明');
	});

	it('同じ key の image ノードが複数あればすべて書き換える', () => {
		const before = JSON.stringify({
			type: 'doc',
			content: [
				{ type: 'image', attrs: { src: `/uploads/${KEY}`, alt: KEY } },
				{ type: 'image', attrs: { src: `/uploads/${KEY}`, alt: '' } }
			]
		});
		const next = setImageAltInContentDoc(before, KEY, 'alt') as string;
		const parsed = JSON.parse(next) as {
			content: Array<{ attrs?: Record<string, unknown> }>;
		};
		expect(parsed.content.every((node) => node.attrs?.alt === 'alt')).toBe(true);
	});

	it('alt の危険文字を除去する', () => {
		const before = makeDoc();
		const next = setImageAltInContentDoc(before, KEY, 'a]b\nc') as string;
		const parsed = JSON.parse(next) as { content: Array<{ attrs?: Record<string, unknown> }> };
		expect(parsed.content[1].attrs?.alt).toBe('abc');
	});

	it('null は null のまま', () => {
		expect(setImageAltInContentDoc(null, `/uploads/${KEY}`, 'alt')).toBeNull();
	});

	it('壊れたJSONはそのまま返す', () => {
		expect(setImageAltInContentDoc('{broken', `/uploads/${KEY}`, 'alt')).toBe('{broken');
		expect(setImageAltInContentDoc('123', `/uploads/${KEY}`, 'alt')).toBe('123');
	});

	it('該当ノードが無ければ元の文字列をそのまま返す', () => {
		const before = makeDoc('/uploads/other.png', 'other');
		expect(setImageAltInContentDoc(before, `/uploads/${KEY}`, 'alt')).toBe(before);
	});
});
