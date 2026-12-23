import { describe, expect, it } from 'vitest';

import { parseLinkPreview, resolveImageUrl } from '$lib/server/link-preview';

describe('parseLinkPreview', () => {
	it('og:title を <title> より優先し、説明・サイト名も取る', () => {
		const html = `<!doctype html>
			<html><head>
				<title>HTMLのタイトル</title>
				<meta property="og:title" content="OGのタイトル">
				<meta property="og:description" content="OGの説明">
				<meta property="og:site_name" content="Example Site">
				<meta property="og:image" content="https://cdn.example.com/og.png">
			</head><body></body></html>`;

		expect(parseLinkPreview(html, 'https://example.com/article')).toEqual({
			url: 'https://example.com/article',
			title: 'OGのタイトル',
			description: 'OGの説明',
			imageUrl: 'https://cdn.example.com/og.png',
			siteName: 'Example Site'
		});
	});

	it('画像が無ければ imageUrl は null（サイト名はホスト名で補う）', () => {
		const html =
			'<html><head><title>画像なし</title><meta name="description" content="説明だけ"></head></html>';

		const preview = parseLinkPreview(html, 'https://www.example.com/a/b');

		expect(preview.imageUrl).toBeNull();
		expect(preview.title).toBe('画像なし');
		expect(preview.description).toBe('説明だけ');
		expect(preview.siteName).toBe('example.com');
	});

	it('OGPが無ければ twitter:* と <title> にフォールバックする', () => {
		const html = `<html><head>
			<title>ページタイトル</title>
			<meta name="twitter:description" content="ツイッターの説明">
			<meta name="twitter:image" content="/img/card.jpg">
		</head></html>`;

		const preview = parseLinkPreview(html, 'https://example.com/post');

		expect(preview.title).toBe('ページタイトル');
		expect(preview.description).toBe('ツイッターの説明');
		// 相対URLは取得元を基準に絶対化する
		expect(preview.imageUrl).toBe('https://example.com/img/card.jpg');
	});

	it('HTMLエンティティをデコードし空白を正規化する', () => {
		const html =
			'<html><head><meta property="og:title" content="  A &amp; B&nbsp;&#39;s &#x27;q&#x27;  "></head></html>';

		expect(parseLinkPreview(html, 'https://example.com/').title).toBe("A & B 's 'q'");
	});

	it('何も取れなくても例外を投げず null を返す', () => {
		const preview = parseLinkPreview('<html><body>本文だけ</body></html>', 'https://example.com/');

		expect(preview.title).toBeNull();
		expect(preview.description).toBeNull();
		expect(preview.imageUrl).toBeNull();
		// サイト名だけはホスト名から作れる
		expect(preview.siteName).toBe('example.com');
	});
});

describe('resolveImageUrl（不正URLの拒否）', () => {
	it.each([
		'javascript:alert(1)',
		'data:image/png;base64,AAAA',
		'file:///etc/passwd',
		'vbscript:msgbox(1)'
	])('http/https以外のスキーム %s は null', (value) => {
		expect(resolveImageUrl(value, 'https://example.com/')).toBeNull();
	});

	it('解決できない文字列は null', () => {
		expect(resolveImageUrl('http://[::1', 'https://example.com/')).toBeNull();
		expect(resolveImageUrl('   ', 'https://example.com/')).toBeNull();
		expect(resolveImageUrl(null, 'https://example.com/')).toBeNull();
	});

	it('相対URLを絶対化し、長すぎるURLは捨てる', () => {
		expect(resolveImageUrl('/og.png', 'https://example.com/a/b')).toBe(
			'https://example.com/og.png'
		);
		expect(
			resolveImageUrl(`https://example.com/${'a'.repeat(3_000)}`, 'https://example.com/')
		).toBeNull();
	});
});
