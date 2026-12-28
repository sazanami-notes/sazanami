import { describe, expect, it } from 'vitest';

import {
	buildBlogPostingJsonLd,
	buildBreadcrumbListJsonLd,
	buildCanonicalUrl,
	buildProfilePageJsonLd,
	buildSoftwareApplicationJsonLd,
	buildWebSiteJsonLd,
	isPublicPath,
	jsonLdScriptTag,
	normalizePathname,
	serializeJsonLd,
	toIsoDate
} from '../../../../src/lib/utils/structured-data';

const ORIGIN = 'https://sazanami.example';

describe('canonical URL: 公開ページの判定', () => {
	it('公開ページのパスを公開として扱う', () => {
		for (const path of [
			'/',
			'/about',
			'/terms',
			'/privacy',
			'/docs',
			'/explore',
			'/p/note-1',
			'/mizuki'
		]) {
			expect(isPublicPath(path), path).toBe(true);
		}
	});

	it('認証ページ・アプリ画面・API・静的ファイルは公開ではない', () => {
		for (const path of [
			'/home',
			'/home/box',
			'/login',
			'/settings',
			'/settings/account',
			'/themes/editor',
			'/reset-password',
			'/confirm-email-change',
			'/mizuki/edit',
			'/p',
			'/p/a/b',
			'/api/notes',
			'/uploads/a.png',
			'/robots.txt',
			'/about/extra'
		]) {
			expect(isPublicPath(path), path).toBe(false);
		}
	});

	it('末尾スラッシュを除き、ルートだけ / を残す', () => {
		expect(normalizePathname('/docs/')).toBe('/docs');
		expect(normalizePathname('/')).toBe('/');
		expect(normalizePathname('')).toBe('/');
	});
});

describe('canonical URL: 組み立て', () => {
	it('origin + pathname で作る（クエリは含めない）', () => {
		expect(buildCanonicalUrl(ORIGIN, '/explore')).toBe('https://sazanami.example/explore');
		expect(buildCanonicalUrl(`${ORIGIN}/`, '/explore?q=note&page=2')).toBe(
			'https://sazanami.example/explore'
		);
		expect(buildCanonicalUrl(ORIGIN, '/p/note-1?foo=bar')).toBe(
			'https://sazanami.example/p/note-1'
		);
	});

	it('末尾スラッシュを付けない（ルートは origin + /）', () => {
		expect(buildCanonicalUrl(ORIGIN, '/docs/')).toBe('https://sazanami.example/docs');
		expect(buildCanonicalUrl(ORIGIN, '/')).toBe('https://sazanami.example/');
		expect(buildCanonicalUrl(`${ORIGIN}/`, '/')).toBe('https://sazanami.example/');
	});

	it('公開ページでなければ null（認証ページに canonical を出さない）', () => {
		expect(buildCanonicalUrl(ORIGIN, '/home')).toBeNull();
		expect(buildCanonicalUrl(ORIGIN, '/login')).toBeNull();
		expect(buildCanonicalUrl(ORIGIN, '/settings/account')).toBeNull();
		expect(buildCanonicalUrl(ORIGIN, '/mizuki/edit')).toBeNull();
	});
});

describe('JSON-LD: BlogPosting', () => {
	it('必要なフィールドとISO日時を入れる', () => {
		const jsonLd = buildBlogPostingJsonLd({
			title: '公開ノート',
			description: '説明文',
			datePublished: new Date('2026-01-01T00:00:00Z'),
			dateModified: '2026-02-03T04:05:06Z',
			authorName: 'みずき',
			authorUrl: 'https://sazanami.example/mizuki',
			image: 'https://sazanami.example/ogp-default.png',
			url: 'https://sazanami.example/p/note-1'
		});

		expect(jsonLd['@context']).toBe('https://schema.org');
		expect(jsonLd['@type']).toBe('BlogPosting');
		expect(jsonLd.headline).toBe('公開ノート');
		expect(jsonLd.description).toBe('説明文');
		expect(jsonLd.datePublished).toBe('2026-01-01T00:00:00.000Z');
		expect(jsonLd.dateModified).toBe('2026-02-03T04:05:06.000Z');
		expect(jsonLd.author).toEqual({
			'@type': 'Person',
			name: 'みずき',
			url: 'https://sazanami.example/mizuki'
		});
		expect(jsonLd.image).toBe('https://sazanami.example/ogp-default.png');
		expect(jsonLd.url).toBe('https://sazanami.example/p/note-1');
		expect(jsonLd.mainEntityOfPage).toEqual({
			'@type': 'WebPage',
			'@id': 'https://sazanami.example/p/note-1'
		});
	});

	it('日時が不正・未指定なら日時フィールドを省略する', () => {
		const jsonLd = buildBlogPostingJsonLd({
			title: '公開ノート',
			description: '説明文',
			datePublished: undefined,
			dateModified: 'not-a-date',
			authorName: 'みずき',
			image: 'https://sazanami.example/ogp-default.png',
			url: 'https://sazanami.example/p/note-1'
		});

		expect('datePublished' in jsonLd).toBe(false);
		expect('dateModified' in jsonLd).toBe(false);
	});

	it('toIsoDate は Date と文字列を ISO にし、不正値は null', () => {
		expect(toIsoDate(new Date('2026-01-01T00:00:00Z'))).toBe('2026-01-01T00:00:00.000Z');
		expect(toIsoDate('2026-01-01T00:00:00Z')).toBe('2026-01-01T00:00:00.000Z');
		expect(toIsoDate(undefined)).toBeNull();
		expect(toIsoDate('bad')).toBeNull();
	});
});

