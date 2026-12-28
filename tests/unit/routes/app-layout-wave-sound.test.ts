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
	sidebar: null
};

function renderApp(data: Record<string, unknown> = baseData): string {
	pageState.pathname = '/home';
	return render(AppLayout as never, {
		props: { data, children } as never
	}).body;
}

describe('アプリレイアウトの Wave Sound', () => {
	it('音源の選択と音量スライダーをサイドバーに描画する', () => {
		const html = renderApp();

		expect(html).toContain('data-testid="wave-sound-controls"');
		expect(html).toContain('data-testid="wave-sound-toggle"');
		expect(html).toContain('data-testid="wave-sound-select"');

		// 4音源の選択肢（既定ロケール=ja）
		const select =
			html.match(/<select[^>]*data-testid="wave-sound-select"[^>]*>[\s\S]*?<\/select>/)?.[0] ?? '';
		expect(select).toContain('value="wave"');
		expect(select).toContain('value="rain"');
		expect(select).toContain('value="fire"');
		expect(select).toContain('value="wind"');
		for (const label of ['波', '雨', '焚き火', '風']) {
			expect(select).toContain(`>${label}</option>`);
		}

		// 音量スライダーは 0〜100（既定は100%）
		const range = html.match(/<input[^>]*data-testid="wave-sound-volume"[^>]*>/)?.[0] ?? '';
		expect(range).toContain('type="range"');
		expect(range).toContain('min="0"');
		expect(range).toContain('max="100"');
		expect(range).toContain('value="100"');
		expect(html).toContain('data-testid="wave-sound-volume-value"');
		expect(html).toContain('100%');
	});

	it('audio は既存の sazanami-loop.mp3 を既定の音源として loop 再生する', () => {
		const html = renderApp();
		const audio = html.match(/<audio[^>]*>/)?.[0] ?? '';
		expect(audio).toContain('src="/sazanami-loop.mp3"');
		expect(audio).toContain('loop');
	});

	it('折りたたみ時用のアイコンボタンと設定モーダルを描画する', () => {
		const html = renderApp();
		expect(html).toContain('data-testid="wave-sound-open"');
		expect(html).toContain('aria-label="Wave Soundの設定"');
		// モーダル側のコントロールは id 接頭辞を分けて重複しない
		expect(html).toContain('id="sidebar-wave-sound-enabled"');
		expect(html).toContain('id="dialog-wave-sound-enabled"');
		expect(html).toContain('id="dialog-wave-sound-volume"');
	});
});
