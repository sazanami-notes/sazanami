# ハイブリッド検索 配線計画

> 2026-12-25 追記: URL の `mode` 未指定の既定は **`keyword`** に変更（`parseSearchMode`）。
> 本文中の「既定 hybrid」は当時の記述。ハイブリッド／ベクトルはタブを選んだ時だけ非同期取得する。

検索を「キーワード（LIKE・順位なし）」と「意味（ベクトル距離順）」の二択から、
**RRF で統合した 1 本のランキング**に変えるための手順書。

計算ロジックは `src/lib/server/hybrid-search.ts` に実装済み（DB/HTTP 非依存・単体テストあり）。
このドキュメントは `+page.server.ts` / `+page.svelte` に**実際に当てる差分**だけを持つ。
現状の両ファイルは Embedding 担当が並行編集しているため、ここでは触らず、
統合時にこの差分を当てる。

## 0. 追加済みの API

```ts
// src/lib/server/hybrid-search.ts
export function normalizeForMatch(input: string): string;
export function keywordScore(title: string, content: string, query: string): number;
export function rrfFuse(
	lists: ReadonlyArray<ReadonlyArray<{ id: string }>>,
	k?: number
): Map<string, number>;
export function combineHybridResults(params: {
	keywordHits: ReadonlyArray<{ id: string; score?: number }>;
	semanticHits: ReadonlyArray<{ id: string }>;
	k?: number;
	semanticWeight?: number;
	keywordWeight?: number;
}): Array<{ id: string; score: number }>;
```

スコアの目安:

| 一致の種類                  | keywordScore | RRF 換算（weight=0.05） |
| --------------------------- | ------------ | ----------------------- |
| タイトル完全一致            | 100          | +0.050                  |
| タイトル前方一致            | 60           | +0.030                  |
| タイトル部分一致            | 40           | +0.020                  |
| 本文一致                    | 10           | +0.005                  |
| 両リストの 1 位（RRF のみ） | —            | 約 0.033                |

つまり「両方の検索で 1 位」より「タイトル完全一致」がわずかに強い。
タイトルの語で探している人の意図を優先しつつ、意味検索の結果も消さない配分。

## 1. `src/routes/(app)/home/search/+page.server.ts`

### 1-1. import を足す

```diff
--- a/src/routes/(app)/home/search/+page.server.ts
+++ b/src/routes/(app)/home/search/+page.server.ts
@@
 import { semanticSearch } from '$lib/server/embeddings';
+import { combineHybridResults, keywordScore } from '$lib/server/hybrid-search';
 import { getBroadcastMode, publicNoteCondition } from '$lib/server/broadcast-mode';
```

### 1-2. mode の解釈を 3 値にする（`mode=hybrid` を既定）

```diff
@@
 	const q = (url.searchParams.get('q') || '').trim();
-	const mode = url.searchParams.get('mode') === 'semantic' ? 'semantic' : 'keyword';
+	const requestedMode = url.searchParams.get('mode');
+	const mode: 'keyword' | 'semantic' | 'hybrid' =
+		requestedMode === 'keyword' || requestedMode === 'semantic' ? requestedMode : 'hybrid';
 	const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10));
```

- `mode` 未指定 → `hybrid`。既存ブックマーク（`mode=semantic` / `mode=keyword`）はそのまま動く。
- `q` が空のときは下のキーワード分岐に落ちるので、従来どおり更新順の一覧が出る。

### 1-3. ハイブリッド分岐を追加（意味検索分岐の直前）

`const ai = platform?.env?.AI;` の直後、`if (q && mode === 'semantic' && ai) {` の前に挿入する。

