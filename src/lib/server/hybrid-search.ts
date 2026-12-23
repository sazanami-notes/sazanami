// ハイブリッド検索の純粋ロジック（DB・HTTP・Workers AI に依存しない）。
//
// 検索の骨格は 2 つのランキングの統合:
//   1. キーワード検索（LIKE で候補を拾い、タイトル一致を強く加点する）
//   2. 意味検索（埋め込みの距離順）
// 両者は尺度が違うので、スコアを直接足さず Reciprocal Rank Fusion (RRF) で
// 「順位」だけを合成する。RRF は順位の逆数和なので、片方の検索が外れても
// もう片方が上位に残り、正規化のパラメータ調整も要らない。
//
// ここには順位付けの計算だけを置き、DB アクセスや埋め込み呼び出しは
// 呼び出し側（+page.server.ts / 将来の統合実装）に残す。

/** 本文をどこまでキーワード照合に使うか。埋め込み側の MAX_CHARS と揃える */
export const CONTENT_SCAN_CHARS = 20000;

/** タイトルがクエリと完全一致 */
export const TITLE_EXACT_SCORE = 100;
/** タイトルがクエリで始まる */
export const TITLE_PREFIX_SCORE = 60;
/** タイトルにクエリを含む */
export const TITLE_PARTIAL_SCORE = 40;
/** 本文にクエリを含む */
export const CONTENT_PARTIAL_SCORE = 10;

/** RRF の定数。順位 1 位の寄与を 1/(k+1) に抑え、上位に偏りすぎないようにする */
export const RRF_K = 60;

/**
 * keywordScore（0〜100×語数）を RRF スコア（〜0.033）と同じ土俵に載せるための係数。
 * 100 点のタイトル完全一致で +0.05 になり、両リストに載ったノート（約 0.033）より
 * わずかに強い。タイトル一致を勝たせたいが、意味検索の結果も消さない配分。
 */
export const DEFAULT_KEYWORD_WEIGHT = 0.05;

/** RRF に渡せる最小限のヒット。keywordHits は keywordScore の結果を任意で持てる */
export type HybridHit = { id: string };
export type KeywordHit = HybridHit & { score?: number };
export type RankedHit = { id: string; score: number };

/** 表記ゆれ（全角/半角・大文字小文字・連続空白）を吸収した比較用の文字列にする */
export function normalizeForMatch(input: string): string {
	if (!input) return '';
	return input
		.normalize('NFKC') // ＡＢＣ→ABC、全角スペース→半角スペース、半角カナ→全角カナ
		.toLowerCase()
		.replace(/\s+/g, ' ')
		.trim();
}

/** クエリを語に割る。正規化してから空白で分割する（全角スペースも区切りになる） */
function queryTerms(query: string): string[] {
	const normalized = normalizeForMatch(query);
	if (!normalized) return [];
	return normalized.split(' ').filter(Boolean);
}

/**
 * キーワード一致の強さ。タイトル完全一致 > タイトル前方一致 > タイトル部分一致 > 本文一致。
 * 複数語クエリは語ごとに評価して合算する（語が増えるほど上限も上がる）。
 */
export function keywordScore(title: string, content: string, query: string): number {
	const terms = queryTerms(query);
	if (terms.length === 0) return 0;

	const normalizedTitle = normalizeForMatch(title);
	// 本文は先頭 CONTENT_SCAN_CHARS 文字だけを見る（巨大ノートでの全走査を避ける）
	const normalizedContent = normalizeForMatch(content.slice(0, CONTENT_SCAN_CHARS));

	let score = 0;
	for (const term of terms) {
		if (normalizedTitle === term) {
			score += TITLE_EXACT_SCORE;
		} else if (normalizedTitle.startsWith(term)) {
			score += TITLE_PREFIX_SCORE;
		} else if (normalizedTitle.includes(term)) {
			score += TITLE_PARTIAL_SCORE;
		} else if (normalizedContent.includes(term)) {
			score += CONTENT_PARTIAL_SCORE;
		}
	}
	return score;
}

/**
 * Reciprocal Rank Fusion。score = Σ 1/(k + rank)、rank は 1 始まり。
 * 同じ id が複数リストに出たら合算する（同じリスト内の重複は最初の順位だけ数える）。
 */
