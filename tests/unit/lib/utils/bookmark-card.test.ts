import { describe, expect, it } from 'vitest';

import {
	getBookmarkDomain,
	isBookmarkableUrl,
	renderBookmarkCardHtml,
	toBookmarkMarkdown
} from '$lib/utils/bookmark-card';

describe('isBookmarkableUrl', () => {
	it.each(['https://example.com/a', 'http://example.com/'])('%s は許可する', (url) => {
		expect(isBookmarkableUrl(url)).toBe(true);
	});

	it.each(['javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,x', 'not a url', ''])(
		'%s は拒否する',
		(url) => {
			expect(isBookmarkableUrl(url)).toBe(false);
		}
	);

	it('文字列以外は拒否する', () => {
		expect(isBookmarkableUrl(null)).toBe(false);
		expect(isBookmarkableUrl(123)).toBe(false);
	});
});

describe('renderBookmarkCardHtml', () => {
	const base = { url: 'https://example.com/article' };

	it('画像があればカードに画像・タイトル・説明・サイト名を出す', () => {
		const html = renderBookmarkCardHtml({
			...base,
			title: '記事タイトル',
			description: '説明文',
			siteName: 'Example',
			imageUrl: 'https://cdn.example.com/og.png'
		});

		expect(html).toContain('class="md-bookmark-card"');
		expect(html).toContain('href="https://example.com/article"');
		expect(html).toContain('target="_blank"');
		expect(html).toContain('rel="noopener noreferrer"');
		expect(html).toContain('src="https://cdn.example.com/og.png"');
		expect(html).toContain('記事タイトル');
		expect(html).toContain('説明文');
		expect(html).toContain('Example');
	});

	it('画像が無ければコンパクトカード（バッジ＋ドメイン）にする', () => {
		const html = renderBookmarkCardHtml({ ...base, title: null, imageUrl: null });

		expect(html).toContain('md-bookmark-card--compact');
		expect(html).not.toContain('<img');
		expect(html).toContain('md-bookmark-card__badge');
		expect(html).toContain('example.com');
	});

	it('タイトル等のHTMLをエスケープする', () => {
		const html = renderBookmarkCardHtml({
			...base,
			title: '<script>alert(1)</script>',
			description: '"><img src=x onerror=alert(1)>'
		});

		expect(html).not.toContain('<script>');
		expect(html).not.toContain('onerror=alert(1)>');
		expect(html).toContain('&lt;script&gt;');
	});

	it('javascript: の画像URLは使わない', () => {
		const html = renderBookmarkCardHtml({ ...base, imageUrl: 'javascript:alert(1)' });

		expect(html).not.toContain('<img');
		expect(html).toContain('md-bookmark-card--compact');
	});

	it('URLが不正なら空文字（呼び出し側は普通のリンクにフォールバックする）', () => {
		expect(renderBookmarkCardHtml({ url: 'javascript:alert(1)' })).toBe('');
		expect(renderBookmarkCardHtml({ url: '' })).toBe('');
	});
});

describe('getBookmarkDomain', () => {
	it('www. を落としたホスト名を返す', () => {
		expect(getBookmarkDomain('https://www.example.com/a')).toBe('example.com');
		expect(getBookmarkDomain('https://sub.example.co.jp/a')).toBe('sub.example.co.jp');
	});

	it('壊れたURLは空文字', () => {
		expect(getBookmarkDomain('not a url')).toBe('');
	});
});

describe('toBookmarkMarkdown', () => {
	it('タイトル付きのリンクとして保存する', () => {
		expect(toBookmarkMarkdown('https://example.com/a', 'タイトル')).toBe(
			'[タイトル](https://example.com/a)'
		);
	});

	it('タイトルが無ければURLだけを保存する（Obsidianでもそのまま読める）', () => {
		expect(toBookmarkMarkdown('https://example.com/a', '')).toBe('https://example.com/a');
		expect(toBookmarkMarkdown('https://example.com/a', null)).toBe('https://example.com/a');
	});

	it('タイトル内の角括弧をエスケープし、URL内の括弧はエンコードする', () => {
		expect(toBookmarkMarkdown('https://example.com/a_(b)', 'A [B] C')).toBe(
			'[A \\[B\\] C](https://example.com/a_%28b%29)'
		);
	});

	it('http/https以外は空文字', () => {
		expect(toBookmarkMarkdown('javascript:alert(1)', 'x')).toBe('');
	});
});
