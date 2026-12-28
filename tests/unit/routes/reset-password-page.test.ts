import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';

const pageState = vi.hoisted(() => ({
	search: '?token=reset-token-123'
}));

vi.mock('$app/state', () => ({
	page: {
		get url() {
			return new URL(`https://sazanami.test/reset-password${pageState.search}`);
		}
	}
}));
vi.mock('$app/navigation', () => ({
	goto: vi.fn()
}));
vi.mock('$app/environment', () => ({
	browser: false,
	dev: false,
	building: false,
	version: ''
}));
const resetPassword = vi.hoisted(() => vi.fn(async () => ({ error: null })));
vi.mock('$lib/auth-client', () => ({
	resetPassword
}));

import ResetPasswordPage from '../../../src/routes/(standalone)/reset-password/+page.svelte';

function ssr(signedIn: boolean, search = '?token=reset-token-123') {
	pageState.search = search;
	const rendered = render(ResetPasswordPage as never, {
		props: { data: { signedIn } } as never
	});
	return `${rendered.head}${rendered.body}`;
}

describe('パスワード再設定ページ /reset-password', () => {
	it('未ログインなら「戻る」は /login へのリンクになる', () => {
		const html = ssr(false);

		expect(html).toContain('href="/login"');
		expect(html).toContain('>戻る</a>');
		expect(html).not.toContain('href="/settings/account"');
	});

	it('ログイン済みなら「戻る」は /settings/account へのリンクになる', () => {
		const html = ssr(true);

		expect(html).toContain('href="/settings/account"');
		expect(html).toContain('>戻る</a>');
		expect(html).not.toContain('href="/login"');
	});

	it('パスワード表示切替のチェックボックスを出し、初期状態は両方の入力欄が password のまま', () => {
		const html = ssr(false);

		expect(html).toContain('id="showPassword"');
		expect(html).toContain('type="checkbox"');
		expect(html).toContain('パスワードを表示');
		// 初期状態（SSR）は非表示なので type="password"、type="text" は出ない
		expect(html).toMatch(/id="password"[^>]*type="password"|type="password"[^>]*id="password"/);
		expect(html).toMatch(
			/id="confirmPassword"[^>]*type="password"|type="password"[^>]*id="confirmPassword"/
		);
		expect(html).not.toContain('type="text"');
	});

	it('token が無くても「戻る」導線とエラー表示は出す', () => {
		const html = ssr(false, '');

		expect(html).toContain('href="/login"');
		expect(html).toContain('role="alert"');
		expect(html).not.toContain('id="showPassword"');
	});
});
