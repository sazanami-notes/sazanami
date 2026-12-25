// src/service-worker.ts
// 戦略（2026-12-12改訂）:
// - 静的アセット（/_app/ とビルド成果物・static配下）: Cache First
// - ナビゲーション（HTML）と SvelteKit のデータ（__data.json）: Stale-While-Revalidate 風。
//   「キャッシュがあれば、ネットワークが2.5秒以内に返れば最新を返し、遅ければキャッシュを即返す」。
//   裏でネットワークは継続してキャッシュを更新する。オフライン時はキャッシュを返す。
//   → 再訪・戻る/進む・オフライン閲覧が速い。書き込み後は SvelteKit の invalidateAll が
//      新しい __data.json を要求し、ネットワークが速ければ最新が返るので一覧も更新される。
// - /api/auth/*: SWを一切通さない（キャッシュされた未ログイン応答でログインループになるため）
// - その他の /api GET: Network First → オフライン時はキャッシュ
// - 非GET: そのまま通す（オフラインでの書き込みキューは未実装＝次の段階）
//
// 認証込みHTMLをキャッシュする点はシングルユーザー用途として許容する。
// ただし /login とリダイレクト/エラー応答はキャッシュしない。

import { build, files, version } from '$service-worker';

const ASSET_CACHE = `sazanami-asset-${version}`;
const PAGE_CACHE = `sazanami-page-${version}`;
const API_CACHE = `sazanami-api-${version}`;

const ASSETS_TO_CACHE = [...build, ...files];

/** ネットワークがこの時間内に返らなければキャッシュを使う */
const STALE_FALLBACK_MS = 2500;

/**
 * SvelteKit は __data.json のURLに毎回 `?x-sveltekit-invalidated=001` のように
 * 無効化フラグをクエリで付ける（値は画面によって変わる）。そのままキャッシュキーに
 * すると同じページでもヒットしなくなるため、キーからは取り除く。
 */
const INVALIDATED_PARAM = 'x-sveltekit-invalidated';

function cacheKeyFor(request: Request): Request | string {
	const url = new URL(request.url);
	if (url.pathname.endsWith('__data.json') && url.searchParams.has(INVALIDATED_PARAM)) {
		url.searchParams.delete(INVALIDATED_PARAM);
		return url.toString();
	}
	return request;
}

/** 書き込み後の再取得（無効化フラグが立っている）か */
function isInvalidatedRequest(request: Request): boolean {
	const value = new URL(request.url).searchParams.get(INVALIDATED_PARAM) ?? '';
	return value.includes('1');
}

declare let self: ServiceWorkerGlobalScope;

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(ASSET_CACHE)
			.then((cache) => cache.addAll(ASSETS_TO_CACHE))
			.catch((error) => {
				console.error('[Service Worker] Failed to cache static assets:', error);
			})
	);
	self.skipWaiting();
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((names) =>
				Promise.all(
					names
						.filter((name) => ![ASSET_CACHE, PAGE_CACHE, API_CACHE].includes(name))
						.map((name) => caches.delete(name))
				)
			)
	);
	self.clients.claim();
});

/** キャッシュしてよい応答か（redirect・認証エラー・ログイン画面は保存しない） */
function isCacheable(requestUrl: URL, response: Response): boolean {
	if (!response || response.status !== 200) return false;
	if (response.type !== 'basic') return false;
	const path = requestUrl.pathname;
	if (path === '/login' || path.startsWith('/login/')) return false;
	if (path === '/confirm-email-change' || path.startsWith('/confirm-email-change/')) return false;
	if (path.startsWith('/api/auth/')) return false;
	return true;
}

/**
 * キャッシュがあれば即返し、裏でネットワークから更新する（stale-while-revalidate）。
 * ただし書き込み後の再取得（SvelteKit の invalidateAll が付ける
 * `x-sveltekit-invalidated` ヘッダー付きリクエスト）は最新を待つ。
 * キャッシュが無ければ素直にネットワークを待つ。
 */
