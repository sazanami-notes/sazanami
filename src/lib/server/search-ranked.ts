// ハイブリッド検索・ベクトル（意味）検索の結果組み立て。
// 埋め込み API を呼ぶので、SSR の load ではなくクライアントからの /api/search で使う。
import { and, eq, inArray, like, or, type SQL } from 'drizzle-orm';

import { db } from '$lib/server/db';
import { notes, noteTags, tags } from '$lib/server/db/schema';
import { noteListSelect } from '$lib/server/db/note-list';
import { publicNoteCondition } from '$lib/server/broadcast-mode';
import { isEmbeddingConfigured, semanticSearch, type PlatformEnv } from '$lib/server/embeddings';
import { combineHybridResults, keywordScore } from '$lib/server/hybrid-search';

export type RankedSearchParams = {
	userId: string;
	q: string;
	platformEnv: PlatformEnv;
	broadcastMode: boolean;
};

/** 表示に必要な列（タグ含む）を id 群でまとめて1回だけ引く */
async function loadRowsForIds(userId: string, ids: string[], broadcastMode: boolean) {
	if (ids.length === 0) return [];
	return db
		.select({ ...noteListSelect })
		.from(notes)
		.leftJoin(noteTags, eq(notes.id, noteTags.noteId))
		.leftJoin(tags, eq(noteTags.tagId, tags.id))
		.where(
			and(
				eq(notes.userId, userId),
				inArray(notes.id, ids),
				...(broadcastMode ? [publicNoteCondition()] : [])
			)
		)
		.groupBy(notes.id);
}

/**
 * ハイブリッド検索: LIKE で候補を広めに拾い、タイトル一致で並べ替えた上で
 * 意味検索の上位と RRF 統合する。件数固定・ページングなし。
 * 埋め込みが使えない環境では意味検索を呼ばず、キーワード順位だけのランキングになる。
 */
export async function hybridSearchResults({
	userId,
	q,
	platformEnv,
	broadcastMode
}: RankedSearchParams) {
	const semanticAvailable = isEmbeddingConfigured(platformEnv);

	const keywordConditions: (SQL | undefined)[] = [
		eq(notes.userId, userId),
		or(like(notes.title, `%${q}%`), like(notes.content, `%${q}%`)),
		...(broadcastMode ? [publicNoteCondition()] : [])
	];

	// LIKE 候補の取得とクエリ埋め込みは互いに独立なので同時に走らせる
	const [candidates, semanticHits] = await Promise.all([
		db
			.select({ id: notes.id, title: notes.title, content: notes.content })
			.from(notes)
			.where(and(...keywordConditions))
			.limit(60),
		semanticAvailable
			? semanticSearch(platformEnv, userId, q, 30).catch((error) => {
					// 埋め込み側の失敗でキーワード検索まで落とさない
					console.error('hybridSearch: semantic search failed, using keyword only:', error);
					return [];
				})
			: Promise.resolve([])
	]);

	// タイトル一致を上位に寄せてから20件に絞る（LIKE だけでは全一致が同点）
	const keywordHits = candidates
		.map((row) => ({
			id: row.id,
			score: keywordScore(row.title ?? '', row.content ?? '', q)
		}))
		.sort((a, b) => b.score - a.score)
		.slice(0, 20);

	const fused = combineHybridResults({ keywordHits, semanticHits, k: 60 }).slice(0, 20);

	if (fused.length === 0) {
		return {
			semanticAvailable,
			notes: [],
			pagination: { page: 1, limit: 20, total: 0, totalPages: 1 }
		};
	}

	const rows = await loadRowsForIds(
		userId,
		fused.map((hit) => hit.id),
		broadcastMode
	);
	const byId = new Map(rows.map((row) => [row.id, row]));
	const ordered = fused.flatMap(({ id, score }) => {
		const row = byId.get(id);
		if (!row) return [];
		return [
			{
				...row,
				title: row.title ?? '',
				content: row.content ?? '',
				tags: row.tags ? row.tags.split(',') : [],
				score: Number(score.toFixed(4))
			}
		];
	});

	return {
		semanticAvailable,
		notes: ordered,
		pagination: { page: 1, limit: 20, total: ordered.length, totalPages: 1 }
	};
}

/**
 * ベクトル（意味）検索: クエリに近いノート ID を距離順で返す。件数固定・ページングなし。
 * 埋め込みが未設定の環境では呼ばれない想定（呼ばれても空で返す）。
 */
export async function semanticSearchResults({
	userId,
	q,
	platformEnv,
	broadcastMode
}: RankedSearchParams) {
	const semanticAvailable = isEmbeddingConfigured(platformEnv);
	if (!semanticAvailable) {
		return {
			semanticAvailable: false,
			notes: [],
			pagination: { page: 1, limit: 30, total: 0, totalPages: 1 }
		};
	}

	const hits = await semanticSearch(platformEnv, userId, q, 30);
	if (hits.length === 0) {
		return {
			semanticAvailable: true,
			notes: [],
			pagination: { page: 1, limit: 30, total: 0, totalPages: 1 }
		};
	}

	const rows = await loadRowsForIds(
		userId,
		hits.map((hit) => hit.id),
		broadcastMode
	);
	const byId = new Map(rows.map((row) => [row.id, row]));
	const ordered = hits.flatMap((hit) => {
		const row = byId.get(hit.id);
		if (!row) return [];
		return [
			{
				...row,
				title: row.title ?? '',
				content: row.content ?? '',
				tags: row.tags ? row.tags.split(',') : [],
				score: Number((1 - hit.distance).toFixed(3))
			}
		];
	});

	return {
		semanticAvailable: true,
		notes: ordered,
		pagination: { page: 1, limit: 30, total: ordered.length, totalPages: 1 }
	};
}
