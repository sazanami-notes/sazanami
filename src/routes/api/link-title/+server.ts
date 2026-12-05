// src/routes/api/link-title/+server.ts
// エディタにURLを貼った時にページタイトルを取得する内部API（Obsidianの Auto Link Title 相当）。
// セッションCookie必須・同一オリジンからのみ利用する（CORSは付けない）。
//
// SSRF対策の方針:
// - http/https 以外を拒否
// - ホスト名がローカル/内部を指すもの（localhost・*.localhost・*.local・*.internal・
//   プライベートIPv4・ループバック・リンクローカル・マルチキャスト・予約域・
//   IPv6の ::1/fc00::/7/fe80::/10 等）を拒否（url-guard.ts）
// - ポートは 80/443/8080/8443 のみ許可
// - **名前解決も検証する（dns-check.ts）**: Workers では node:dns が使えないため
//   DNS-over-HTTPS で A/AAAA を引き、内部アドレスに解決されるホストは取得しない
// - リダイレクトは手動で追従し、最大 MAX_REDIRECTS 回で打ち切る。
//   各ホップのURLに上記の検証を適用するので、内部ホストへのリダイレクトは
//   そのリクエストを送る前に拒否できる（redirect:'follow' だと最終URLしか検査できず、
//   内部ホストへは既にリクエストが飛んでしまう）
// - タイムアウトはリダイレクトを含めた全体で TIMEOUT_MS（ホップごとではない）
// - 本文は先頭 MAX_BYTES までしか読まない（巨大レスポンス対策）
//
// 残る穴: DoHでの解決と fetch() 内部の解決は別クエリなので、TTL 0 の DNSリバインディングで
// 「プリフライトは公開IP・接続時は内部IP」を返させる攻撃は原理的に塞げない。
// Workers の外向き通信は RFC1918 等へ到達できず、固定アドレスのメタデータAPIも無いため
// 影響は限定的と判断し、上記の多層防御で抑える（詳細は dns-check.ts のコメント）。
import { json, type RequestHandler } from '@sveltejs/kit';

import { getSessionCached } from '$lib/server/auth-session';
import { resolveHostAddresses } from '$lib/server/dns-check';
import { validateTarget } from '$lib/server/url-guard';

/** 本文の読み込み上限（これを超えた分は打ち切る）。タイトルは通常 <head> 先頭にある */
const MAX_BYTES = 64 * 1024;
/** リダイレクトを含めた1リクエスト全体の取得タイムアウト */
const TIMEOUT_MS = 5_000;
/** 追従するリダイレクトの最大回数（無限ループ対策） */
const MAX_REDIRECTS = 5;
/** タイトルの最大文字数 */
const MAX_TITLE_LENGTH = 200;

/** 数値参照を安全に文字へ変換する（不正値は空文字） */
function fromCodePointSafe(code: number): string {
	if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return '';
	try {
		return String.fromCodePoint(code);
	} catch {
		return '';
	}
}

