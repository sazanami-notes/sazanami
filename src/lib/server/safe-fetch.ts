// 取得対象URLをSSRF対策つきで取りに行く共通処理（/api/link-title と /api/link-preview が使う）。
//
// 方針（詳細な背景は dns-check.ts / url-guard.ts のコメント参照）:
// - http/https 以外・内部ホスト・許可外ポートを拒否（url-guard.ts）
// - 名前解決も検証する（dns-check.ts のDoHプリフライト）
// - リダイレクトは手動で追従し、各ホップのURLに同じ検証を通す
//   （redirect:'follow' だと最終URLしか検査できず、内部ホストへは既にリクエストが飛ぶ）
// - タイムアウトはリダイレクトを含めた全体で1本
// - 本文は先頭 maxBytes までしか読まない（巨大レスポンス対策）
// - HTML以外（画像・PDF等）は本文を読まずに not_html を返す
//
// 残る穴: DoHでの解決と fetch() 内部の解決は別クエリなので、TTL 0 の DNSリバインディングで
// 「プリフライトは公開IP・接続時は内部IP」を返させる攻撃は原理的に塞げない。Workers の
// 外向き通信は RFC1918 等へ到達できないため、多層防御でリスクを抑える方針を取る。

import { resolveHostAddresses } from './dns-check';
import { validateTarget } from './url-guard';

/** 本文の読み込み上限の既定値。OGP・タイトルは通常 <head> 先頭にある */
export const DEFAULT_MAX_BYTES = 64 * 1024;
/** リダイレクトを含めた1リクエスト全体の取得タイムアウト */
export const DEFAULT_TIMEOUT_MS = 5_000;
/** 追従するリダイレクトの最大回数（無限ループ対策） */
export const DEFAULT_MAX_REDIRECTS = 5;

export type SafeFetchError =
	| 'invalid_url'
	| 'blocked_host'
	| 'blocked_port'
	| 'too_many_redirects'
	| 'resolve_failed'
	| 'fetch_failed'
	| 'not_html';

export type SafeFetchResult =
	| { ok: true; finalUrl: string; html: string }
	| { ok: false; error: SafeFetchError; finalUrl?: string };

export type SafeFetchOptions = {
	/** 本文の読み込み上限（バイト） */
	maxBytes?: number;
	/** 取得全体のタイムアウト（ミリ秒） */
	timeoutMs?: number;
	/** 追従するリダイレクトの最大回数 */
	maxRedirects?: number;
};

/** エラーをHTTPステータスに落とす（HTML以外は呼び出し側で扱いが違うので含めない） */
export function safeFetchStatus(error: SafeFetchError): number {
	switch (error) {
		case 'blocked_host':
		case 'invalid_url':
		case 'blocked_port':
		case 'too_many_redirects':
			return 400;
		case 'not_html':
			return 415;
		default:
			return 502;
	}
}

/** レスポンス本文を上限バイト数まで読む */
async function readBodyLimited(res: Response, maxBytes: number): Promise<string> {
	const body = res.body;
	if (!body) return '';

	const reader = body.getReader();
	const chunks: Uint8Array[] = [];
	let total = 0;
	try {
		while (total < maxBytes) {
			const { done, value } = await reader.read();
			if (done) break;
			if (!value || value.byteLength === 0) continue;
			const remaining = maxBytes - total;
			const chunk = value.byteLength > remaining ? value.subarray(0, remaining) : value;
			chunks.push(chunk);
			total += chunk.byteLength;
		}
	} finally {
		await reader.cancel().catch(() => {});
	}

	const merged = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		merged.set(chunk, offset);
		offset += chunk.byteLength;
	}

	const charset = /charset\s*=\s*"?([\w-]+)/i.exec(res.headers.get('content-type') ?? '')?.[1];
	let decoder: TextDecoder;
	try {
		decoder = new TextDecoder(charset ?? 'utf-8');
	} catch {
		decoder = new TextDecoder('utf-8');
	}
	return decoder.decode(merged);
}

/**
 * URLを検証してからHTMLを取得する。例外は投げない（呼び出し側は error を見て分岐する）。
 * 成功時はリダイレクト後の最終URLも返す（相対URLの解決に使う）。
 */
export async function fetchHtmlGuarded(
	rawUrl: string,
	options: SafeFetchOptions = {}
): Promise<SafeFetchResult> {
	const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
	const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
	const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS;

	const target = validateTarget(rawUrl);
	if (!target.ok) {
		return { ok: false, error: target.error };
	}

	const controller = new AbortController();
	// タイムアウトはリダイレクト全体で1本。ホップごとに張り直すと
	// 遅いリダイレクトを並べるだけで取得時間を伸ばせてしまう。
	const timer = setTimeout(() => controller.abort(), timeoutMs);

	try {
		let current = target.url;
		let res: Response | null = null;

		for (let hop = 0; hop <= maxRedirects; hop += 1) {
			// 名前解決のプリフライト（内部アドレスに解決されるホストは取得しない）
			const resolved = await resolveHostAddresses(current.hostname, {
				signal: controller.signal
			});
			if (!resolved.ok) {
				return { ok: false, error: resolved.reason };
			}

			res = await fetch(current.toString(), {
				redirect: 'manual',
				signal: controller.signal,
				headers: {
					accept: 'text/html,application/xhtml+xml',
					'user-agent': 'SazanamiBot/0.1 (+https://sazanami-note.app)'
				}
			});

			const isRedirect = [301, 302, 303, 307, 308].includes(res.status);
			const location = isRedirect ? res.headers.get('location') : null;
			if (!location) break;

			// 本文は不要なので破棄して接続を解放する
			await res.body?.cancel().catch(() => {});

			if (hop === maxRedirects) {
				return { ok: false, error: 'too_many_redirects' };
			}

			let next: URL;
			try {
				next = new URL(location, current);
			} catch {
				return { ok: false, error: 'invalid_url' };
			}

			// リダイレクト先も同じSSRF検証を通す（プロトコル・ポート・ホスト）
			const checked = validateTarget(next.toString());
			if (!checked.ok) {
				return { ok: false, error: checked.error };
			}
			current = checked.url;
			res = null;
		}

		if (!res) {
			return { ok: false, error: 'fetch_failed' };
		}

		const finalUrl = current.toString();

		// HTML以外（画像・PDF等）は本文を読まない（巨大バイナリを掴まない）
		const contentType = res.headers.get('content-type') ?? '';
		if (contentType && !/html|xhtml/i.test(contentType)) {
			await res.body?.cancel().catch(() => {});
			return { ok: false, error: 'not_html', finalUrl };
		}

		const html = await readBodyLimited(res, maxBytes);
		return { ok: true, finalUrl, html };
	} catch (error) {
		console.error('guarded fetch failed:', error);
		return { ok: false, error: 'fetch_failed' };
	} finally {
		clearTimeout(timer);
	}
}
