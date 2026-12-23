// ブックマークカードのHTML生成。
// エディタ（TiptapのBookmarkノード）と一覧・タイムライン（markdown-renderer）で
// 同じ見た目になるよう、マークアップをここ1箇所に集約する。
//
// 生成するHTMLは sanitize.ts の許可リスト内（a / span / img + class / data-* / href / src 等）
// に収まるようにしてある。値はすべてエスケープし、URLは http/https のみ通す。
// 見た目は app.css の .md-bookmark-card* が担当する（ダークテーマはdaisyuiのCSS変数で追従）。

export type BookmarkCardData = {
	url: string;
	title?: string | null;
	description?: string | null;
	imageUrl?: string | null;
	siteName?: string | null;
};

/** HTMLエスケープ（属性・本文の両方に使える） */
export function escapeBookmarkHtml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

/** カードにできるURLか（http/httpsのみ） */
export function isBookmarkableUrl(value: unknown): value is string {
	if (typeof value !== 'string' || !value.trim()) return false;
	try {
		const url = new URL(value);
		return url.protocol === 'http:' || url.protocol === 'https:';
	} catch {
		return false;
	}
}

/** 表示用のドメイン（www. は落とす）。壊れたURLは空文字 */
export function getBookmarkDomain(value: string): string {
	try {
		return new URL(value).hostname.replace(/^www\./, '') || '';
	} catch {
		return '';
	}
}

/** 画像URLとして使えるか（javascript: / data: を弾く） */
function safeImageUrl(value: string | null | undefined): string | null {
	if (!value) return null;
	try {
		const url = new URL(value);
		return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
	} catch {
		return null;
	}
}

/**
 * カードのHTMLを組み立てる。
 * 画像が無い場合はドメインの頭文字バッジ＋タイトルだけのコンパクトカードにする。
 */
export function renderBookmarkCardHtml(data: BookmarkCardData): string {
	const url = isBookmarkableUrl(data.url) ? data.url : '';
	if (!url) return '';

	const domain = getBookmarkDomain(url);
	const title = (data.title || '').trim() || domain || url;
	const siteName = (data.siteName || '').trim() || domain;
	const description = (data.description || '').trim();
	const image = safeImageUrl(data.imageUrl);

	const href = escapeBookmarkHtml(url);
	const classes = image ? 'md-bookmark-card' : 'md-bookmark-card md-bookmark-card--compact';

	const media = image
		? `<img class="md-bookmark-card__image" src="${escapeBookmarkHtml(image)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" />`
		: `<span class="md-bookmark-card__badge" aria-hidden="true">${escapeBookmarkHtml(
				(domain || '?').slice(0, 1).toUpperCase()
			)}</span>`;

	const descriptionHtml = description
		? `<span class="md-bookmark-card__desc">${escapeBookmarkHtml(description)}</span>`
		: '';

	return (
		`<a class="${classes}" href="${href}" target="_blank" rel="noopener noreferrer"` +
		` data-bookmark-card="true" data-url="${href}">` +
		media +
		`<span class="md-bookmark-card__body">` +
		`<span class="md-bookmark-card__site">${escapeBookmarkHtml(siteName)}</span>` +
		`<span class="md-bookmark-card__title">${escapeBookmarkHtml(title)}</span>` +
		descriptionHtml +
		`</span>` +
		`</a>`
	);
}

/**
 * Bookmarkノードを保存するMarkdown。本文は普通のリンクのまま（Obsidianで開いてもリンク）。
 * タイトルが無ければURLだけを書く（読み直すと自動リンク→またカードになる）。
 */
export function toBookmarkMarkdown(url: string, title?: string | null): string {
	if (!isBookmarkableUrl(url)) return '';
	// Markdownのリンク先は括弧で閉じるため、URL内の括弧はパーセントエンコードする
	const href = url.replace(/\(/g, '%28').replace(/\)/g, '%29');
	const text = (title || '').trim();
	if (!text) return href;
	// リンクテキスト内の角括弧・バックスラッシュはエスケープする
	return `[${text.replace(/([\\[\]])/g, '\\$1')}](${href})`;
}