/** HTMLエンティティの最低限のデコード（&amp; は二重デコードを避けるため最後） */
function decodeEntities(input: string): string {
	return input
		.replace(/&#x([0-9a-f]+);/gi, (_match, hex: string) => fromCodePointSafe(parseInt(hex, 16)))
		.replace(/&#(\d+);/g, (_match, dec: string) => fromCodePointSafe(parseInt(dec, 10)))
		.replace(/&nbsp;/g, ' ')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&amp;/g, '&');
}

/** 空白を正規化し、指定文字数（コードポイント単位）に切り詰める */
function normalizeTitle(raw: string): string {
	const text = decodeEntities(raw).replace(/\s+/g, ' ').trim();
	if (!text) return '';
	return Array.from(text).slice(0, MAX_TITLE_LENGTH).join('');
}

/** タグ内の属性値を取り出す */
function getAttribute(tag: string, name: string): string | null {
	const pattern = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i');
	const match = pattern.exec(tag);
	if (!match) return null;
	return match[1] ?? match[2] ?? match[3] ?? null;
}

/** og:title を優先し、無ければ <title> を返す。見つからなければ null */
function extractTitle(html: string): string | null {
	for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
		const key = (getAttribute(tag, 'property') ?? getAttribute(tag, 'name') ?? '').toLowerCase();
		if (key !== 'og:title') continue;
		const title = normalizeTitle(getAttribute(tag, 'content') ?? '');
		if (title) return title;
	}

	const match = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
	if (match) {
		// <title> 内にタグが混ざることは稀だが、念のため除去する
		const title = normalizeTitle(match[1].replace(/<[^>]*>/g, ' '));
		if (title) return title;
	}

	return null;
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

export const GET: RequestHandler = async ({ request, url }) => {
	// セッションCookie必須（外部トークンからの利用は想定しない）
	const session = await getSessionCached(request.headers);
	if (!session) {
		return json({ ok: false, error: 'unauthorized' }, { status: 401 });
	}

	const raw = url.searchParams.get('url');
	if (!raw) {
		return json({ ok: false, error: 'invalid_url' }, { status: 400 });
	}

	const target = validateTarget(raw);
	if (!target.ok) {
		return json({ ok: false, error: target.error }, { status: 400 });
	}

	const controller = new AbortController();
	// タイムアウトはリダイレクト全体で1本。ホップごとに張り直すと
	// 遅いリダイレクトを並べるだけで取得時間を伸ばせてしまう。
	const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

	try {
		let current = target.url;
		let res: Response | null = null;

		// リダイレクトを手動で追従する。'follow' だと内部ホスト宛の Location でも
		// リクエストが送出されてから最終URLしか検査できないため、必ず各ホップを
		// validateTarget と名前解決の検証に通す。
		for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
			// 名前解決のプリフライト（内部アドレスに解決されるホストは取得しない）
			const resolved = await resolveHostAddresses(current.hostname, {
				signal: controller.signal
			});
			if (!resolved.ok) {
				const status = resolved.reason === 'blocked_host' ? 400 : 502;
				return json({ ok: false, error: resolved.reason }, { status });
			}

			res = await fetch(current.toString(), {
				redirect: 'manual',
				signal: controller.signal,
				headers: {
					accept: 'text/html,application/xhtml+xml',
					'user-agent': 'SazanamiBot/0.1 (+https://sazanami.kaedesato.work)'
				}
			});

			const isRedirect = [301, 302, 303, 307, 308].includes(res.status);
			const location = isRedirect ? res.headers.get('location') : null;
			if (!location) break;

			// 本文は不要なので破棄して接続を解放する
			await res.body?.cancel().catch(() => {});

			if (hop === MAX_REDIRECTS) {
				return json({ ok: false, error: 'too_many_redirects' }, { status: 400 });
			}

			let next: URL;
			try {
				next = new URL(location, current);
			} catch {
				return json({ ok: false, error: 'invalid_url' }, { status: 400 });
			}

			// リダイレクト先も同じSSRF検証を通す（プロトコル・ポート・ホスト）
			const checked = validateTarget(next.toString());
			if (!checked.ok) {
				return json({ ok: false, error: checked.error }, { status: 400 });
			}
			current = checked.url;
			res = null;
		}

		if (!res) {
			return json({ ok: false, error: 'fetch_failed' }, { status: 502 });
		}

		const finalUrl = current.toString();

		// HTML以外（画像・PDF等）はタイトルを取らない
		const contentType = res.headers.get('content-type') ?? '';
		if (contentType && !/html|xhtml/i.test(contentType)) {
			return json({ ok: false, url: finalUrl, title: null });
		}

		const title = extractTitle(await readBodyLimited(res, MAX_BYTES));
		// タイトルが取れなかった場合も「失敗」として 200 で返す（クライアント側はURLをそのまま使う）
		return json({ ok: title !== null, url: finalUrl, title });
	} catch (error) {
		console.error('link-title fetch failed:', error);
		return json({ ok: false, error: 'fetch_failed' }, { status: 502 });
	} finally {
		clearTimeout(timer);
	}
};
