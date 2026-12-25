import { describe, expect, it, vi } from 'vitest';

import {
	EMBEDDING_BATCH_SIZE,
	EMBEDDING_DIM,
	EMBEDDING_MODEL,
	EMBEDDING_QUERY_INSTRUCT,
	EMBEDDING_QUERY_INSTRUCT_VERSION,
	EMBEDDINGS_URL,
	embedText,
	embedTexts,
	embeddingText,
	hashText,
	queryEmbeddingText,
	toVectorJson,
	type EmbeddingFetch
} from '../../src/lib/server/embedding-text';

function vectorWith(first: number, second = 0): number[] {
	const vector = new Array(EMBEDDING_DIM).fill(0);
	vector[0] = first;
	vector[1] = second;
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

describe('embeddings', () => {
	it('モデルと次元がqwen3-embedding-8b(1024)の想定どおり', () => {
		expect(EMBEDDING_MODEL).toBe('qwen/qwen3-embedding-8b');
		expect(EMBEDDING_DIM).toBe(1024);
		expect(EMBEDDING_BATCH_SIZE).toBe(32);
	});

	it('タイトルと本文を空行区切りで結合する', () => {
		expect(embeddingText('タイトル', '本文です')).toBe('タイトル\n\n本文です');
	});

	it('タイトルが空なら本文だけになる', () => {
		expect(embeddingText('', '本文のみ')).toBe('本文のみ');
		expect(embeddingText('   ', '本文のみ')).toBe('本文のみ');
	});

	it('両方空なら空文字', () => {
		expect(embeddingText('', '')).toBe('');
		expect(embeddingText(null, null)).toBe('');
	});

	it('長すぎるテキストは上限で切られる', () => {
		const long = 'あ'.repeat(30000);
		expect(embeddingText('', long)).toHaveLength(20000);
	});

	it('クエリ埋め込みは Instruct/Query 形式の前置きを付ける', () => {
		expect(EMBEDDING_QUERY_INSTRUCT).toBe('Instruct: ユーザーのノートを検索する\nQuery: ');
		expect(EMBEDDING_QUERY_INSTRUCT_VERSION).toBe('instruct-v1');
		expect(queryEmbeddingText('自転車')).toBe(
			'Instruct: ユーザーのノートを検索する\nQuery: 自転車'
		);
	});

	it('ドキュメント埋め込み（embeddingText）は instruction を付けない', () => {
		const text = embeddingText('自転車', '自転車のノート本文');
		expect(text).toBe('自転車\n\n自転車のノート本文');
		expect(text).not.toContain('Instruct:');
		expect(text).not.toContain('Query:');
	});

	it('ドキュメント埋め込みは素のテキストのまま API に送る', async () => {
		const fetchMock = vi.fn(async () =>
			jsonResponse({ data: [{ index: 0, embedding: vectorWith(1) }] })
		);
		await embedText(
			'sk-test',
			embeddingText('タイトル', '本文'),
			fetchMock as unknown as EmbeddingFetch
		);
		const [, init] = fetchMock.mock.calls[0] as unknown as [string, { body: string }];
		const body = JSON.parse(init.body);
		expect(body.input).toEqual(['タイトル\n\n本文']);
	});

	it('ハッシュはSHA-256のhexで安定している', async () => {
		const a = await hashText('同じ内容');
		const b = await hashText('同じ内容');
		const c = await hashText('違う内容');
		expect(a).toBe(b);
		expect(a).not.toBe(c);
		expect(a).toMatch(/^[0-9a-f]{64}$/);
	});

	it('ベクトルは小数6桁までのJSON配列文字列になる', () => {
		expect(toVectorJson([1, 0.123456789, -0.5])).toBe('[1,0.123457,-0.5]');
	});

	it('OpenRouter に model/dimensions/ZDR 付きで POST する', async () => {
		const fetchMock = vi.fn(async () =>
			jsonResponse({ data: [{ index: 0, embedding: vectorWith(1) }] })
		);
		await embedText('sk-test', 'こんにちは', fetchMock as unknown as EmbeddingFetch);

		expect(fetchMock).toHaveBeenCalledTimes(1);
		const [url, init] = fetchMock.mock.calls[0] as unknown as [
			string,
			{ headers: Record<string, string>; body: string }
		];
		expect(url).toBe(EMBEDDINGS_URL);
		expect(init.headers.Authorization).toBe('Bearer sk-test');
		const body = JSON.parse(init.body);
		expect(body).toMatchObject({
			model: EMBEDDING_MODEL,
			input: ['こんにちは'],
			dimensions: 1024,
			provider: { zdr: true }
		});
	});

	it('index を尊重して入力順に並べ替える', async () => {
		const fetchMock = vi.fn(async () =>
			jsonResponse({
				data: [
					{ index: 1, embedding: vectorWith(2) },
					{ index: 0, embedding: vectorWith(1) }
				]
			})
		);
		const vectors = await embedTexts('sk-test', ['a', 'b'], fetchMock as unknown as EmbeddingFetch);
		expect(vectors[0][0]).toBeCloseTo(1);
		expect(vectors[1][0]).toBeCloseTo(1);
	});

	it('L2正規化する（正規化済みでも冪等）', async () => {
		const fetchMock = vi.fn(async () =>
			jsonResponse({ data: [{ index: 0, embedding: vectorWith(3, 4) }] })
		);
		const [vector] = await embedTexts('sk-test', ['a'], fetchMock as unknown as EmbeddingFetch);
		expect(vector[0]).toBeCloseTo(0.6);
		expect(vector[1]).toBeCloseTo(0.8);
		expect(Math.hypot(...vector)).toBeCloseTo(1);
	});

	it('次元が違えば例外', async () => {
		const fetchMock = vi.fn(async () =>
			jsonResponse({ data: [{ index: 0, embedding: [1, 2, 3] }] })
		);
		await expect(
			embedTexts('sk-test', ['a'], fetchMock as unknown as EmbeddingFetch)
		).rejects.toThrow(/dimension/);
	});

	it('32件を超える入力は例外', async () => {
		await expect(embedTexts('sk-test', new Array(33).fill('x'))).rejects.toThrow(/too many/);
	});

	it('APIキーが無ければ例外', async () => {
		await expect(embedText('', 'a')).rejects.toThrow(/OPENROUTER_API_KEY/);
	});

	it('429 はリトライする', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(jsonResponse({ error: { message: 'rate limited' } }, 429))
			.mockResolvedValueOnce(jsonResponse({ data: [{ index: 0, embedding: vectorWith(1) }] }));
		const [vector] = await embedTexts('sk-test', ['a'], fetchMock as unknown as EmbeddingFetch);
		expect(vector[0]).toBeCloseTo(1);
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});
});
