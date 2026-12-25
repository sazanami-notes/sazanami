import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// semanticSearch は DB（vector_top_k）を使うが、ここで検証したいのはクエリ埋め込みの入力形式と
// クエリキャッシュなので、DB は空を返すモックに差し替える。
vi.mock('$lib/server/db', () => ({
	db: {
		all: vi.fn(async () => []),
		run: vi.fn(),
		select: vi.fn()
	}
}));

import { EMBEDDING_DIM, EMBEDDINGS_URL } from '../../src/lib/server/embedding-text';
import {
	EMBEDDING_MODEL,
	EMBEDDING_QUERY_INSTRUCT,
	semanticSearch
} from '../../src/lib/server/embeddings';

function vectorWith(first: number): number[] {
	const vector = new Array(EMBEDDING_DIM).fill(0);
	vector[0] = first;
	return vector;
}

function jsonResponse(payload: unknown, status = 200) {
	return {
		ok: status >= 200 && status < 300,
		status,
		json: async () => payload,
		text: async () => JSON.stringify(payload),
		headers: { get: () => null }
	};
}

describe('semanticSearch のクエリ埋め込み', () => {
	let fetchMock: ReturnType<typeof vi.fn>;

	beforeEach(() => {
		fetchMock = vi.fn(async () => jsonResponse({ data: [{ index: 0, embedding: vectorWith(1) }] }));
		vi.stubGlobal('fetch', fetchMock);
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('検索クエリは Instruct/Query 形式で埋め込む', async () => {
		await semanticSearch({ OPENROUTER_API_KEY: 'sk-test' }, 'user-1', '自転車', 5);

		expect(fetchMock).toHaveBeenCalledTimes(1);
		const [url, init] = fetchMock.mock.calls[0] as unknown as [string, { body: string }];
		expect(url).toBe(EMBEDDINGS_URL);
		const body = JSON.parse(init.body);
		expect(body.model).toBe(EMBEDDING_MODEL);
		expect(body.input).toEqual([`${EMBEDDING_QUERY_INSTRUCT}自転車`]);
	});

	it('同じクエリの2回目はキャッシュを使い API を呼ばない', async () => {
		const env = { OPENROUTER_API_KEY: 'sk-test' };
		await semanticSearch(env, 'user-1', 'キャッシュ確認用のクエリ', 5);
		await semanticSearch(env, 'user-1', 'キャッシュ確認用のクエリ', 5);

		expect(fetchMock).toHaveBeenCalledTimes(1);
	});
});
