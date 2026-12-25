// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import type { Component } from 'svelte';
import PublicNotePage from '../../../src/routes/p/[id]/+page.svelte';

const Page = PublicNotePage as unknown as Component<{ data: Record<string, unknown> }>;

type Card = {
	id: string;
	title: string;
	excerpt: string;
	updatedAt: string;
	authorName: string;
	authorUsername: string | null;
};

function card(id: string, title: string, authorName: string, authorUsername: string | null): Card {
	return {
		id,
		title,
		excerpt: `${title}の抜粋`,
		updatedAt: '2026-01-01T00:00:00.000Z',
		authorName,
		authorUsername
	};
}

function renderPage(related: {
	linked?: Card[];
	backlinks?: Card[];
	twoHop?: Card[];
	sameAuthor?: Card[];
	otherAuthors?: Card[];
}) {
	return render(Page, {
		props: {
			data: {
				note: {
					id: 'note-1',
					title: '公開ノート',
					content: '本文です。',
					updatedAt: new Date('2026-01-01T00:00:00Z')
				},
				author: {
					id: 'user-1',
					name: 'みずき',
					username: 'mizuki',
					image: null,
					bio: null
				},
				excerpt: '本文です。',
				wikiLinks: {},
				related: {
					linked: [],
					backlinks: [],
					twoHop: [],
					sameAuthor: [],
					otherAuthors: [],
					...related
				},
				ogp: {
					type: 'article',
					siteName: 'Sazanami',
					title: '公開ノート',
					description: '本文です。',
					url: 'https://sazanami.example/p/note-1',
					image: 'https://sazanami.example/ogp-default.png',
					imageAlt: '公開ノート',
					twitterCard: 'summary',
					hasImage: false
				}
			}
		}
	}).body;
}

describe('公開ノートページ /p/[id] の被リンク・2ホップリンク描画', () => {
	it('被リンクと2ホップリンクのセクションを著者付きのカードで描画する', () => {
		const body = renderPage({
			linked: [card('note-linked', 'リンク先', 'みずき', 'mizuki')],
			backlinks: [card('note-backlink', '引用元のノート', '別の人', 'other')],
			twoHop: [card('note-twohop', '2ホップ先のノート', 'みずき', 'mizuki')]
		});

		expect(body).toContain('被リンク');
		expect(body).toContain('2ホップリンク');
		expect(body).toContain('href="/p/note-backlink"');
		expect(body).toContain('href="/p/note-twohop"');
		expect(body).toContain('引用元のノート');
		expect(body).toContain('2ホップ先のノート');
		// 被リンク・2ホップは他ユーザーの可能性があるので著者を出す
		expect(body).toContain('@other');
		expect(body).toContain('@mizuki');
		// linked の見出しも従来どおり
		expect(body).toContain('このノートからのリンク');
	});

	it('空のセクションは見出しごと出さない（非公開ノートの存在を漏らさない）', () => {
		const body = renderPage({
			linked: [card('note-linked', 'リンク先', 'みずき', 'mizuki')]
		});

		expect(body).toContain('このノートからのリンク');
		expect(body).not.toContain('被リンク');
		expect(body).not.toContain('2ホップリンク');
	});
});