```diff
@@
 	// 意味検索（埋め込みが使える環境のみ）。ページングはせず上位N件を返す。
 	const ai = platform?.env?.AI;
+
+	// ハイブリッド: LIKE で候補を広めに拾い、タイトル一致で並べ替えた上で
+	// 意味検索の上位と RRF 統合する。件数固定・ページングなし。
+	if (q && mode === 'hybrid') {
+		const keywordConditions: (SQL | undefined)[] = [
+			eq(notes.userId, sessionData.user.id),
+			or(like(notes.title, `%${q}%`), like(notes.content, `%${q}%`)),
+			...(broadcastMode ? [publicNoteCondition()] : [])
+		];
+
+		// 候補は最大60件（順位付けの材料はタイトルと本文だけなので軽い列に絞る）
+		const candidates = await db
+			.select({ id: notes.id, title: notes.title, content: notes.content })
+			.from(notes)
+			.where(and(...keywordConditions))
+			.limit(60);
+
+		// タイトル一致を上位に寄せてから20件に絞る（LIKE は全一致が同点のため）
+		const keywordHits = candidates
+			.map((row) => ({
+				id: row.id,
+				score: keywordScore(row.title ?? '', row.content ?? '', q)
+			}))
+			.sort((a, b) => b.score - a.score)
+			.slice(0, 20);
+
+		// 埋め込みが無い環境ではキーワードだけでランキングする
+		const semanticHits = ai ? await semanticSearch(ai, sessionData.user.id, q, 30) : [];
+
+		const fused = combineHybridResults({ keywordHits, semanticHits, k: 60 }).slice(0, 20);
+
+		if (fused.length === 0) {
+			return {
+				q,
+				mode,
+				semanticAvailable: Boolean(ai),
+				notes: [],
+				pagination: { page: 1, limit: 20, total: 0, totalPages: 1 }
+			};
+		}
+
+		// 表示に必要な列（タグ含む）は id 群でまとめて1回だけ引く
+		const rows = await db
+			.select({ ...noteListSelect })
+			.from(notes)
+			.leftJoin(noteTags, eq(notes.id, noteTags.noteId))
+			.leftJoin(tags, eq(noteTags.tagId, tags.id))
+			.where(
+				and(
+					eq(notes.userId, sessionData.user.id),
+					inArray(
+						notes.id,
+						fused.map((hit) => hit.id)
+					),
+					...(broadcastMode ? [publicNoteCondition()] : [])
+				)
+			)
+			.groupBy(notes.id);
+
+		const byId = new Map(rows.map((row) => [row.id, row]));
+		const ordered = fused.flatMap(({ id, score }) => {
+			const row = byId.get(id);
+			if (!row) return [];
+			return [
+				{
+					...row,
+					title: row.title ?? '',
+					content: row.content ?? '',
+					tags: row.tags ? row.tags.split(',') : [],
+					score: Number(score.toFixed(4))
+				}
+			];
+		});
+
+		return {
+			q,
+			mode,
+			semanticAvailable: Boolean(ai),
+			notes: ordered,
+			pagination: { page: 1, limit: 20, total: ordered.length, totalPages: 1 }
+		};
+	}
+
 	if (q && mode === 'semantic' && ai) {
```

注意点:

- `SQL` 型は既に import 済み（`import { ... type SQL } from 'drizzle-orm'`）。
- `inArray` / `noteListSelect` / `noteTags` / `tags` も既存 import で足りる。**新しい import は 1-1 の 1 行だけ。**
- `fused` は最大 20 件（keyword 20 ∪ semantic 30）。`notes.id` の `inArray` は 50 件程度なので Turso のバインド上限に余裕がある。
- 既存のキーワード分岐（`mode === 'keyword'`）と意味検索分岐は**変更しない**。タブから明示的に選べば従来動作のまま残る。

## 2. `src/routes/(app)/home/search/+page.svelte`

```diff
@@
 	type SearchPageData = {
 		notes: Note[];
 		q: string;
-		mode?: 'keyword' | 'semantic';
+		mode?: 'keyword' | 'semantic' | 'hybrid';
 		semanticAvailable?: boolean;
@@
-	const isSemantic = $derived(data.mode === 'semantic');
-	// 意味検索の並びはスコア順なので、クライアント側で並べ替えない
-	const notes = $derived(isSemantic ? rawNotes : sortNotes(rawNotes, sortKey));
+	// 意味・ハイブリッドの並びはスコア順なので、クライアント側で並べ替えない
+	const isRanked = $derived(data.mode === 'semantic' || data.mode === 'hybrid');
+	const notes = $derived(isRanked ? rawNotes : sortNotes(rawNotes, sortKey));
@@
-	function modeLink(mode: 'keyword' | 'semantic') {
+	function modeLink(mode: 'keyword' | 'semantic' | 'hybrid') {
 		const params = new SvelteURLSearchParams();
 		if (data.q) params.set('q', data.q);
-		if (mode === 'semantic') params.set('mode', 'semantic');
-		return `/home/search?${params.toString()}`;
+		params.set('mode', mode);
+		return `/home/search?${params.toString()}`;
 	}
@@
 	function buildPageLink(nextPage: number) {
 		const params = new SvelteURLSearchParams();
 		if (data.q) {
 			params.set('q', data.q);
 		}
+		if (data.mode) {
+			params.set('mode', data.mode);
+		}
 		params.set('page', String(nextPage));
 		return `/home/search?${params.toString()}`;
 	}
```

