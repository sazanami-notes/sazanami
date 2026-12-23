/**
 * OGP（SNSカード）用の純粋関数。
 *
 * サーバーの load から呼ばれ、結果はそのまま svelte:head の meta に入る。
 * ここには DB や $env に依存する処理を置かない（ユニットテストで検証するため）。
 */

/** カードに出すサイト名。 */
export const OGP_SITE_NAME = 'Sazanami';

/** 画像が無いノート／プロフィールで使う既定画像（static/ 直下）。 */
export const OGP_DEFAULT_IMAGE = '/ogp-default.png';

/** 既定画像の実サイズ。クローラに伝えるために使う。 */
export const OGP_DEFAULT_IMAGE_WIDTH = 1200;
export const OGP_DEFAULT_IMAGE_HEIGHT = 630;

/** description の最大文字数。SNS（X/Facebook）は120文字超で省略することがあるため120に収める。 */
export const OGP_DESCRIPTION_MAX = 120;

/** og:title の最大文字数。長すぎるタイトルでカードが崩れるのを防ぐ。 */
export const OGP_TITLE_MAX = 70;

/** Markdown の画像記法 `![alt](src "title")`。 */
const MARKDOWN_IMAGE = /!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^"']*["'])?\s*\)/g;

/** HTML の `<img src="...">`（Tiptap 経由で混ざる場合がある）。 */
const HTML_IMAGE = /<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi;

/**
 * og:image に使ってよい画像か判定する。
 *
 * - 自前アップロード（`/uploads/...`）は常に許可
 * - 外部URLは画像拡張子で終わるものだけ許可（HTMLページを画像として貼らない）
 * - data: URI や javascript: は除外
 */
