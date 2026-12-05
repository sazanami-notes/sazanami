// 貼り付けたURLのページタイトルを取得するクライアント側ヘルパー。
// 取得は自前の /api/link-title（Workers側プロキシ）経由で行う。ブラウザから
// 直接 fetch すると相手サイトの CORS 制約で読めないため。
//
// キャッシュ:
// - 同じURLを何度も貼り付けた時に毎回APIを叩かないよう、結果（失敗＝nullも含む）を
//   メモリに保持する。TTL付き・件数上限付きで、長いセッションでも増え続けない。
// - 同時に同じURLの取得が走った場合は in-flight の Promise を共有する。

/** 取得成功/失敗を保持する時間 */
const CACHE_TTL_MS = 30 * 60 * 1000;
/** キャッシュするURL数の上限（超えたら古い順に捨てる） */
const CACHE_MAX_ENTRIES = 100;
/** サーバー側の上限と揃えたタイトル最大文字数 */
const MAX_TITLE_LENGTH = 200;

type CacheEntry = { title: string | null; expiresAt: number };

const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<string | null>>();

/** タイトルとして使える形に整える（空白正規化・長さ制限）。使えなければ null */
export function normalizeLinkTitle(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const text = value.replace(/\s+/g, ' ').trim();
	if (!text) return null;
	return Array.from(text).slice(0, MAX_TITLE_LENGTH).join('');
}

/**
 * URLのページタイトルを取得する。取得できなければ null（呼び出し側はURLのまま扱う）。
 * 例外は投げない（貼り付け処理を止めない）。
 */
export async function fetchLinkTitle(url: string): Promise<string | null> {
	const now = Date.now();
	const cached = cache.get(url);
	if (cached && cached.expiresAt > now) return cached.title;
	if (cached) cache.delete(url);

	const pending = inFlight.get(url);
	if (pending) return pending;

	const task = (async (): Promise<string | null> => {
		try {
			const res = await fetch(`/api/link-title?url=${encodeURIComponent(url)}`);
			if (!res.ok) return null;
			const data = (await res.json()) as { ok?: boolean; title?: unknown };
			if (!data?.ok) return null;
			return normalizeLinkTitle(data.title);
		} catch {
			return null;
		} finally {
			inFlight.delete(url);
		}
	})();

	inFlight.set(url, task);
	const title = await task;

	// 上限を超えたら最も古いエントリを捨てる（Mapは挿入順を保つ）
	if (cache.size >= CACHE_MAX_ENTRIES) {
		const oldest = cache.keys().next().value;
		if (oldest !== undefined) cache.delete(oldest);
	}
	cache.set(url, { title, expiresAt: Date.now() + CACHE_TTL_MS });

	return title;
}

/** テスト用: キャッシュを空にする */
export function clearLinkTitleCache(): void {
	cache.clear();
	inFlight.clear();
}
