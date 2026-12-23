import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import type { Component } from 'svelte';
// ルートコンポーネントを直接 SSR して、読者に届く HTML を検証する。
import AboutPage from '../../../src/routes/(standalone)/about/+page.svelte';

const Page = AboutPage as unknown as Component<{ data: Record<string, unknown> }>;

function ssr() {
	return render(Page, { props: { data: {} } });
}

describe('Sazanamiについてページ /about', () => {
	it('Sazanamiの説明と見出しを出す', () => {
		const html = ssr().body;

		expect(html).toContain('Sazanamiについて');
		expect(html).toContain('Sazanamiとは');
		expect(html).toContain('Markdownで書けるScrapbox');
	});

	it('GitLab のソース・Issue 一覧・新規 Issue へのリンクを出す', () => {
		const html = ssr().body;

		expect(html).toContain('href="https://gitlab.com/sazanami-notes/sazanami"');
		expect(html).toContain('href="https://gitlab.com/sazanami-notes/sazanami/-/issues"');
		expect(html).toContain('href="https://gitlab.com/sazanami-notes/sazanami/-/issues/new"');
		// 外部リンクは新しいタブで開く
		expect(html).toContain('rel="noopener noreferrer"');
	});

	it('利用規約・プライバシーの導線とログインへの戻り導線を出す', () => {
		const html = ssr().body;

		expect(html).toContain('利用規約・プライバシー');
		expect(html).toContain('href="/login"');
		expect(html).toContain('href="/"');
		// アプリ共通シェル（サイドバー/ドロワー）は出さない（LPと同じ単独レイアウト）
		expect(html).not.toContain('drawer');
		expect(html).not.toContain('main-menu-drawer');
	});

	it('タイトルと説明のメタ情報を出す', () => {
		const { head } = ssr();

		expect(head).toContain('<title>Sazanamiについて - Sazanami</title>');
		expect(head).toContain('name="description"');
	});
});
