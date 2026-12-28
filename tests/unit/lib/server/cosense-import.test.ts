import { describe, expect, it } from 'vitest';
import {
	CosenseImportError,
	MAX_COSENSE_PAGES,
	cosenseLinesToMarkdown,
	parseCosenseExport
} from '$lib/server/cosense-import';

describe('cosenseLinesToMarkdown', () => {
	it('先頭のタイトル行を除き、インデントを入れ子リストへ変換する', () => {
		const md = cosenseLinesToMarkdown(
			['タイトル', '親項目', ' 子項目', '  孫項目', '', '通常の行'],
			'タイトル'
		);
		expect(md).toBe(['- 親項目', '  - 子項目', '    - 孫項目', '', '通常の行'].join('\n'));
	});

	it('先頭行がタイトルと一致しなければ本文として残す', () => {
		const md = cosenseLinesToMarkdown(['別の行', '本文'], 'タイトル');
		expect(md).toBe('別の行\n本文');
	});

	it('CosenseのリンクをMarkdownのWikiLink・外部リンクへ変換する', () => {
		const md = cosenseLinesToMarkdown(
			[
				'ページ',
				'[ページA] と [ページB 表示]',
				'[https://example.com サイト] と [https://example.com]',
				'[https://example.com/a.png]'
			],
			'ページ'
		);
		expect(md).toBe(
			[
				'[[ページA]] と [[ページB|表示]]',
				'[サイト](https://example.com) と <https://example.com>',
				'![](https://example.com/a.png)'
			].join('\n')
		);
	});

	it('既知のページ名に空白があっても別名リンクとして解釈する', () => {
		const md = cosenseLinesToMarkdown(
			['My Page', '参照 [My Page 表示] と [My Page]'],
			'My Page',
			new Set(['My Page'])
		);
		expect(md).toBe('参照 [[My Page|表示]] と [[My Page]]');
	});

	it('文字装飾とインラインコードを壊さない', () => {
		const md = cosenseLinesToMarkdown(
			['T', '[\\ 太字] と [/ 斜体] と [- 打ち消し]', '`[コード内]` はそのまま'],
			'T'
		);
		expect(md).toBe('**太字** と *斜体* と ~~打ち消し~~\n`[コード内]` はそのまま');
	});

	it('``` フェンスの内側はそのまま保つ', () => {
		const md = cosenseLinesToMarkdown(
			['Title', '```js', 'const x = [1];', '```', '[リンク]'],
			'Title'
		);
		expect(md).toBe(['```js', 'const x = [1];', '```', '[[リンク]]'].join('\n'));
	});

	it('Cosenseの code: コードブロックを ``` フェンスへ変換する', () => {
		const md = cosenseLinesToMarkdown(
			['Title', 'code:hello.js', ' console.log(1);', '  if (x) {', ' }', 'next'],
			'Title'
		);
		expect(md).toBe(['```js', 'console.log(1);', ' if (x) {', '}', '```', 'next'].join('\n'));
	});
});

describe('parseCosenseExport', () => {
	it('文字列行と {text} 行の両方を抽出し、日時を変換する', () => {
		const parsed = parseCosenseExport({
			name: 'test-project',
			displayName: 'Test Project',
			exported: 1700000000,
			pages: [
				{
					title: 'Page A',
					id: 'a',
					created: 1700000000,
					updated: 1700000100,
					lines: [{ text: 'Page A' }, { text: 'hello' }, '[Page B]']
				},
				{
					title: 'Page B',
					id: 'b',
					created: 1700000001,
					updated: 1700000002,
					lines: ['Page B', 'body']
				}
			]
		});

		expect(parsed.projectName).toBe('test-project');
		expect(parsed.pages).toHaveLength(2);
		expect(parsed.pages[0].title).toBe('Page A');
		expect(parsed.pages[0].content).toBe('hello\n[[Page B]]');
		expect(parsed.pages[0].createdAt?.toISOString()).toBe(
			new Date(1700000000 * 1000).toISOString()
		);
		expect(parsed.pages[0].updatedAt?.toISOString()).toBe(
			new Date(1700000100 * 1000).toISOString()
		);
		expect(parsed.pages[1].content).toBe('body');
	});

	it('JSONオブジェクトでない・pages が無い場合は CosenseImportError', () => {
		expect(() => parseCosenseExport(null)).toThrow(CosenseImportError);
		expect(() => parseCosenseExport([])).toThrow(CosenseImportError);
		expect(() => parseCosenseExport({})).toThrow(/pages/);
	});

	it('ページの title / lines が不正なら CosenseImportError', () => {
		expect(() => parseCosenseExport({ pages: [{ lines: [] }] })).toThrow(/title/);
		expect(() => parseCosenseExport({ pages: [{ title: 'T', lines: 'x' }] })).toThrow(/lines/);
	});

	it(`ページ数が ${MAX_COSENSE_PAGES} を超える場合は拒否する`, () => {
		const pages = Array.from({ length: MAX_COSENSE_PAGES + 1 }, (_, i) => ({
			title: `p${i}`,
			lines: []
		}));
		expect(() => parseCosenseExport({ pages })).toThrow(/ページ数が多すぎます/);
	});
});