export function rrfFuse(
	lists: ReadonlyArray<ReadonlyArray<HybridHit>>,
	k: number = RRF_K
): Map<string, number> {
	const safeK = Number.isFinite(k) && k >= 0 ? k : RRF_K;
	const fused = new Map<string, number>();

	for (const list of lists) {
		if (!list) continue;
		const seen = new Set<string>();
		for (let index = 0; index < list.length; index += 1) {
			const hit = list[index];
			const id = hit?.id;
			if (!id || seen.has(id)) continue;
			seen.add(id);
			fused.set(id, (fused.get(id) ?? 0) + 1 / (safeK + index + 1));
		}
	}

	return fused;
}

export type CombineHybridParams = {
	/** キーワード検索の候補（keywordScore 順であることが望ましい） */
	keywordHits: ReadonlyArray<KeywordHit>;
	/** 意味検索の候補（距離昇順＝関連度降順） */
	semanticHits: ReadonlyArray<HybridHit>;
	/** RRF の定数 */
	k?: number;
	/** 意味検索側の RRF 寄与を何倍にするか */
	semanticWeight?: number;
	/** keywordScore（100 点満点）に掛ける重み */
	keywordWeight?: number;
};

/**
 * キーワード検索と意味検索を 1 本のランキングに統合する。
 *
 * - RRF は「リストごと」に計算し、意味検索側だけ semanticWeight で重み付けする
 *   （キーワード側は順位そのものに意味があるので 1 倍）。
 * - その上に keywordScore の重みを足す。LIKE は全一致が同点なので、
 *   タイトル一致をここで押し上げないと順位が付かない。
 * - 同点は安定ソート。semantic の順を先に並べているので、引き分けは意味検索順が優先。
 */
export function combineHybridResults(params: CombineHybridParams): RankedHit[] {
	const keywordHits = params.keywordHits ?? [];
	const semanticHits = params.semanticHits ?? [];
	const k = Number.isFinite(params.k) && (params.k as number) >= 0 ? (params.k as number) : RRF_K;
	const semanticWeight =
		Number.isFinite(params.semanticWeight) && (params.semanticWeight as number) >= 0
			? (params.semanticWeight as number)
			: 1;
	const keywordWeight =
		Number.isFinite(params.keywordWeight) && (params.keywordWeight as number) >= 0
			? (params.keywordWeight as number)
			: DEFAULT_KEYWORD_WEIGHT;

	// 表示順の基準: 意味検索の順を先に、キーワードだけの候補を後ろに足す。
	const order = new Map<string, number>();
	for (const hit of semanticHits) {
		if (hit?.id && !order.has(hit.id)) order.set(hit.id, order.size);
	}
	for (const hit of keywordHits) {
		if (hit?.id && !order.has(hit.id)) order.set(hit.id, order.size);
	}
	if (order.size === 0) return [];

	const keywordScores = new Map<string, number>();
	for (const hit of keywordHits) {
		if (!hit?.id) continue;
		const value = Number.isFinite(hit.score) ? (hit.score as number) : 0;
		keywordScores.set(hit.id, Math.max(keywordScores.get(hit.id) ?? 0, value));
	}

	const keywordRrf = rrfFuse([keywordHits], k);
	const semanticRrf = rrfFuse([semanticHits], k);

	const ranked: RankedHit[] = [];
	for (const id of order.keys()) {
		const score =
			(keywordRrf.get(id) ?? 0) +
			semanticWeight * (semanticRrf.get(id) ?? 0) +
			keywordWeight * ((keywordScores.get(id) ?? 0) / 100);
		ranked.push({ id, score });
	}

	// Array#sort は安定なので、同点なら order（= 意味検索順）が保たれる。
	// ただし実装差に依存しないよう、明示的に元順位でタイブレークする。
	const position = new Map(ranked.map((hit, index) => [hit.id, index]));
	ranked.sort((a, b) => {
		if (b.score !== a.score) return b.score - a.score;
		return (position.get(a.id) ?? 0) - (position.get(b.id) ?? 0);
	});

	return ranked;
}
