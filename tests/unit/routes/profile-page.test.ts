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
		updatedAt: new Date('2026-02-01T00:00:00Z'),
		excerpt: '公開ノートの抜粋'
	},
	{
		id: 'note-2',
		title: '非公開ノート',
		isPublic: false,
		updatedAt: new Date('2026-02-02T00:00:00Z'),
		excerpt: '非公開ノートの抜粋'
	}
];

function ssr(data: Record<string, unknown>) {
	return render(Page, { props: { data: { profile, isOwner: false, notes, ...data } } }).body;
}

describe('プロフィールページ /[username]', () => {
	it('モバイル2列 / PC3列のカードグリッドを維持する', () => {
		const html = ssr({});

		expect(html).toContain('grid-cols-2');
		expect(html).toContain('md:grid-cols-3');
	});

	it('公開ノートは /p/ へ、本人の非公開ノートは /home/note/ へリンクする', () => {
		const html = ssr({ isOwner: true });

		expect(html).toContain('href="/p/note-1"');
		expect(html).toContain('href="/home/note/note-2"');
	});

	it('訪問者にはプロフィール編集リンクを出さない', () => {
		expect(ssr({})).not.toContain('プロフィールを編集');
	});

	it('本人にはプロフィール編集リンクを出す', () => {
		const html = ssr({ isOwner: true });

		expect(html).toContain('プロフィールを編集');
		expect(html).toContain('href="/mizuki/edit"');
	});

	it('アプリ共通シェル（サイドバー/FAB）は含まない', () => {
		const html = ssr({});

		expect(html).not.toContain('drawer');
		expect(html).not.toContain('Create Note');
	});
});