タブのマークアップ（`{#if data.semanticAvailable}` の中身）:

```diff
@@
 				{#if data.semanticAvailable}
 					<div class="join">
 						<a
 							class="btn btn-xs join-item"
-							class:btn-active={data.mode !== 'semantic'}
-							href={modeLink('keyword')}>キーワード</a
+							class:btn-active={data.mode === 'hybrid'}
+							href={modeLink('hybrid')}>おすすめ</a
 						>
 						<a
 							class="btn btn-xs join-item"
-							class:btn-active={data.mode === 'semantic'}
-							href={modeLink('semantic')}>意味</a
+							class:btn-active={data.mode === 'keyword'}
+							href={modeLink('keyword')}>キーワード</a
+						>
+						<a
+							class="btn btn-xs join-item"
+							class:btn-active={data.mode === 'semantic'}
+							href={modeLink('semantic')}>意味</a
 						>
 					</div>
 				{/if}
-				{#if !isSemantic}
+				{#if !isRanked}
 					<SortSelector bind:value={sortKey} on:sort={handleSort} />
 				{/if}
```

「おすすめ」= hybrid。並べ替えセレクタはスコア順のときは出さない（`isRanked`）。

## 3. 既定モードを hybrid にする範囲

上の差分は「`mode` 未指定なら hybrid」= 既定 hybrid まで含む。段階導入したい場合は
1-2 だけ次のように変えて、UI のタブから明示的に `mode=hybrid` を選ばせられる:

```ts
const mode: 'keyword' | 'semantic' | 'hybrid' =
	requestedMode === 'hybrid' || requestedMode === 'semantic' ? requestedMode : 'keyword';
```

この場合、`+page.svelte` のタブは 3 つ（おすすめ / キーワード / 意味）のままでよい。

## 4. レイテンシ見込み

リクエスト 1 回あたりの往復:

| #   | 処理                                          | 想定     |
| --- | --------------------------------------------- | -------- |
| 1   | LIKE で候補 60 件（id/title/content）         | 5〜20ms  |
| 2   | Workers AI `bge-m3` でクエリ埋め込み          | 30〜80ms |
| 3   | `vector_top_k` + JOIN で上位 30 件            | 10〜30ms |
| 4   | 表示用 notes 取得（id 最大 50 件、タグ JOIN） | 10〜25ms |

合計 **おおよそ 60〜150ms**（Smart Placement 有効・Turso 東京・同一リージョン前提）。
現行の意味検索（2→3→4）に LIKE 1 本が増えるだけで、体感差は小さい。
2 と 1 は独立なので、`Promise.all` で並行化すればさらに 5〜20ms 縮む（上記コードは逐次）。

DB 往復は 3 本（LIKE / ベクトル / 表示用）。2 本に減らすには
`semanticSearch` の SQL にノート列を JOIN して返させる改修が必要で、
これは Embedding 担当のファイルに触るため本計画の範囲外。

## 5. 残課題

- **LIKE のエスケープ**: 既存実装同様 `%` `_` をそのまま埋めている。`q` に `%` が入ると全件一致になる。`escapeLike()` を挟むのは別チケット。
- **複数語の AND/OR**: 現在の LIKE はクエリ全体の部分一致 1 本。`keywordScore` は語ごとに評価するので、
  「サザナミ 検索」のように語順が違うノートは LIKE で拾えない。語ごとの OR に広げると再現率が上がる（候補 60 件の枠と要相談）。
- **ページング**: hybrid は上位 20 件固定。21 件目以降を見たい人は keyword タブへ誘導する。
- **semantic 側の重み調整**: `semanticWeight`（既定 1）と `keywordWeight`（既定 0.05）は実データで
  「タイトル一致が勝ちすぎないか」を見て調整する。数値は `hybrid-search.ts` の定数に集約済み。
- **スコアの見せ方**: `score` は RRF 生値（0〜0.06 程度）。UI に出すなら 0〜100 に正規化するか、
  ソート理由（タイトル一致 / 意味的に近い）をラベル化する方が分かりやすい。
- **`mode=hybrid` の URL 共有**: タブが `mode` を常に付けるので、既存の `?q=...` だけのリンクは hybrid 扱いになる。意図通りか要確認。
