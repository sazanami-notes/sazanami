import { describe, it, expect, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';

// 未ログイン（セッションなし）を再現する。
vi.mock('$lib/server/auth-session', () => ({
	getSessionCached: vi.fn(async () => null)
}));

import { load } from '../../src/routes/+layout.server';

type LoadEvent = Parameters<typeof load>[0];

function run(pathname: string) {
	const url = new URL(pathname, 'http://localhost');
	return load({ request: new Request(url), url } as LoadEvent);
}

async function expectRedirect(pathname: string, location: string) {
	try {
		await run(pathname);
	} catch (err) {
		if (!isRedirect(err)) throw err;
		expect(err.location).toBe(location);
		return;
	}
	throw new Error(`${pathname} は ${location} へリダイレクトされるはず`);
}

/**
 * ルートレイアウトの未ログイン時のアクセス制御。
 * /[username] は読者向け公開ページなので未ログインでも開ける必要がある。
 */
describe('未ログイン時のルートアクセス制御', () => {
	it('プロフィール /[username] は未ログインでも開ける', async () => {
		await expect(run('/mizuki')).resolves.toMatchObject({ session: null });
	});

	it('/editor のようなユーザー名も /edit 扱いで弾かない', async () => {
		await expect(run('/editor')).resolves.toMatchObject({ session: null });
	});

	it('公開ノート /p/[id] は未ログインでも開ける', async () => {
		await expect(run('/p/note-1')).resolves.toMatchObject({ session: null });
	});

	it('ユーザー探索 /explore は未ログインでも開ける', async () => {
		await expect(run('/explore')).resolves.toMatchObject({ session: null });
	});

	it('プロフィール編集 /[username]/edit はログインへ飛ばす', async () => {
		await expectRedirect('/mizuki/edit', '/login');
	});

	it('アプリ本体 /home はログインへ飛ばす', async () => {
		await expectRedirect('/home', '/login');
	});
});
