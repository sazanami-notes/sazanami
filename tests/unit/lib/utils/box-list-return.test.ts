import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	BOX_LIST_PATH,
	getBoxListReturnUrl,
	normalizeBoxListQuery,
	rememberBoxListQuery
} from '$lib/utils/box-list-return';

function installLocalStorage(initial: Record<string, string> = {}) {
	const store = new Map<string, string>(Object.entries(initial));
	const mock = {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => {
			store.set(key, value);
		},
		removeItem: (key: string) => {
			store.delete(key);
		}
	};
	vi.stubGlobal('localStorage', mock);
	return store;
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('box-list-return', () => {
	it('一覧のクエリを覚えて、戻り先URLに付けて返す', () => {
		installLocalStorage();
		rememberBoxListQuery('http://localhost/home/box?sort=updatedAt_asc&vis=public');
		expect(getBoxListReturnUrl()).toBe('/home/box?sort=updatedAt_asc&vis=public');
	});

	it('クエリが無い一覧なら素の /home/box', () => {
		installLocalStorage();
		rememberBoxListQuery('http://localhost/home/box');
		expect(getBoxListReturnUrl()).toBe(BOX_LIST_PATH);
	});

	it('一覧以外のURLでは覚えている値を上書きしない', () => {
		installLocalStorage();
		rememberBoxListQuery('http://localhost/home/box?sort=updatedAt_asc');
		rememberBoxListQuery('http://localhost/home/note/abc');
		expect(getBoxListReturnUrl()).toBe('/home/box?sort=updatedAt_asc');
	});

	it('タグ複数（tag=a&tag=b）も保つ', () => {
		installLocalStorage();
		rememberBoxListQuery('http://localhost/home/box?tag=a&tag=b&sort=title_asc');
		const returned = new URL(getBoxListReturnUrl(), 'http://localhost');
		expect(returned.pathname).toBe(BOX_LIST_PATH);
		expect(returned.searchParams.getAll('tag')).toEqual(['a', 'b']);
		expect(returned.searchParams.get('sort')).toBe('title_asc');
	});

	it('一覧用でないパラメータ・改行入りは落とす', () => {
		installLocalStorage();
		rememberBoxListQuery('http://localhost/home/box?sort=updatedAt_asc&evil=1&x=a%0D%0Ab');
		expect(getBoxListReturnUrl()).toBe('/home/box?sort=updatedAt_asc');
		expect(normalizeBoxListQuery('?vis=public&other=z')).toBe('?vis=public');
	});

	it('localStorageが壊れた値でも既定に丸める', () => {
		installLocalStorage({ 'sazanami:box-list-query': '?foo=bar' });
		expect(getBoxListReturnUrl()).toBe(BOX_LIST_PATH);
	});

	it('localStorageが無い環境（SSR）でもメモリ保持で動く', () => {
		vi.stubGlobal('localStorage', undefined);
		expect(() =>
			rememberBoxListQuery('http://localhost/home/box?sort=updatedAt_asc')
		).not.toThrow();
		expect(getBoxListReturnUrl()).toBe('/home/box?sort=updatedAt_asc');
	});
});
