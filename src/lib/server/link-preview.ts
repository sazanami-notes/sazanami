// OGP（Open Graph Protocol）の抽出。ネットワークには触らない純粋関数だけを置く。
//
// 優先順位:
//   タイトル      og:title > twitter:title > <title>
//   説明          og:description > twitter:description > <meta name="description">
//   画像          og:image > og:image:url > og:image:secure_url > twitter:image > twitter:image:src
//   サイト名      og:site_name > ホスト名
//
// 画像URLは相対指定（/og.png 等）が珍しくないので、取得元の最終URLを基準に解決する。
// javascript: / data: 等のスキームは画像として使わない（<img src> に入るため）。

/** 各フィールドの上限（保存・表示の両方で膨らまないようにする） */
export const MAX_TITLE_LENGTH = 200;
export const MAX_DESCRIPTION_LENGTH = 300;
export const MAX_SITE_NAME_LENGTH = 100;
export const MAX_IMAGE_URL_LENGTH = 2_000;

export type LinkPreview = {
	/** 取得元（リダイレクト後の最終URL） */
	url: string;
	title: string | null;
	description: string | null;
	imageUrl: string | null;
	siteName: string | null;
};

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
export function decodeHtmlEntities(input: string): string {
	return input
		.replace(/&#x([0-9a-f]+);/gi, (_match, hex: string) => fromCodePointSafe(parseInt(hex, 16)))
		.replace(/&#(\d+);/g, (_match, dec: string) => fromCodePointSafe(parseInt(dec, 10)))
		.replace(/&nbsp;/g, ' ')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;|&apos;/g, "'")
		.replace(/&amp;/g, '&');
}

/** 空白を正規化し、指定文字数（コードポイント単位）に切り詰める */
export function normalizeText(value: string | null | undefined, maxLength: number): string | null {
	if (!value) return null;
	const text = decodeHtmlEntities(value).replace(/\s+/g, ' ').trim();
	if (!text) return null;
	return Array.from(text).slice(0, maxLength).join('');
}

/** タグ内の属性値を取り出す（属性の順序に依存しない） */
export function getTagAttribute(tag: string, name: string): string | null {
	const pattern = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i');
	const match = pattern.exec(tag);
	if (!match) return null;
	return match[1] ?? match[2] ?? match[3] ?? null;
}

/** <meta> タグを property/name → content の辞書にする（同じキーは最初の非空を採用） */
function collectMeta(html: string): Map<string, string> {
	const map = new Map<string, string>();
	for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
		const key = (getTagAttribute(tag, 'property') ?? getTagAttribute(tag, 'name') ?? '')
			.toLowerCase()
			.trim();
		if (!key || map.has(key)) continue;
		const content = getTagAttribute(tag, 'content');
		if (!content) continue;
		map.set(key, content);
	}
	return map;
}

/** 画像URLを絶対URLにする。http/https以外・壊れたURL・長すぎるURLは null */
export function resolveImageUrl(value: string | null | undefined, baseUrl: string): string | null {
	if (!value) return null;
	// エンティティ（&amp; 等）を戻してから解決する。URLは切り詰めると壊れるので、
	// 長すぎる場合は切り詰めずに捨てる。
	const raw = decodeHtmlEntities(value).trim();
	if (!raw || /\s/.test(raw)) return null;
	if (Array.from(raw).length > MAX_IMAGE_URL_LENGTH) return null;
	let url: URL;
	try {
		url = new URL(raw, baseUrl);
	} catch {
		return null;
	}
	if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
	const href = url.toString();
	return href.length > MAX_IMAGE_URL_LENGTH ? null : href;
}

/** ホスト名ベースのサイト名（www. は落とす） */
export function hostnameLabel(baseUrl: string): string | null {
	try {
		return new URL(baseUrl).hostname.replace(/^www\./, '') || null;
	} catch {
		return null;
	}
}

/**
 * HTMLからOGPを抽出する。baseUrl は相対URLの解決と最終URLの記録に使う。
 * どのフィールドも取れなくても例外は投げない（呼び出し側は null を見てフォールバックする）。
 */
export function parseLinkPreview(html: string, baseUrl: string): LinkPreview {
	const meta = collectMeta(html);

	const title =
		normalizeText(meta.get('og:title'), MAX_TITLE_LENGTH) ??
		normalizeText(meta.get('twitter:title'), MAX_TITLE_LENGTH) ??
		(() => {
			const match = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
			if (!match) return null;
			// <title> 内にタグが混ざることは稀だが、念のため除去する
			return normalizeText(match[1].replace(/<[^>]*>/g, ' '), MAX_TITLE_LENGTH);
		})();

	const description =
		normalizeText(meta.get('og:description'), MAX_DESCRIPTION_LENGTH) ??
		normalizeText(meta.get('twitter:description'), MAX_DESCRIPTION_LENGTH) ??
		normalizeText(meta.get('description'), MAX_DESCRIPTION_LENGTH);

	const imageUrl =
		resolveImageUrl(meta.get('og:image'), baseUrl) ??
		resolveImageUrl(meta.get('og:image:url'), baseUrl) ??
		resolveImageUrl(meta.get('og:image:secure_url'), baseUrl) ??
		resolveImageUrl(meta.get('twitter:image'), baseUrl) ??
		resolveImageUrl(meta.get('twitter:image:src'), baseUrl);

	const declaredSiteName = normalizeText(meta.get('og:site_name'), MAX_SITE_NAME_LENGTH);
	const siteName = declaredSiteName ?? hostnameLabel(baseUrl);

	return {
		url: baseUrl,
		title,
		description,
		imageUrl,
		siteName
	};
}
