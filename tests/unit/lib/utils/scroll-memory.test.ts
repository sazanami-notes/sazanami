import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	forgetScrollPosition,
	getRememberedScrollPosition,
	rememberScrollPosition
} from '$lib/utils/scroll-memory';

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

describe('scroll-memory', () => {
	it('URLごとにスクロール位置を覚えて返す', () => {
		installSessionStorage();
		rememberScrollPosition('/home/search?q=foo', 320.4);
		rememberScrollPosition('/home/search?q=bar', 120);
		expect(getRememberedScrollPosition('/home/search?q=foo')).toBe(320);
		expect(getRememberedScrollPosition('/home/search?q=bar')).toBe(120);
		expect(getRememberedScrollPosition('/home/search?q=baz')).toBeNull();
	});

	it('0以下（先頭）を覚え直すと古い位置は消える', () => {
		installSessionStorage();
		rememberScrollPosition('/home/search?q=foo', 500);
		expect(getRememberedScrollPosition('/home/search?q=foo')).toBe(500);
		rememberScrollPosition('/home/search?q=foo', 0);
		expect(getRememberedScrollPosition('/home/search?q=foo')).toBeNull();
	});

	it('forgetで記憶を消す', () => {
		installSessionStorage();
		rememberScrollPosition('/home/search?q=foo', 500);
		forgetScrollPosition('/home/search?q=foo');
		expect(getRememberedScrollPosition('/home/search?q=foo')).toBeNull();
	});

	it('sessionStorageが壊れた値ならメモリの値も無ければ null', () => {
		installSessionStorage({ 'sazanami:scroll:/home/search?q=foo': 'not-a-number' });
		expect(getRememberedScrollPosition('/home/search?q=foo')).toBeNull();
	});

	it('sessionStorageが無い環境でもメモリ保持で動く（SSR等）', () => {
		vi.stubGlobal('sessionStorage', undefined);
		expect(() => rememberScrollPosition('/home/search?q=foo', 240)).not.toThrow();
		expect(getRememberedScrollPosition('/home/search?q=foo')).toBe(240);
		expect(() => forgetScrollPosition('/home/search?q=foo')).not.toThrow();
		expect(getRememberedScrollPosition('/home/search?q=foo')).toBeNull();
	});
});
