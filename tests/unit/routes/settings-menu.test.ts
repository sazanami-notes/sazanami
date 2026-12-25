import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { createRawSnippet } from 'svelte';
import { readable } from 'svelte/store';

const pageState = vi.hoisted(() => ({
	pathname: '/home'
}));

vi.mock('$app/stores', () => ({
	page: readable({
		get url() {
			return new URL(`https://sazanami.test${pageState.pathname}`);
		},
		params: {},
		data: {},
		status: 200,
		error: null,
		form: null,
		route: { id: null }
	})
}));
vi.mock('$app/state', () => ({
	page: {
		get data() {
			return {};
		}
	}
}));
vi.mock('$app/navigation', () => ({
	invalidateAll: vi.fn(),
	goto: vi.fn()
}));
vi.mock('$app/environment', () => ({
	browser: false,
	dev: false,
	building: false,
	version: ''
}));
vi.mock('$lib/auth-client', () => ({
	authClient: { signOut: vi.fn() }
}));

import AppLayout from '../../../src/routes/(app)/+layout.svelte';
import SettingsLayout from '../../../src/routes/(app)/settings/+layout.svelte';

const children = createRawSnippet(() => ({
	render: () => '<p>本文</p>'
}));

const data = {
	user: { id: 'user-1', name: 'みずき', email: 'mizuki@example.com', image: null },
	session: { id: 'session-1' },
	settings: null
};

function renderApp(pathname: string) {
	pageState.pathname = pathname;
	return render(AppLayout as never, {
		props: { data, children } as never
	}).body;
}

function renderSettings(pathname = '/settings/account') {
	pageState.pathname = pathname;
	return render(SettingsLayout as never, { props: {} }).body;
}

describe('設定メニュー（サイドバー/ドロワー）', () => {
	it('アカウント設定・外観設定などの個別項目をやめ、「設定」1項目にまとめる', () => {
		const html = renderApp('/home');

		expect(html).toContain('href="/settings/account"');
		expect(html).toContain('>設定<');
		// 以前の個別メニュー（と設定タブと重複するインポート/フィードバック）は出さない
		expect(html).not.toContain('href="/settings/appearance"');
		expect(html).not.toContain('href="/settings/import"');
		expect(html).not.toContain('href="/settings/feedback"');
		expect(html).not.toContain('アカウント設定');
		expect(html).not.toContain('外観設定');
	});

	it('/settings 配下のどのタブでも「設定」がメニューでアクティブになる', () => {
		for (const path of ['/settings/account', '/settings/appearance', '/settings/export']) {
			const html = renderApp(path);
			const settingsLink = html.match(/<a[^>]*href="\/settings\/account"[^>]*>/)?.[0] ?? '';
			expect(settingsLink, path).toContain('menu-active');
		}

		const homeHtml = renderApp('/home');
		const settingsLink = homeHtml.match(/<a[^>]*href="\/settings\/account"[^>]*>/)?.[0] ?? '';
		expect(settingsLink).not.toContain('menu-active');
	});

	it('サイドバーの言語切替は「Lang」ボタン（言語切替ページへのリンク）に置き換わっている', () => {
		const html = renderApp('/home');

		expect(html).toContain('href="/settings/language"');
		expect(html).toContain('data-testid="lang-link"');
		expect(html).toContain('>Lang</span>');
		// 旧: サイドバーの日本語/English 切り替えボタンは出さない
		expect(html).not.toContain('data-testid="locale-switcher"');
		expect(html).not.toContain('title="English"');
	});
});

describe('設定ページのタブ', () => {
	it('アカウント・外観を含む設定タブをすべて出す（インポート・エクスポートは1タブに統合）', () => {
		const html = renderSettings();

		for (const href of [
			'/settings/account',
			'/settings/appearance',
			'/settings/language',
			'/settings/webhooks',
			'/settings/import',
			'/settings/feedback'
		]) {
			expect(html).toContain(`href="${href}"`);
		}
		// インポートとエクスポートは /settings/import の1タブ・1ページに統合した
		expect(html).not.toContain('href="/settings/export"');
		expect(html).toContain('インポート・エクスポート');
		expect(html).toContain('アカウント');
		expect(html).toContain('外観');
		expect(html).toContain('言語');
	});

	it('統合ページ /settings/import で「インポート・エクスポート」タブがアクティブになる', () => {
		const html = renderSettings('/settings/import');
		const tab = html.match(/<a[^>]*href="\/settings\/import"[^>]*>/)?.[0] ?? '';
		expect(tab).toContain('border-primary');
	});
});
