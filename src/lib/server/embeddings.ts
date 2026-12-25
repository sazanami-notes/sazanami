// 埋め込みの保存・検索（DB依存）。
import { sql } from 'drizzle-orm';

import { db } from '$lib/server/db';
import { noteEmbeddings } from '$lib/server/db/schema';
import {
	isEmbeddingConfigured,
	resolveOpenRouterApiKey,
	type PlatformEnv
} from '$lib/server/embedding-env';
import {
	EMBEDDING_BATCH_SIZE,
	EMBEDDING_MODEL,
	EMBEDDING_QUERY_INSTRUCT_VERSION,
	INTERACTIVE_TIMEOUT_MS,
	embedText,
	embedTexts,
	embeddingText,
	hashText,
	queryEmbeddingText,
	toVectorJson
} from '$lib/server/embedding-text';

export {
	EMBEDDING_BATCH_SIZE,
	EMBEDDING_DIM,
	EMBEDDING_MODEL,
	EMBEDDING_QUERY_INSTRUCT,
	EMBEDDING_QUERY_INSTRUCT_VERSION,
	embedText,
	embedTexts,
	embeddingText,
	hashText,
	queryEmbeddingText,
	toVectorJson
} from '$lib/server/embedding-text';
export { isEmbeddingConfigured, resolveOpenRouterApiKey } from '$lib/server/embedding-env';
export type { PlatformEnv } from '$lib/server/embedding-env';

export type EmbeddableNote = {
	id: string;
	title?: string | null;
	content?: string | null;
};

/** 保存済みのモデルと内容ハッシュ（なければ null） */
export async function getStoredEmbeddingState(
	noteId: string
): Promise<{ model: string; contentHash: string } | null> {
	const rows = await db
		.select({ model: noteEmbeddings.model, contentHash: noteEmbeddings.contentHash })
		.from(noteEmbeddings)
		.where(sql`${noteEmbeddings.noteId} = ${noteId}`)
		.limit(1);
	return rows[0] ?? null;
}

/** 埋め込み用のAPIキーを解決する。未設定なら例外（呼び出し側で事前に判定する想定） */
function requireApiKey(platformEnv: PlatformEnv): string {
	const apiKey = resolveOpenRouterApiKey(platformEnv);
	if (!apiKey) throw new Error('OPENROUTER_API_KEY is not configured');
	return apiKey;
}

/**
 * ノート1件の埋め込みを更新する。モデルと内容が変わっていなければ何もしない。
 */
export async function embedAndStoreNote(
	platformEnv: PlatformEnv,
	note: EmbeddableNote
): Promise<'updated' | 'unchanged' | 'empty'> {
	const text = embeddingText(note.title, note.content);
	if (!text) return 'empty';

	const hash = await hashText(text);
	const stored = await getStoredEmbeddingState(note.id);
	if (stored && stored.model === EMBEDDING_MODEL && stored.contentHash === hash) return 'unchanged';

	const vector = await embedText(requireApiKey(platformEnv), text);
	const json = toVectorJson(vector);
	const now = Date.now();

	await db.run(sql`DELETE FROM note_embeddings WHERE note_id = ${note.id}`);
	await db.run(
		sql`INSERT INTO note_embeddings (note_id, model, content_hash, embedding, updated_at) VALUES (${note.id}, ${EMBEDDING_MODEL}, ${hash}, vector8(vector32(${json})), ${now})`
	);

	return 'updated';
}

/**
 * 複数ノートの埋め込みをまとめて更新する（APIへは最大 EMBEDDING_BATCH_SIZE 件ずつ）。
 * model と content_hash が一致するノートはスキップする（冪等）。
 */
export async function embedAndStoreNotes(
	platformEnv: PlatformEnv,
	notes: EmbeddableNote[]
): Promise<{ updated: number; unchanged: number; empty: number }> {
	const apiKey = requireApiKey(platformEnv);
	let updated = 0;
	let unchanged = 0;
	let empty = 0;

	for (let start = 0; start < notes.length; start += EMBEDDING_BATCH_SIZE) {
		const chunk = notes.slice(start, start + EMBEDDING_BATCH_SIZE);
		const pending: { note: EmbeddableNote; text: string; hash: string }[] = [];

		for (const note of chunk) {
			const text = embeddingText(note.title, note.content);
			if (!text) {
				empty++;
				continue;
			}
			const hash = await hashText(text);
			const stored = await getStoredEmbeddingState(note.id);
			if (stored && stored.model === EMBEDDING_MODEL && stored.contentHash === hash) {
				unchanged++;
				continue;
			}
			pending.push({ note, text, hash });
		}

		if (pending.length === 0) continue;
		const vectors = await embedTexts(
			apiKey,
			pending.map((item) => item.text)
		);
		const now = Date.now();
		for (let i = 0; i < pending.length; i++) {
			const { note, hash } = pending[i];
			await db.run(sql`DELETE FROM note_embeddings WHERE note_id = ${note.id}`);
			await db.run(
				sql`INSERT INTO note_embeddings (note_id, model, content_hash, embedding, updated_at) VALUES (${note.id}, ${EMBEDDING_MODEL}, ${hash}, vector8(vector32(${toVectorJson(vectors[i])})), ${now})`
			);
			updated++;
		}
	}

	return { updated, unchanged, empty };
}

/**
 * 保存レスポンスを待たせずに埋め込みを走らせる。
 * Cloudflare では `platform.ctx.waitUntil` に乗せ、ローカルではそのまま実行する。
 * OPENROUTER_API_KEY が無い環境では何もしない（意味検索も無効になる）。
 */
