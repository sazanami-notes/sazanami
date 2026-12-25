// 埋め込みの純粋な部分（DB・SvelteKit 環境に依存しない）。
// OpenRouter の embeddings API（qwen3-embedding-8b / 1024次元にMRL短縮 / ZDR）を fetch で呼び、
// テキスト正規化・ハッシュ・JSON化もここに置く。

export const EMBEDDING_MODEL = 'qwen/qwen3-embedding-8b';
export const EMBEDDING_DIM = 1024;
/** 1ノートあたりの埋め込み対象文字数の上限（モデルの入力上限に対する安全弁） */
export const MAX_CHARS = 20000;
/** OpenRouter の embeddings API に1リクエストで渡す件数（APIの上限に合わせる） */
export const EMBEDDING_BATCH_SIZE = 32;
/** OpenRouter embeddings エンドポイント */
export const EMBEDDINGS_URL = 'https://openrouter.ai/api/v1/embeddings';
/** APIキーを入れる環境変数名（Workers では secret、ローカルでは .env） */
export const EMBEDDING_API_KEY_ENV = 'OPENROUTER_API_KEY';

/** fetch の差し替え口（テスト・ローカル検証用） */
export type EmbeddingFetch = (
	input: string,
	init?: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal }
) => Promise<{
	ok: boolean;
	status: number;
	text(): Promise<string>;
	json(): Promise<unknown>;
	headers?: { get(name: string): string | null };
}>;

/** 埋め込み対象テキスト（タイトル＋本文）を組み立てる（ドキュメント側・instruction なし） */
export function embeddingText(title?: string | null, content?: string | null): string {
	const text = [(title ?? '').trim(), (content ?? '').trim()].filter(Boolean).join('\n\n');
	return text.slice(0, MAX_CHARS);
}

/**
 * Qwen3-Embedding はクエリ側だけ Instruct/Query 形式の前置きを付けると検索精度が上がる。
 * 実測（qwen/qwen3-embedding-8b + dev DB）: 素の「自転車」は無関係なノートが上位に来たが、
 * この前置きを付けると自転車関連のノートが上位になった。
 * **ドキュメント側（note 保存時の embeddingText）には付けない**（instruction なしが正しい形式）。
 */
export const EMBEDDING_QUERY_INSTRUCT = 'Instruct: ユーザーのノートを検索する\nQuery: ';
/** クエリ埋め込みの形式バージョン。形式を変えたら上げる（検索クエリキャッシュのキーに含める） */
export const EMBEDDING_QUERY_INSTRUCT_VERSION = 'instruct-v1';

/** 検索クエリを Qwen3-Embedding 推奨の Instruct/Query 形式にする */
export function queryEmbeddingText(query: string): string {
	return `${EMBEDDING_QUERY_INSTRUCT}${query}`;
}