describe('JSON-LD: BreadcrumbList', () => {
	it('position を 1 から振って並べる', () => {
		const jsonLd = buildBreadcrumbListJsonLd([
			{ name: 'Home', url: 'https://sazanami.example/' },
			{ name: 'みずき', url: 'https://sazanami.example/mizuki' },
			{ name: '公開ノート', url: 'https://sazanami.example/p/note-1' }
		]);

		expect(jsonLd['@type']).toBe('BreadcrumbList');
		expect(jsonLd.itemListElement).toEqual([
			{
				'@type': 'ListItem',
				position: 1,
				name: 'Home',
				item: 'https://sazanami.example/'
			},
			{
				'@type': 'ListItem',
				position: 2,
				name: 'みずき',
				item: 'https://sazanami.example/mizuki'
			},
			{
				'@type': 'ListItem',
				position: 3,
				name: '公開ノート',
				item: 'https://sazanami.example/p/note-1'
			}
		]);
	});
});

describe('JSON-LD: ProfilePage / WebSite / SoftwareApplication', () => {
	it('ProfilePage は mainEntity に Person(name/url) を入れる', () => {
		const jsonLd = buildProfilePageJsonLd({
			name: 'みずき',
			url: 'https://sazanami.example/mizuki',
			description: 'ノートを書いています'
		});

		expect(jsonLd['@type']).toBe('ProfilePage');
		expect(jsonLd.url).toBe('https://sazanami.example/mizuki');
		expect(jsonLd.description).toBe('ノートを書いています');
		expect(jsonLd.mainEntity).toEqual({
			'@type': 'Person',
			name: 'みずき',
			url: 'https://sazanami.example/mizuki'
		});
	});

	it('WebSite は name/url/description/inLanguage を持つ', () => {
		const jsonLd = buildWebSiteJsonLd({
			name: 'Sazanami',
			url: 'https://sazanami.example/',
			description: 'メモアプリ',
			inLanguage: 'ja'
		});

		expect(jsonLd).toEqual({
			'@context': 'https://schema.org',
			'@type': 'WebSite',
			name: 'Sazanami',
			url: 'https://sazanami.example/',
			description: 'メモアプリ',
			inLanguage: 'ja'
		});
	});

	it('SoftwareApplication は WebApplication / All / 無料(JPY) を入れる', () => {
		const jsonLd = buildSoftwareApplicationJsonLd({
			name: 'Sazanami',
			description: 'メモアプリ',
			url: 'https://sazanami.example/'
		});

		expect(jsonLd['@type']).toBe('SoftwareApplication');
		expect(jsonLd.name).toBe('Sazanami');
		expect(jsonLd.applicationCategory).toBe('WebApplication');
		expect(jsonLd.operatingSystem).toBe('All');
		expect(jsonLd.description).toBe('メモアプリ');
		expect(jsonLd.url).toBe('https://sazanami.example/');
		expect(jsonLd.offers).toEqual({
			'@type': 'Offer',
			price: '0',
			priceCurrency: 'JPY'
		});
	});
});

describe('JSON-LD の安全なシリアライズ', () => {
	it('< を \\u003c にエスケープして </script> 注入を防ぐ', () => {
		const out = serializeJsonLd({ headline: '</script><script>alert(1)</script>' });

		expect(out).not.toContain('</script>');
		expect(out).toContain('\\u003c/script>');
		// エスケープ後も有効な JSON で、元の文字列に戻る
		expect(JSON.parse(out)).toEqual({
			headline: '</script><script>alert(1)</script>'
		});
	});

	it('U+2028 / U+2029 も逃がす', () => {
		const out = serializeJsonLd({ text: 'a\u2028b\u2029c' });
		expect(out).not.toContain('\u2028');
		expect(out).not.toContain('\u2029');
		expect(JSON.parse(out)).toEqual({ text: 'a\u2028b\u2029c' });
	});

	it('script タグごと出力する', () => {
		const tag = jsonLdScriptTag({ '@type': 'Thing', name: '<b>' });

		expect(tag.startsWith('<script type="application/ld+json">')).toBe(true);
		expect(tag.endsWith('</script>')).toBe(true);
		const inner = tag.slice(
			'<script type="application/ld+json">'.length,
			tag.lastIndexOf('</script>')
		);
		expect(JSON.parse(inner)).toEqual({ '@type': 'Thing', name: '<b>' });
	});
});
