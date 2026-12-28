import { describe, it, expect } from 'vitest';
import { extractWikiLinks, renderWikiLinks } from '../../../../src/lib/utils/note-utils';

describe('extractWikiLinks', () => {
	it('should extract a single wiki link', () => {
		const content = 'This is a test with a [[Wiki Link]].';
		expect(extractWikiLinks(content)).toEqual(['Wiki Link']);
	});

	it('should extract multiple wiki links', () => {
		const content = 'Here are [[First Link]] and [[Second Link]].';
		expect(extractWikiLinks(content)).toEqual(['First Link', 'Second Link']);
	});

	it('should return an empty array if no links are present', () => {
		const content = 'This is plain text with no links.';
		expect(extractWikiLinks(content)).toEqual([]);
	});

	it('should handle empty content', () => {
		const content = '';
		expect(extractWikiLinks(content)).toEqual([]);
	});

	it('should handle null or undefined content', () => {
		expect(extractWikiLinks(null)).toEqual([]);
		expect(extractWikiLinks(undefined)).toEqual([]);
	});

	it('should extract links with special characters', () => {
		const content = 'A link with [[Special Chars: 123!@#$]].';
		expect(extractWikiLinks(content)).toEqual(['Special Chars: 123!@#$']);
	});

	it('should handle links adjacent to each other', () => {
		const content = 'Adjacent links [[Link1]][[Link2]].';
		expect(extractWikiLinks(content)).toEqual(['Link1', 'Link2']);
	});

	it('should handle multiline content', () => {
		const content = `
      This is a multiline note.
      Here is a [[Multi-line Link]].
      And another one [[Down Here]].
    `;
		expect(extractWikiLinks(content)).toEqual(['Multi-line Link', 'Down Here']);
	});

	it('should strip the alias after | from wiki links', () => {
		const content = 'Alias [[Page Title|表示名]] and normal [[Other]].';
		expect(extractWikiLinks(content)).toEqual(['Page Title', 'Other']);
	});
});

describe('renderWikiLinks', () => {
	it('省略時は従来どおりアプリ内のリンクと未解決spanを出力する', () => {
		const html = renderWikiLinks('[[公開メモ]] と [[未解決]]', { 公開メモ: 'note-1' });
		expect(html).toContain(
			'<a href="/home/note/note-1" class="wiki-link" data-wiki-link="resolved">公開メモ</a>'
		);
		expect(html).toContain(
			'<span class="wiki-link-unresolved" data-wiki-link="unresolved">未解決</span>'
		);
	});

	it('公開ページ用オプションで /p/<id> リンク・素のテキスト・|表示名 を使える', () => {
		const html = renderWikiLinks(
			'[[公開メモ|別名]] と [[非公開メモ|秘密の別名]]',
			{ 公開メモ: 'note-1' },
			{ resolveHref: (id) => `/p/${id}`, unresolved: 'plain', alias: true }
		);
		expect(html).toContain(
			'<a href="/p/note-1" class="wiki-link" data-wiki-link="resolved">別名</a>'
		);
		expect(html).toContain('秘密の別名');
		expect(html).not.toContain('[[非公開メモ');
		expect(html).not.toContain('wiki-link-unresolved');
	});

	it('alias オプションを付けない場合は従来どおり | を含む全体をタイトル扱いにする', () => {
		const html = renderWikiLinks('[[公開メモ|別名]]', { 公開メモ: 'note-1' });
		expect(html).toContain('wiki-link-unresolved');
		expect(html).toContain('公開メモ|別名');
	});
});
