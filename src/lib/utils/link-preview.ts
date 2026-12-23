// ブックマークカード用のOGP取得（クライアント側ヘルパー）。
// 取得は自前の /api/link-preview 経由（相手サイトのCORS制約を避けるため）。
//
// キャッシュ:
// - 同じURLを何度もカード化しても毎回APIを叩かないよう、結果（失敗＝nullも含む）を
//   メモリに保持する。サーバー側にも24時間のDBキャッシュがあるので二重に効く。
// - 同時に同じURLの取得が走った場合は in-flight の Promise を共有する。

/** クライアント側キャッシュの有効期間 */
const CACHE_TTL_MS = 30 * 60 * 1000;
/** キャッシュするURL数の上限（超えたら古い順に捨てる） */
const CACHE_MAX_ENTRIES = 200;

export type LinkPreviewData = {
	url: string;
	title: string | null;
	description: string | null;
	imageUrl: string | null;
	siteName: string | null;
};

type CacheEntry = { value: LinkPreviewData | null; expiresAt: number };

const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<LinkPreviewData | null>>();

/** 文字列フィールドを整える（型・長さ・スキームの防御。サーバー側の検証と二重にする） */
function normalizeField(value: unknown, maxLength: number): string | null {
	if (typeof value !== 'string') return null;
	const text = value.replace(/\s+/g, ' ').trim();
	if (!text) return null;
	return Array.from(text).slice(0, maxLength).join('');
}

function normalizeImageUrl(value: unknown): string | null {
	const text = normalizeField(value, 2_000);
	if (!text) return null;
	try {
		const url = new URL(text);
		return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
	} catch {
		return null;
	}
}

/** APIレスポンスを安全な形に整える（壊れた値は null） */
export function normalizeLinkPreview(raw: unknown, fallbackUrl: string): LinkPreviewData | null {
	if (!raw || typeof raw !== 'object') return null;
	const value = raw as Record<string, unknown>;
	const title = normalizeField(value.title, 200);
	const description = normalizeField(value.description, 300);
	const imageUrl = normalizeImageUrl(value.imageUrl);
	const siteName = normalizeField(value.siteName, 100);
	const url = normalizeField(value.url, 2_048) ?? fallbackUrl;

	if (!title && !description && !imageUrl && !siteName) return null;
	return { url, title, description, imageUrl, siteName };
}

/** キャッシュ済みの値（未取得・期限切れは undefined） */
export function peekLinkPreview(url: string): LinkPreviewData | null | undefined {
	const cached = cache.get(url);
	if (!cached) return undefined;
	if (cached.expiresAt <= Date.now()) {
		cache.delete(url);
		return undefined;
	}
	return cached.value;
}

/** 1件だけキャッシュに入れる（エディタで取得済みの結果をノードビューと共有する） */
export function rememberLinkPreview(url: string, value: LinkPreviewData | null): void {
	if (cache.size >= CACHE_MAX_ENTRIES) {
		const oldest = cache.keys().next().value;
		if (oldest !== undefined) cache.delete(oldest);
	}
	cache.set(url, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

/**
 * OGPを取得する。取得できなければ null（呼び出し側はコンパクトカード／普通のリンクに戻す）。
 * 例外は投げない（貼り付け・表示を止めない）。
 */
export async function fetchLinkPreview(url: string): Promise<LinkPreviewData | null> {
	const cached = cache.get(url);
	if (cached && cached.expiresAt > Date.now()) return cached.value;
	if (cached) cache.delete(url);

	const pending = inFlight.get(url);
	if (pending) return pending;

	const task = (async (): Promise<LinkPreviewData | null> => {
		try {
			const res = await fetch(`/api/link-preview?url=${encodeURIComponent(url)}`);
			if (!res.ok) return null;
			const data = (await res.json()) as { ok?: boolean; preview?: unknown };
			if (!data?.ok) return null;
			return normalizeLinkPreview(data.preview, url);
		} catch {
			return null;
		} finally {
			inFlight.delete(url);
		}
	})();

	inFlight.set(url, task);
	const value = await task;
	rememberLinkPreview(url, value);
	return value;
}

/** テスト用: キャッシュを空にする */
export function clearLinkPreviewCache(): void {
	cache.clear();
	inFlight.clear();
}
