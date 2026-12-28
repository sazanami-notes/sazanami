import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';

vi.mock('$app/state', () => ({
	page: {
		url: new URL('https://sazanami.test/'),
		data: { locale: 'ja' }
	}
}));

import LandingPage from '../../../src/routes/(standalone)/+page.svelte';

function ssr() {
	const rendered = render(LandingPage as never, { props: { data: {} } as never });
	return `${rendered.head}${rendered.body}`;
}

describe('ランディングページ /', () => {
	it('メインアイコンを使う（仮アイコンにしない）', () => {
		const html = ssr();

		expect(html).toContain('src="/sazanami-icon-H185-dark-192x192.png"');
	});

	it('リンクが強いNotionライクなメモアプリとして訴求する', () => {
		const html = ssr();

		expect(html).toContain('リンクでつながる');
		expect(html).toContain('Notionライク');
		expect(html).toContain('Wikiリンク');
		expect(html).toContain('バックリンク');
		expect(html).toContain('タグ');
		expect(html).toContain('検索');
	});

	it('Markdownで書けることを主な訴求にしない', () => {
		const html = ssr();

		expect(html).not.toContain('Markdown');
	});

	it('OGPは既定画像（メインアイコンで作り直した ogp-default.png）を指す', () => {
		const html = ssr();

		expect(html).toContain('property="og:image" content="https://sazanami.test/ogp-default.png"');
		expect(html).toContain(
			'<title>Sazanami | リンクでつながる、シンプルなNotionライクメモアプリ</title>'
		);
	});
});
