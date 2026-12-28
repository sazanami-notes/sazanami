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

const baseData = {
	user: { id: 'user-1', name: 'みずき', email: 'mizuki@example.com', image: null },
	session: { id: 'session-1' },
	settings: null,
	sidebar: {
		today: '2026-12-26',
		dailyCounts: { '2026-12-26': 2 },
		streak: { count: 4, loggedInToday: true }
	}
};

function renderApp(data: Record<string, unknown>, pathname = '/home'): string {
	pageState.pathname = pathname;
	return render(AppLayout as never, {
		props: { data, children } as never
	}).body;
}

describe('アプリレイアウトの右サイドバー', () => {
	it('広いデスクトップ（xl以上）でだけ出る3カラム目として描画する', () => {
		const html = renderApp(baseData);

		expect(html).toContain('data-testid="right-sidebar"');
		// 狭い画面では非表示・xl以上でflex表示
		const aside = html.match(/<aside[^>]*data-testid="right-sidebar"[^>]*>/)?.[0] ?? '';
		expect(aside).toContain('hidden');
		expect(aside).toContain('xl:flex');
		expect(aside).toContain('w-56');
		expect(aside).toContain('2xl:w-64');
		// 中央カラムは今までどおり max-w-3xl
		expect(html).toContain('lg:max-w-3xl');
		// ウィジェットの中身
		expect(html).toContain('連続ログイン');
		expect(html).toContain('4日');
		expect(html).toContain('直近120日: 2件');
		expect(html).toContain('data-testid="clock-time"');
	});

	it('サイドバーのデータが無ければ描画しない（未ログイン・データ無し）', () => {
		expect(renderApp({ ...baseData, sidebar: null })).not.toContain('data-testid="right-sidebar"');
		expect(renderApp({ ...baseData, user: null, sidebar: null })).not.toContain(
			'data-testid="right-sidebar"'
		);
	});

	it('activityページではページのactivityデータから右サイドバーを組み立てる（重複取得なし）', () => {
		pageState.data = {
			activity: {
				today: '2026-12-26',
				dailyCounts: { '2026-12-26': 1 },
				streak: { count: 2, loggedInToday: false }
			}
		};
		const html = renderApp({ ...baseData, sidebar: null }, '/home/activity');

		expect(html).toContain('data-testid="right-sidebar"');
		expect(html).toContain('2日');
		expect(html).toContain('今日は未ログイン（前日までの連続日数）');
		expect(html).toContain('直近120日: 1件');

		pageState.data = {};
	});
});
