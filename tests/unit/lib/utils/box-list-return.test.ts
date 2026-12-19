import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	BOX_LIST_PATH,
	getBoxListReturnUrl,
	rememberBoxListQuery
} from '$lib/utils/box-list-return';

function installSessionStorage(initial: Record<string, string> = {}) {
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
	vi.stubGlobal('sessionStorage', mock);
	return store;
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('box-list-return', () => {
	it('一覧のクエリを覚えて、戻り先URLに付けて返す', () => {
		installSessionStorage();
		rememberBoxListQuery('http://localhost/home/box?sort=updatedAt_asc&vis=public');
		expect(getBoxListReturnUrl()).toBe('/home/box?sort=updatedAt_asc&vis=public');
	});

	it('クエリが無い一覧なら素の /home/box', () => {
		installSessionStorage();
		rememberBoxListQuery('http://localhost/home/box');
		expect(getBoxListReturnUrl()).toBe(BOX_LIST_PATH);
	});

	it('一覧以外のURLでは覚えている値を上書きしない', () => {
		installSessionStorage();
		rememberBoxListQuery('http://localhost/home/box?sort=updatedAt_asc');
		rememberBoxListQuery('http://localhost/home/note/abc');
		expect(getBoxListReturnUrl()).toBe('/home/box?sort=updatedAt_asc');
	});

	it('保存が無ければ /home/box', () => {
		installSessionStorage();
		expect(getBoxListReturnUrl()).toBe(BOX_LIST_PATH);
	});

	it('壊れた値（改行入り・?で始まらない）は無視する', () => {
		installSessionStorage({ 'sazanami:box-list-query': '?sort=updatedAt_asc\r\nX: y' });
		expect(getBoxListReturnUrl()).toBe(BOX_LIST_PATH);
		installSessionStorage({ 'sazanami:box-list-query': 'sort=updatedAt_asc' });
		expect(getBoxListReturnUrl()).toBe(BOX_LIST_PATH);
	});

	it('sessionStorageが無い環境（SSR）でも既定値を返す', () => {
		vi.stubGlobal('sessionStorage', undefined);
		expect(() => rememberBoxListQuery('http://localhost/home/box?sort=x')).not.toThrow();
		expect(getBoxListReturnUrl()).toBe(BOX_LIST_PATH);
	});
});
