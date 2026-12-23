// src/routes/api/link-title/+server.ts
// エディタにURLを貼った時にページタイトルを取得する内部API（Obsidianの Auto Link Title 相当）。
// セッションCookie必須・同一オリジンからのみ利用する（CORSは付けない）。
//
// SSRF対策（スキーム・内部IP・ポート・名前解決・リダイレクト・タイムアウト・本文サイズ）は
// safe-fetch.ts の fetchHtmlGuarded に集約している（/api/link-preview と共用）。
import { json, type RequestHandler } from '@sveltejs/kit';

import { getSessionCached } from '$lib/server/auth-session';
import { fetchHtmlGuarded, safeFetchStatus } from '$lib/server/safe-fetch';
import { validateTarget } from '$lib/server/url-guard';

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

	// 明らかに不正なURLは取得処理に入る前に弾く（従来のエラー形を保つ）
	const target = validateTarget(raw);
	if (!target.ok) {
		return json({ ok: false, error: target.error }, { status: 400 });
	}

	const result = await fetchHtmlGuarded(target.url.toString());
	if (!result.ok) {
		// HTML以外は「タイトルが取れなかった」だけなので 200 で返す（クライアントはURLをそのまま使う）
		if (result.error === 'not_html') {
			return json({ ok: false, url: result.finalUrl ?? null, title: null });
		}
		return json({ ok: false, error: result.error }, { status: safeFetchStatus(result.error) });
	}

	const title = extractTitle(result.html);
	// タイトルが取れなかった場合も「失敗」として 200 で返す（クライアント側はURLをそのまま使う）
	return json({ ok: title !== null, url: result.finalUrl, title });
};