/** SHA-256（hex）。内容が変わったかの判定に使う */
export async function hashText(text: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * L2 正規化。OpenRouter は正規化済みベクトルを返す（実測 norm=1.0）ので
 * 通常は何もしないが、冪等なので念のため通しておく。
 */
export function normalizeVector(vector: number[]): number[] {
	let norm = 0;
	for (const value of vector) norm += value * value;
	norm = Math.sqrt(norm);
	if (!Number.isFinite(norm) || norm === 0) return vector;
	return vector.map((value) => value / norm);
}

type OpenRouterEmbeddingResponse = {
	data?: { embedding?: number[]; index?: number }[];
	error?: { message?: string; code?: number | string };
};

const RETRYABLE_STATUS = new Set([408, 409, 429, 500, 502, 503, 504]);
const MAX_ATTEMPTS = 3;
const REQUEST_TIMEOUT_MS = 60_000;

/** 画面表示のために待てる上限（検索の体感優先）。超えたら呼び出し側がキーワード検索に落ちる */
export const INTERACTIVE_TIMEOUT_MS = 2_500;

export type EmbedOptions = {
	/** 1回のリクエストのタイムアウト（既定60秒） */
	timeoutMs?: number;
	/** 試行回数（既定3） */
	maxAttempts?: number;
};

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

function retryDelayMs(
	attempt: number,
	response?: { headers?: { get(name: string): string | null } }
) {
	const retryAfter = Number(response?.headers?.get('retry-after') ?? '');
	if (Number.isFinite(retryAfter) && retryAfter > 0) return Math.min(retryAfter * 1000, 10_000);
	return Math.min(500 * 2 ** attempt, 4_000);
}

/**
 * テキストをまとめて埋め込む（最大 EMBEDDING_BATCH_SIZE 件）。
 * 戻り値は入力と同じ順序・同じ件数のベクトル配列。
 */
export async function embedTexts(
	apiKey: string,
	texts: string[],
	fetchImpl: EmbeddingFetch = fetch as unknown as EmbeddingFetch,
	options: EmbedOptions = {}
): Promise<number[][]> {
	const maxAttempts = Math.max(1, options.maxAttempts ?? MAX_ATTEMPTS);
	const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
	if (!apiKey || !apiKey.trim()) {
		throw new Error(`${EMBEDDING_API_KEY_ENV} is not configured`);
	}
	if (texts.length === 0) return [];
	if (texts.length > EMBEDDING_BATCH_SIZE) {
		throw new Error(`too many texts in one request (${texts.length} > ${EMBEDDING_BATCH_SIZE})`);
	}

	const body = JSON.stringify({
		model: EMBEDDING_MODEL,
		input: texts,
		dimensions: EMBEDDING_DIM,
		provider: { zdr: true }
	});

	let lastError: Error | null = null;
	for (let attempt = 0; attempt < maxAttempts; attempt++) {
		let response: Awaited<ReturnType<EmbeddingFetch>>;
		try {
			response = await fetchImpl(EMBEDDINGS_URL, {
				method: 'POST',
				headers: {
					Authorization: `Bearer ${apiKey}`,
					'Content-Type': 'application/json'
				},
				body,
				signal: AbortSignal.timeout(timeoutMs)
			});
		} catch (error) {
			lastError = error instanceof Error ? error : new Error(String(error));
			if (attempt + 1 < maxAttempts) {
				await sleep(retryDelayMs(attempt));
				continue;
			}
			throw new Error(`embedding request failed: ${lastError.message}`);
		}

		if (!response.ok) {
			const text = await response.text().catch(() => '');
			lastError = new Error(
				`embedding request failed: HTTP ${response.status} ${text.slice(0, 300)}`
			);
			if (RETRYABLE_STATUS.has(response.status) && attempt + 1 < maxAttempts) {
				await sleep(retryDelayMs(attempt, response));
				continue;
			}
			throw lastError;
		}

		let payload: OpenRouterEmbeddingResponse;
		try {
			payload = (await response.json()) as OpenRouterEmbeddingResponse;
		} catch (error) {
			throw new Error(
				`invalid embedding response: ${error instanceof Error ? error.message : String(error)}`
			);
		}

		const rows = payload.data;
		if (!Array.isArray(rows) || rows.length !== texts.length) {
			throw new Error(
				`unexpected embedding response (rows=${Array.isArray(rows) ? rows.length : 'none'}, expected=${texts.length})` +
					(payload.error?.message ? `: ${payload.error.message}` : '')
			);
		}

		const vectors: number[][] = new Array(texts.length);
		for (let i = 0; i < rows.length; i++) {
			const row = rows[i];
			const index = typeof row?.index === 'number' ? row.index : i;
			const vector = row?.embedding;
			if (!Array.isArray(vector) || vector.length !== EMBEDDING_DIM) {
				throw new Error(
					`unexpected embedding dimension (index=${index}, dim=${vector?.length ?? 'none'}, expected=${EMBEDDING_DIM})`
				);
			}
			vectors[index] = normalizeVector(vector);
		}
		return vectors;
	}

	throw lastError ?? new Error('embedding request failed');
}

/** 1件のテキストを埋め込む */
export async function embedText(
	apiKey: string,
	text: string,
	fetchImpl?: EmbeddingFetch,
	options: EmbedOptions = {}
): Promise<number[]> {
	const [vector] = await embedTexts(apiKey, [text], fetchImpl, options);
	return vector;
}

/** Turso に渡すベクトル表現（JSON配列文字列） */
export function toVectorJson(vector: number[]): string {
	return `[${vector.map((v) => Number(v.toFixed(6))).join(',')}]`;
}
