// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import type { Component } from 'svelte';
import PublicNotePage from '../../../src/routes/p/[id]/+page.svelte';

const Page = PublicNotePage as unknown as Component<{ data: Record<string, unknown> }>;

function renderPage(content: string, wikiLinks: Record<string, string>) {
	return render(Page, {
		props: {
			data: {
				note: {
					id: 'note-1',
					title: 'WikiLinkのノート',
					content,
					updatedAt: new Date('2026-01-01T00:00:00Z')
				},
				author: {
					id: 'user-1',
					name: 'みずき',
					username: 'mizuki',
					image: null
				},
				wikiLinks,
				related: {
					linked: [],
					backlinks: [],
					twoHop: [],
					sameAuthor: [],
					otherAuthors: []
				},
				ogp: {
					type: 'article',
					siteName: 'Sazanami',
					title: 'WikiLinkのノート | Sazanami',
					description: '説明',
					url: 'https://sazanami.example/p/note-1',
					image: 'https://sazanami.example/ogp-default.png',
					imageAlt: 'WikiLinkのノート',
					twitterCard: 'summary',
					hasImage: false
				}
			}
		}
	}).body;
}

describe('公開ノートページ /p/[id] のWikiLink描画', () => {
	it('公開ノートへの [[x]] は /p/<id> へのリンクになり、|表示名 も使える', () => {
		const body = renderPage('[[公開メモ]] と [[公開メモ|別名表示]]', { 公開メモ: 'note-public-1' });

		expect(body).toContain('href="/p/note-public-1"');
		expect(body).toContain('class="wiki-link"');
		expect(body).toContain('data-wiki-link="resolved"');
		expect(body).toContain('>公開メモ</a>');
		expect(body).toContain('>別名表示</a>');
		// 公開ページからアプリ内ルートには飛ばさない
		expect(body).not.toContain('/home/note/');
	});

	it('非公開・存在しないリンクはカッコを外したテキストで表示する', () => {
		const body = renderPage(
			'[[公開メモ]] と [[非公開メモ]] と [[存在しないメモ]] と [[非公開メモ|秘密の別名]]',
			{ 公開メモ: 'note-public-1' }
		);

		// `[[` `]]` を生のまま出さない
		expect(body).not.toContain('[[');
		expect(body).not.toContain(']]');
		expect(body).toContain('非公開メモ');
		expect(body).toContain('存在しないメモ');
		expect(body).toContain('秘密の別名');
		// 非公開リンクをリンク化しない・壊れたリンクのスタイルも出さない
		expect(body).not.toContain('/p/note-private');
		expect(body).not.toContain('wiki-link-unresolved');
		// 解決済みなのは公開メモだけ
		expect(body).toContain('href="/p/note-public-1"');
	});

	it('Tiptap由来のHTML本文でも同様にWikiLinkを解決する', () => {
		const body = renderPage('<p>[[公開メモ]] と [[非公開メモ]]</p>', { 公開メモ: 'note-public-1' });

		expect(body).toContain('href="/p/note-public-1"');
		expect(body).not.toContain('[[');
		expect(body).not.toContain(']]');
		expect(body).toContain('非公開メモ');
	});
});
