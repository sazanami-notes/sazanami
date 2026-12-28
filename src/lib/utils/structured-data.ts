/**
 * 構造化データ（JSON-LD）と canonical URL の純粋関数。
 *
 * サーバーの load / ページの svelte:head から呼ばれ、結果はそのまま
 * <link rel="canonical"> や <script type="application/ld+json"> に入る。
 * DB や $env に依存する処理は置かない（ユニットテストで検証するため）。
 */

/** 構造化データに載せるサイト名。 */
export const STRUCTURED_DATA_SITE_NAME = 'Sazanami';

/** そのまま公開ページとして扱うパス。クエリは含めない。 */
const PUBLIC_EXACT_PATHS = new Set(['/', '/about', '/terms', '/privacy', '/docs', '/explore']);

/**
 * 1セグメントの URL でも公開プロフィール（/[username]）ではないもの。
 * アプリ本体のルート・認証ページ・静的ファイル・API を除外する。
 */
const RESERVED_SINGLE_SEGMENTS = new Set([
	'home',
	'settings',
	'themes',
	'about',
	'terms',
	'privacy',
	'docs',
	'explore',
	'p',
	'api',
	'uploads',
	'login',
	'reset-password',
	'confirm-email-change'
]);

/** 公開ノート /p/[id]（1セグメントのID）。 */
const NOTE_PATH = /^\/p\/[^/]+$/;

/** 公開プロフィール /[username] の1セグメント（ユーザー名の規則と同じ）。 */
const USERNAME_SEGMENT = /^[A-Za-z0-9_-]+$/;

/**
 * pathname を正規化する。クエリ・ハッシュを落とし、末尾スラッシュを取り除く。
 * ルート "/" だけは末尾スラッシュを残す。
 */
export function normalizePathname(pathname: string | null | undefined): string {
	let value = (pathname ?? '/').split(/[?#]/, 1)[0] || '/';
	if (!value.startsWith('/')) value = `/${value}`;
	value = value.replace(/\/+$/, '');
	return value === '' ? '/' : value;
}

/**
 * canonical URL を出してよい公開ページか判定する。
 * 認証ページ（/home 配下・/login・/settings 等）は false。
 */
export function isPublicPath(pathname: string | null | undefined): boolean {
	const normalized = normalizePathname(pathname);
	if (PUBLIC_EXACT_PATHS.has(normalized)) return true;
	if (NOTE_PATH.test(normalized)) return true;
	const single = normalized.slice(1);
	if (
		!normalized.includes('/', 1) &&
		USERNAME_SEGMENT.test(single) &&
		!RESERVED_SINGLE_SEGMENTS.has(single)
	) {
		return true;
	}
	return false;
}

/**
 * 公開ページの canonical URL を作る（origin + pathname のみ・クエリなし・末尾スラッシュなし）。
 * 公開ページでなければ null を返す（canonical を出さない）。
 */
export function buildCanonicalUrl(
	origin: string,
	pathname: string | null | undefined
): string | null {
	const base = (origin ?? '').replace(/\/+$/, '');
	const normalized = normalizePathname(pathname);
	if (!base || !isPublicPath(normalized)) return null;
	return `${base}${normalized}`;
}

/** Date / ISO文字列を ISO 8601 に揃える。不正値は null。 */
export function toIsoDate(value: Date | string | null | undefined): string | null {
	if (value === null || value === undefined) return null;
	const date = value instanceof Date ? value : new Date(value);
	return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export type BlogPostingInput = {
	title: string;
	description: string;
	datePublished?: Date | string | null;
	dateModified?: Date | string | null;
	authorName: string;
	authorUrl?: string;
	image: string;
	url: string;
};

/** 公開ノート /p/[id] の BlogPosting 構造化データ。 */
export function buildBlogPostingJsonLd(input: BlogPostingInput) {
	const datePublished = toIsoDate(input.datePublished);
	const dateModified = toIsoDate(input.dateModified);
	return {
		'@context': 'https://schema.org',
		'@type': 'BlogPosting',
		headline: input.title,
		description: input.description,
		...(datePublished ? { datePublished } : {}),
		...(dateModified ? { dateModified } : {}),
		author: {
			'@type': 'Person',
			name: input.authorName,
			...(input.authorUrl ? { url: input.authorUrl } : {})
		},
		image: input.image,
		url: input.url,
		mainEntityOfPage: {
			'@type': 'WebPage',
			'@id': input.url
		}
	};
}

export type BreadcrumbItem = {
	name: string;
	url: string;
};

/** パンくずリスト（Home → 著者プロフィール → ノート 等）。 */
export function buildBreadcrumbListJsonLd(items: BreadcrumbItem[]) {
	return {
		'@context': 'https://schema.org',
		'@type': 'BreadcrumbList',
		itemListElement: items.map((item, index) => ({
			'@type': 'ListItem',
			position: index + 1,
			name: item.name,
			item: item.url
		}))
	};
}

export type ProfilePageInput = {
	name: string;
	url: string;
	description?: string;
};

/** プロフィール /[username] の ProfilePage 構造化データ。 */
export function buildProfilePageJsonLd(input: ProfilePageInput) {
	return {
		'@context': 'https://schema.org',
		'@type': 'ProfilePage',
		url: input.url,
		...(input.description ? { description: input.description } : {}),
		mainEntity: {
			'@type': 'Person',
			name: input.name,
			url: input.url
		}
	};
}

export type WebSiteInput = {
	name: string;
	url: string;
	description: string;
	inLanguage: string;
};

/** ランディングページの WebSite 構造化データ。 */
export function buildWebSiteJsonLd(input: WebSiteInput) {
	return {
		'@context': 'https://schema.org',
		'@type': 'WebSite',
		name: input.name,
		url: input.url,
		description: input.description,
		inLanguage: input.inLanguage
	};
}

export type SoftwareApplicationInput = {
	name: string;
	description: string;
	url: string;
	price?: string;
	priceCurrency?: string;
};

/** ランディングページの SoftwareApplication 構造化データ（無料のWebアプリ）。 */
export function buildSoftwareApplicationJsonLd(input: SoftwareApplicationInput) {
	return {
		'@context': 'https://schema.org',
		'@type': 'SoftwareApplication',
		name: input.name,
		applicationCategory: 'WebApplication',
		operatingSystem: 'All',
		description: input.description,
		url: input.url,
		offers: {
			'@type': 'Offer',
			price: input.price ?? '0',
			priceCurrency: input.priceCurrency ?? 'JPY'
		}
	};
}

/**
 * JSON-LD を HTML に埋め込める文字列にする。
 * `<` を `\u003c` にして `</script>` による閉じタグ注入を防ぐ。
 * U+2028 / U+2029 も JavaScript の行区切りとして解釈されないよう逃がす。
 */
export function serializeJsonLd(data: unknown): string {
	const json = JSON.stringify(data) ?? '';
	return json
		.replace(/</g, '\\u003c')
		.replace(/\u2028/g, '\\u2028')
		.replace(/\u2029/g, '\\u2029');
}

/** `<script type="application/ld+json">…</script>` のタグごと作る。 */
export function jsonLdScriptTag(data: unknown): string {
	return `<script type="application/ld+json">${serializeJsonLd(data)}</script>`;
}