async function staleWhileRevalidate(
	request: Request,
	cacheName: string,
	fallbackMs = STALE_FALLBACK_MS,
	waitUntil?: (p: Promise<unknown>) => void
): Promise<Response | null> {
	const key = cacheKeyFor(request);
	const cache = await caches.open(cacheName);
	const cached = await cache.match(key);

	const network = fetch(request)
		.then((response) => {
			if (isCacheable(new URL(request.url), response)) {
				cache.put(key, response.clone());
			}
			return response;
		})
		.catch(() => null);
	waitUntil?.(network);

	if (!cached) {
		return network;
	}

	// 書き込み直後の再取得は最新を優先（タイムアウトしたらキャッシュ）
	if (isInvalidatedRequest(request)) {
		const winner = await Promise.race([
			network,
			new Promise<null>((resolve) => setTimeout(() => resolve(null), fallbackMs))
		]);
		return winner ?? cached;
	}

	// それ以外（通常の遷移・再訪）はキャッシュを即返す
	return cached;
}

self.addEventListener('fetch', (event) => {
	const request = event.request;
	const requestUrl = new URL(request.url);

	// 同一オリジンのみ処理
	if (requestUrl.origin !== self.location.origin) return;

	// 認証まわりは素通し（キャッシュされた未ログイン応答を返さない）
	if (requestUrl.pathname.startsWith('/api/auth/')) return;

	// ナビゲーション（ページHTML）: キャッシュ併用＋オフライン時は簡易ページ
	if (request.mode === 'navigate') {
		event.respondWith(
			staleWhileRevalidate(request, PAGE_CACHE, STALE_FALLBACK_MS, (p) => event.waitUntil(p)).then(
				(response) =>
					response ??
					new Response(
						'<!doctype html><meta charset="utf-8"><title>オフライン</title><p style="font-family:system-ui;padding:2rem">オフラインです。接続が戻ったら再読み込みしてください。</p>',
						{ status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } }
					)
			)
		);
		return;
	}

	// SvelteKit のデータ（__data.json）: ページと同じ扱い
	if (requestUrl.pathname.endsWith('__data.json')) {
		event.respondWith(
			staleWhileRevalidate(request, PAGE_CACHE, STALE_FALLBACK_MS, (p) => event.waitUntil(p)).then(
				(response) =>
					response ??
					new Response(JSON.stringify({ message: 'You are offline' }), {
						status: 503,
						headers: { 'content-type': 'application/json' }
					})
			)
		);
		return;
	}

	// API GET: Network First → オフライン時はキャッシュ
	if (requestUrl.pathname.startsWith('/api/')) {
		if (request.method !== 'GET') return;
		event.respondWith(
			fetch(request)
				.then((response) => {
					if (response.status === 200) {
						const copy = response.clone();
						caches.open(API_CACHE).then((cache) => cache.put(request, copy));
					}
					return response;
				})
				.catch(async () => {
					const cached = await caches.match(request);
					if (cached) return cached;
					return new Response(JSON.stringify({ message: 'You are offline' }), {
						status: 503,
						statusText: 'Service Unavailable',
						headers: { 'Content-Type': 'application/json' }
					});
				})
		);
		return;
	}

	// それ以外（JS/CSS/画像など）: Cache First
	// ページHTMLをここで拾わないよう、/_app/ と拡張子付きだけを対象にする
	const isAsset =
		requestUrl.pathname.startsWith('/_app/') || /\.[a-z0-9]+$/i.test(requestUrl.pathname);
	if (!isAsset) return;

	event.respondWith(
		caches.match(request).then((cachedResponse) => {
			if (cachedResponse) return cachedResponse;
			return fetch(request).then((response) => {
				if (!response || response.status !== 200 || response.type !== 'basic') return response;
				const copy = response.clone();
				caches.open(ASSET_CACHE).then((cache) => cache.put(request, copy));
				return response;
			});
		})
	);
});
