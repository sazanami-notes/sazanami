import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { createRawSnippet } from 'svelte';
import { readable } from 'svelte/store';

const pageState = vi.hoisted(() => ({
	pathname: '/home',
	data: {} as Record<string, unknown>
}));

vi.mock('$app/stores', () => ({
	page: readable({
		get url() {
			return new URL(`https://sazanami.test${pageState.pathname}`);
		},
		get data() {
			return pageState.data;
		},
		params: {},
		status: 200,
		error: null,
		form: null,
		route: { id: null }
	})
}));
vi.mock('$app/state', () => ({
	page: {
		get data() {
			return pageState.data;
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

const children = createRawSnippet(() => ({
	render: () => '<p>本文</p>'
}));

const settings = {
	themeMode: 'system',
	lightThemeId: 'sazanami-days',
	darkThemeId: 'sazanami-night',
	font: 'Noto Sans',
	blockHandleEnabled: true,
	broadcastMode: true
};

const baseData = {
	user: { id: 'user-1', name: 'みずき', email: 'mizuki@example.com', image: null },
	session: { id: 'session-1' },
	settings,
	sidebar: null
};

function renderApp(data: Record<string, unknown>, locale = 'ja'): string {
	pageState.pathname = '/home';
	pageState.data = { locale };
	return render(AppLayout as never, {
		props: { data, children } as never
	}).body;
}

describe('配信モードのバナー', () => {
	it('broadcastMode=true のとき画面上部に primary 色のバナーを出す', () => {
		const html = renderApp(baseData);

		expect(html).toContain('配信モード中');
		const banner = html.match(/<div[^>]*data-testid="broadcast-banner"[^>]*>/)?.[0] ?? '';
		expect(banner).toContain('bg-primary');
		expect(banner).toContain('text-primary-content');
		expect(banner).toContain('sticky');
		expect(banner).toContain('top-0');
		// ヘッダーより前に描画する（画面の一番上）
		expect(html.indexOf('data-testid="broadcast-banner"')).toBeGreaterThan(-1);
		expect(html.indexOf('data-testid="broadcast-banner"')).toBeLessThan(html.indexOf('navbar'));
	});

	it('broadcastMode=false のときは表示しない', () => {
		const html = renderApp({
			...baseData,
			settings: { ...settings, broadcastMode: false }
		});

		expect(html).not.toContain('data-testid="broadcast-banner"');
		expect(html).not.toContain('配信モード中');
	});

	it('settings が無いとき（未ログイン等）は表示しない', () => {
		const html = renderApp({ ...baseData, settings: null });

		expect(html).not.toContain('data-testid="broadcast-banner"');
	});

	it('ロケールに追従する', () => {
		const html = renderApp(baseData, 'en');

		expect(html).toContain('Streamer Mode On');
		expect(html).not.toContain('配信モード中');
	});
});