export function scheduleNoteEmbedding(
	platform: App.Platform | undefined,
	note: EmbeddableNote
): void {
	if (!isEmbeddingConfigured(platform?.env)) return;

	const task = embedAndStoreNote(platform?.env, note).catch((error) => {
		console.error('Failed to embed note:', note.id, error);
	});

	const ctx = platform as
		| {
				context?: { waitUntil?: (p: Promise<unknown>) => void };
				ctx?: { waitUntil?: (p: Promise<unknown>) => void };
		  }
		| undefined;
	if (ctx?.context?.waitUntil) {
		ctx.context.waitUntil(task);
	} else if (ctx?.ctx?.waitUntil) {
		ctx.ctx.waitUntil(task);
	}
}

export type SemanticHit = { id: string; distance: number };

/**
 * 検索クエリの埋め込みを同一isolate内で使い回すキャッシュ。
 * OpenRouterの埋め込みは実測1.3〜2.5秒かかるため、同じ語の再検索で毎回待たない。
 */
const queryEmbeddingCache = new Map<string, { vector: number[]; at: number }>();
const QUERY_CACHE_TTL_MS = 10 * 60_000;
const QUERY_CACHE_MAX = 200;

export type SemanticSearchOptions = {
	/** 埋め込みAPIのタイムアウト（既定2.5秒・超過時は空配列でキーワード検索に任せる） */
	timeoutMs?: number;
	/** 試行回数（既定1。検索は待たせない） */
	maxAttempts?: number;
};

/** 意味検索。クエリに近いノートIDを距離順で返す */
export async function semanticSearch(
	platformEnv: PlatformEnv,
	userId: string,
	query: string,
	limit: number,
	options: SemanticSearchOptions = {}
): Promise<SemanticHit[]> {
	const text = query.trim().slice(0, 2000);
	if (!text) return [];

	// キャッシュキーに instruction の形式バージョンを含める（素のクエリで作った古いキャッシュと混ざらないように）
	const cacheKey = `${EMBEDDING_MODEL}:${EMBEDDING_QUERY_INSTRUCT_VERSION}:${text}`;
	const cached = queryEmbeddingCache.get(cacheKey);
	let vector: number[] | null;
	if (cached && Date.now() - cached.at < QUERY_CACHE_TTL_MS) {
		vector = cached.vector;
	} else {
		// workers環境では AbortSignal.timeout だけだと待たされることがある（実測6秒）ため、
		// Promise.race で「ここまで待ったら諦める」を強制する
		const limitMs = options.timeoutMs ?? INTERACTIVE_TIMEOUT_MS;
		// クエリ側は Qwen3-Embedding 推奨の Instruct/Query 形式で埋め込む
		// （ドキュメント側の embeddingText は instruction なしのまま）
		const instructed = queryEmbeddingText(text);
		vector = await new Promise<number[] | null>((resolve) => {
			const timer = setTimeout(() => resolve(null), limitMs);
			embedText(requireApiKey(platformEnv), instructed, undefined, {
				timeoutMs: limitMs,
				maxAttempts: options.maxAttempts ?? 1
			})
				.then((result) => {
					clearTimeout(timer);
					resolve(result);
				})
				.catch((error) => {
					clearTimeout(timer);
					console.error('semanticSearch: クエリ埋め込みに失敗（キーワード検索で継続）', error);
					resolve(null);
				});
		});
		// 遅い/失敗した時は検索全体を落とさずキーワード検索にフォールバックする
		if (!vector) return [];
		if (queryEmbeddingCache.size >= QUERY_CACHE_MAX) queryEmbeddingCache.clear();
		queryEmbeddingCache.set(cacheKey, { vector, at: Date.now() });
	}
	const json = toVectorJson(vector);
	// top_k は多めに取ってからユーザー・ステータスで絞る（1DB運用のため）
	const candidates = Math.min(Math.max(limit * 3, limit), 100);

	return db.all<SemanticHit>(sql`
		SELECT n.id AS id, vector_distance_cos(e.embedding, vector8(vector32(${json}))) AS distance
		FROM vector_top_k('note_embeddings_vec_idx', vector8(vector32(${json})), ${candidates}) AS k
		JOIN note_embeddings e ON e.rowid = k.id
		JOIN notes n ON n.id = e.note_id
		WHERE n.user_id = ${userId}
			AND n.status NOT IN ('trash', 'box-deleted')
		ORDER BY distance ASC
		LIMIT ${limit}
	`);
}

/**
 * あるノートに意味が近いノートを返す（自分自身は除く）。
 * ノート本文をその場で埋め込んでクエリにするので、保存済みベクトルが無くても動く。
 *
 * ここは検索クエリではなく「ノート本文（ドキュメント）」を埋め込むので、
 * semanticSearch のような Instruct/Query 前置きは付けない（保存時と同じ形式にする）。
 */
export async function relatedNotes(
	platformEnv: PlatformEnv,
	userId: string,
	note: EmbeddableNote,
	limit = 6
): Promise<SemanticHit[]> {
	const text = embeddingText(note.title, note.content);
	if (!text) return [];

	const vector = await embedText(requireApiKey(platformEnv), text);
	const json = toVectorJson(vector);
	const candidates = Math.min(Math.max(limit * 3, limit), 100);

	return db.all<SemanticHit>(sql`
		SELECT n.id AS id, vector_distance_cos(e.embedding, vector8(vector32(${json}))) AS distance
		FROM vector_top_k('note_embeddings_vec_idx', vector8(vector32(${json})), ${candidates}) AS k
		JOIN note_embeddings e ON e.rowid = k.id
		JOIN notes n ON n.id = e.note_id
		WHERE n.user_id = ${userId}
			AND n.id != ${note.id}
			AND n.status NOT IN ('trash', 'box-deleted')
		ORDER BY distance ASC
		LIMIT ${limit}
	`);
}
