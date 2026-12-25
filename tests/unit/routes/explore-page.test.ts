import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import type { Component } from 'svelte';
// ルートコンポーネントを直接 SSR して、読者に届く HTML を検証する。
import ExplorePage from '../../../src/routes/(reader)/explore/+page.svelte';

const Page = ExplorePage as unknown as Component<{ data: Record<string, unknown> }>;

const users = [
	{
		id: 'user-1',
		name: 'みずき',
		username: 'mizuki',
		image: null,
		bio: '自転車とコーヒーが好き',
		publicNoteCount: 12
	},
	{
		id: 'user-2',
		name: 'かえで',
		username: null,
		image: null,
		bio: '',
		publicNoteCount: 3
	}
];

function renderPage(data: Record<string, unknown> = {}) {
	return render(Page, {
		props: {
			data: {
				q: '',
				page: 1,
				pageSize: 24,
				total: users.length,
				totalPages: 1,
				hasPrev: false,
				hasNext: false,
				users,
				...data
			}
		}
	});
}

function ssr(data: Record<string, unknown> = {}) {
	return renderPage(data).body;
}

describe('ユーザー探索ページ /explore', () => {
	it('見出しとユーザーカード（名前・@username・bio・公開ノート数）を出す', () => {
		const html = ssr();

		expect(html).toContain('ユーザーを探す');
		expect(html).toContain('みずき');
		expect(html).toContain('@mizuki');
		expect(html).toContain('自転車とコーヒーが好き');
		expect(html).toContain('公開ノート 12件');
		expect(html).toContain('公開ノート 3件');
	});

	it('カードはプロフィール（/[username]）へリンクし、username が無ければ id を使う', () => {
		const html = ssr();

		expect(html).toContain('href="/mizuki"');
		expect(html).toContain('href="/user-2"');
		expect(html).toContain('@user-2');
	});

	it('検索フォームは GET /explore で q を送る', () => {
		const html = ssr({ q: 'みずき' });

		expect(html).toContain('action="/explore"');
		expect(html).toContain('name="q"');
		expect(html).toContain('value="みずき"');
		expect(html).toContain('「みずき」の検索結果: 2人');
		expect(html).toContain('href="/explore"');
	});

	it('検索結果が0件のときは検索向けの空メッセージを出す', () => {
		const html = ssr({ q: 'だれか', total: 0, users: [] });

		expect(html).toContain('一致するユーザーが見つかりませんでした。');
	});

	it('検索していない時で0件なら、まだユーザーがいない旨を出す', () => {
		const html = ssr({ total: 0, users: [] });

		expect(html).toContain('公開ノートを書いているユーザーはまだいません。');
	});

	it('ページ送りは検索語（q）を保ったリンクを出す', () => {
		const html = ssr({
			q: 'm',
			page: 2,
			totalPages: 3,
			hasPrev: true,
			hasNext: true
		});

		expect(html).toContain('href="/explore?q=m"');
		expect(html).toContain('href="/explore?q=m&amp;page=3"');
		expect(html).toContain('2 / 3ページ');
		expect(html).toContain('前へ');
		expect(html).toContain('次へ');
	});

	it('1ページに収まる時はページ送りを出さない', () => {
		const html = ssr();

		expect(html).not.toContain('ページ送り');
	});

	it('OGP/SNS向けのdescriptionメタを出す', () => {
		const head = renderPage().head;

		expect(head).toContain('ユーザーを探す | Sazanami');
		expect(head).toContain('name="description"');
	});
});
