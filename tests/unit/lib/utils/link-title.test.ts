import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clearLinkTitleCache, fetchLinkTitle, normalizeLinkTitle } from '$lib/utils/link-title';

const stubApi = (response: Partial<Response> | Error) => {
	const fetchMock = vi.fn(() =>
		response instanceof Error ? Promise.reject(response) : Promise.resolve(response)
	);
	vi.stubGlobal('fetch', fetchMock);
	return fetchMock;
};

const okJson = (body: unknown) =>
	({ ok: true, json: () => Promise.resolve(body) }) as unknown as Response;

beforeEach(() => {
	clearLinkTitleCache();
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('normalizeLinkTitle', () => {
	it('空白を正規化して前後の空白を落とす', () => {
		expect(normalizeLinkTitle('  A \n\t B  ')).toBe('A B');
	});

	it('文字列以外・空文字はnull', () => {
		expect(normalizeLinkTitle(undefined)).toBeNull();
		expect(normalizeLinkTitle(123)).toBeNull();
		expect(normalizeLinkTitle('   ')).toBeNull();
	});

	it('200文字（コードポイント単位）に切り詰める', () => {
		expect(Array.from(normalizeLinkTitle('あ'.repeat(250)) ?? '')).toHaveLength(200);
	});
});

describe('fetchLinkTitle', () => {
	it('APIのタイトルを返す', async () => {
		const fetchMock = stubApi(okJson({ ok: true, title: 'ページ <タイトル>' }));

		await expect(fetchLinkTitle('https://example.com/a')).resolves.toBe('ページ <タイトル>');
		expect(fetchMock).toHaveBeenCalledWith('/api/link-title?url=https%3A%2F%2Fexample.com%2Fa');
	});

	it('APIが失敗（ok:false）ならnull', async () => {
		stubApi(okJson({ ok: false, title: null }));
		await expect(fetchLinkTitle('https://example.com/')).resolves.toBeNull();
	});

	it('HTTPエラーならnull', async () => {
		stubApi({ ok: false } as Response);
		await expect(fetchLinkTitle('https://example.com/')).resolves.toBeNull();
	});

	it('ネットワーク例外でもthrowせずnull', async () => {
		stubApi(new Error('offline'));
		await expect(fetchLinkTitle('https://example.com/')).resolves.toBeNull();
	});

	it('同じURLはキャッシュして2回目はfetchしない', async () => {
		const fetchMock = stubApi(okJson({ ok: true, title: 'キャッシュ済み' }));

		await expect(fetchLinkTitle('https://example.com/cache')).resolves.toBe('キャッシュ済み');
		await expect(fetchLinkTitle('https://example.com/cache')).resolves.toBe('キャッシュ済み');

		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it('取得できなかった結果もキャッシュする（失敗URLを連打しない）', async () => {
		const fetchMock = stubApi(okJson({ ok: false, title: null }));

		await fetchLinkTitle('https://example.com/none');
		await fetchLinkTitle('https://example.com/none');

		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it('同時に同じURLを要求してもfetchは1回（in-flight共有）', async () => {
		const fetchMock = stubApi(okJson({ ok: true, title: '同時' }));

		const [first, second] = await Promise.all([
			fetchLinkTitle('https://example.com/same'),
			fetchLinkTitle('https://example.com/same')
		]);

		expect(first).toBe('同時');
		expect(second).toBe('同時');
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it('URLごとに別エントリとしてキャッシュする', async () => {
		const fetchMock = stubApi(okJson({ ok: true, title: 'T' }));

		await fetchLinkTitle('https://example.com/1');
		await fetchLinkTitle('https://example.com/2');

		expect(fetchMock).toHaveBeenCalledTimes(2);
	});
});
