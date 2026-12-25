import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import type { Component } from 'svelte';
// ルートコンポーネントを直接 SSR して、読者に届く HTML を検証する。
import ProfilePage from '../../../src/routes/(reader)/[username]/+page.svelte';

// ページの PageData は親レイアウト（root）の data も含むため、
// テストでは表示に必要な項目だけを持つ緩い型で渡す。
const Page = ProfilePage as unknown as Component<{ data: Record<string, unknown> }>;

const profile = {
	id: 'user-1',
	name: 'みずき',
	username: 'mizuki',
	image: null,
	createdAt: new Date('2026-01-01T00:00:00Z'),
	bio: 'ノートを書いています'
};

const notes = [
	{
		id: 'note-1',
		title: '公開ノート',
		isPublic: true,
		isPinned: true,
		updatedAt: new Date('2026-02-01T00:00:00Z'),
		excerpt: '公開ノートの抜粋'
	},
	{
		id: 'note-2',
		title: 'もう一つの公開ノート',
		isPublic: true,
		isPinned: false,
		updatedAt: new Date('2026-02-02T00:00:00Z'),
		excerpt: 'もう一つの公開ノートの抜粋'
	}
];

const ogp = {
	type: 'profile',
	siteName: 'Sazanami',
	title: 'みずき | Sazanami',
	description: 'ノートを書いています',
	url: 'https://sazanami.example/mizuki',
	image: 'https://sazanami.example/ogp-default.png',
	imageAlt: 'みずき',
	twitterCard: 'summary',
	imageWidth: 1200,
	imageHeight: 630
};

function renderPage(data: Record<string, unknown>) {
	return render(Page, { props: { data: { profile, isOwner: false, notes, ogp, ...data } } });
}

function ssr(data: Record<string, unknown>) {
	return renderPage(data).body;
}

describe('プロフィールページ /[username]', () => {
	it('モバイル2列 / PC3列のカードグリッドを維持する', () => {
		const html = ssr({});

		expect(html).toContain('grid-cols-2');
		expect(html).toContain('md:grid-cols-3');
	});

	it('カードは公開ノート /p/<id> へリンクする', () => {
		const html = ssr({ isOwner: true });

		expect(html).toContain('href="/p/note-1"');
		expect(html).toContain('href="/p/note-2"');
		expect(html).not.toContain('/home/note/');
	});

	it('ピン留めされたカードにはピンバッジを出す', () => {
		const html = ssr({});

		// 1件だけピン留めしているのでバッジも1つ
		expect(html.match(/title="ピン留め中"/g)).toHaveLength(1);
		expect(html).toContain('pr-6');
	});

	it('所有者でも見出しは「公開ノート」にする（全メモを出していると誤解させない）', () => {
		const html = ssr({ isOwner: true });

		expect(html).toContain('公開ノート');
		expect(html).not.toContain('あなたのノート');
	});

	it('訪問者にはプロフィール編集リンクを出さない', () => {
		expect(ssr({})).not.toContain('プロフィールを編集');
	});

	it('本人にはプロフィール編集リンクを出す', () => {
		const html = ssr({ isOwner: true });

		expect(html).toContain('プロフィールを編集');
		expect(html).toContain('href="/mizuki/edit"');
	});

	it('SNSカード用のOGPメタをheadに出す（og:type=profile / 既定画像）', () => {
		const head = renderPage({}).head;

		expect(head).toContain('property="og:type" content="profile"');
		expect(head).toContain('property="og:title" content="みずき | Sazanami"');
		expect(head).toContain('property="og:description" content="ノートを書いています"');
		expect(head).toContain('property="og:url" content="https://sazanami.example/mizuki"');
		expect(head).toContain(
			'property="og:image" content="https://sazanami.example/ogp-default.png"'
		);
		expect(head).toContain('property="og:site_name" content="Sazanami"');
		expect(head).toContain('name="twitter:card" content="summary"');
	});

	it('アプリ共通シェル（サイドバー/FAB）は含まない', () => {
		const html = ssr({});

		expect(html).not.toContain('drawer');
		expect(html).not.toContain('Create Note');
	});

	it('公開ノートがある時は並び替えUIを出し、?sort= の選択を反映する', () => {
		const html = ssr({ sort: 'updatedAt_desc' });

		expect(html).toContain('id="sort-select"');
		expect(html).toContain('並び替え');
		expect(html).toContain('<option value="updatedAt_desc" selected');

		const sorted = ssr({ sort: 'title_asc' });
		expect(sorted).toContain('<option value="title_asc" selected');
	});

	it('公開ノートが0件の時は並び替えUIを出さない', () => {
		const html = ssr({ notes: [], sort: 'updatedAt_desc' });

		expect(html).not.toContain('id="sort-select"');
	});
});