export function isUsableOgImage(src: string | null | undefined): boolean {
	if (!src) return false;
	const value = src.trim();
	if (!value) return false;
	if (value.startsWith('//')) return false;
	if (value.startsWith('/uploads/')) return true;
	if (!/^https?:\/\//i.test(value)) return false;
	return /\.(png|jpe?g|gif|webp|avif)(\?[^#]*)?(#.*)?$/i.test(value);
}

/**
 * 本文中の最初の画像URLを返す。見つからなければ null。
 * 返すのは元のURL（絶対URL化は呼び出し側で行う）。
 */
export function extractFirstImage(markdown: string | null | undefined): string | null {
	if (!markdown) return null;

	let best: { index: number; src: string } | null = null;

	for (const match of markdown.matchAll(MARKDOWN_IMAGE)) {
		const src = match[2];
		if (!isUsableOgImage(src)) continue;
		const index = match.index ?? 0;
		if (!best || index < best.index) best = { index, src: src.trim() };
	}

	for (const match of markdown.matchAll(HTML_IMAGE)) {
		const src = match[1];
		if (!isUsableOgImage(src)) continue;
		const index = match.index ?? 0;
		if (!best || index < best.index) best = { index, src: src.trim() };
	}

	return best?.src ?? null;
}

/**
 * Markdown をプレーンテキストにする（description / タイトル補完用）。
 * 見出し記号・強調・リンク・画像・コードブロックなどを落とす。
 */
export function markdownToPlainText(markdown: string | null | undefined): string {
	if (!markdown) return '';

	const text = markdown
		// コードブロックは中身ごと落とす（ソースコードが説明文になるのを避ける）
		.replace(/```[\s\S]*?```/g, ' ')
		.replace(/~~~[\s\S]*?~~~/g, ' ')
		// 画像は alt も含めて落とす
		.replace(MARKDOWN_IMAGE, ' ')
		.replace(HTML_IMAGE, ' ')
		// Wikiリンク `![[file]]` / `[[note|alias]]`
		.replace(/!\[\[([^\]]*)\]\]/g, ' ')
		.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, target: string, alias?: string) =>
			(alias || target).trim()
		)
		// 通常のリンクはリンクテキストだけ残す
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		// GFMテーブル: 区切り行（| --- | --- |）は落とし、行のパイプは空白にして
		// セルの中身だけを読ませる（`| a | b |` がそのまま説明文に出るのを防ぐ）
		.replace(
			/^[^\S\n]*\|?[^\S\n]*:?-{2,}:?[^\S\n]*(\|[^\S\n]*:?-{2,}:?[^\S\n]*)+\|?[^\S\n]*$/gm,
			' '
		)
		.replace(/^[^\S\n]*\|.*$/gm, (row) => row.replace(/\|/g, ' '))
		// 生HTMLタグ
		.replace(/<[^>]+>/g, ' ')
		// 見出し・引用・箇条書き・番号付きリストの行頭記号
		.replace(/^[ \t]*(#{1,6}|>|[-*+]|\d+\.)[ \t]+/gm, '')
		// 水平線
		.replace(/^[ \t]*([-*_])(?:[ \t]*\1){2,}[ \t]*$/gm, ' ')
		// 強調・インラインコード・打ち消し
		.replace(/[*_~`]/g, '')
		.replace(/&nbsp;/g, ' ')
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/\s+/g, ' ')
		.trim();

	return text;
}

/**
 * og:description 用の説明文。Markdownを落として maxLength 文字に丸める。
 * 切り詰めた場合は末尾に「…」を付け、全体が maxLength を超えないようにする。
 */
export function buildOgDescription(
	markdown: string | null | undefined,
	maxLength: number = OGP_DESCRIPTION_MAX
): string {
	const text = markdownToPlainText(markdown);
	if (text.length <= maxLength) return text;
	return `${text.slice(0, Math.max(0, maxLength - 1))}…`;
}

/** 先頭の非空行からタイトルを作る（タイトルが空のノート用）。 */
export function firstLineTitle(
	markdown: string | null | undefined,
	maxLength: number = OGP_TITLE_MAX
): string {
	if (!markdown) return '';
	const line =
		markdown
			.split(/\r?\n/)
			.map((l) => markdownToPlainText(l))
			.find((l) => l.length > 0) ?? '';
	if (line.length <= maxLength) return line;
	return `${line.slice(0, Math.max(0, maxLength - 1))}…`;
}

/** ノートの og:title を決める（タイトル → 本文先頭行 → 無題）。 */
export function buildNoteOgTitle(
	title: string | null | undefined,
	content: string | null | undefined
): string {
	const trimmed = (title ?? '').trim();
	if (trimmed) return trimmed;
	return firstLineTitle(content) || '無題のノート';
}

/**
 * 相対パスを絶対URLにする。origin は request の URL から渡す
 * （BETTER_AUTH_URL は環境ごとにズレるので使わない）。
 */
export function toAbsoluteUrl(origin: string, pathOrUrl: string): string {
	const base = origin.replace(/\/+$/, '');
	try {
		return new URL(pathOrUrl, `${base}/`).href;
	} catch {
		return `${base}/`;
	}
}

/** ノート／プロフィールの画像URL（無ければ既定画像）を絶対URLで返す。 */
export function buildOgImageUrl(origin: string, src: string | null | undefined): string {
	return toAbsoluteUrl(origin, isUsableOgImage(src) ? src!.trim() : OGP_DEFAULT_IMAGE);
}

/** twitter:card の種別。画像があるときだけ大きなカードにする。 */
export function twitterCardFor(src: string | null | undefined): 'summary_large_image' | 'summary' {
	return isUsableOgImage(src) ? 'summary_large_image' : 'summary';
}

/**
 * タイトル入りの動的OGP画像URL（/p/<id>.png）。
 * updatedAt のタイムスタンプをクエリに載せることで、ノート更新時に
 * クローラーのキャッシュを壊さず新しい画像を取る。
 */
export function buildDynamicOgImageUrl(
	origin: string,
	noteId: string,
	updatedAt: Date | string | number | null | undefined
): string {
	const v =
		updatedAt instanceof Date
			? updatedAt.getTime()
			: typeof updatedAt === 'number'
				? updatedAt
				: updatedAt
					? Date.parse(String(updatedAt)) || 0
					: 0;
	const path = `/p/${encodeURIComponent(noteId)}.png`;
	return v ? `${origin.replace(/\/+$/, '')}${path}?v=${v}` : `${origin.replace(/\/+$/, '')}${path}`;
}
