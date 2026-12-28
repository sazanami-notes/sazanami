import type { Note } from '$lib/types';
import { escapeHtml } from '$lib/utils/sanitize';
import { generateSlug } from '$lib/utils/slug';

export type SortKey =
	| 'updatedAt_desc'
	| 'updatedAt_asc'
	| 'createdAt_desc'
	| 'createdAt_asc'
	| 'lastViewedAt_desc'
	| 'title_asc'
	| 'title_desc';

export function sortNotes(notes: Note[], sortKey: SortKey): Note[] {
	const sorted = [...notes];
	switch (sortKey) {
		case 'updatedAt_desc':
			return sorted.sort(
				(a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
			);
		case 'updatedAt_asc':
			return sorted.sort(
				(a, b) => new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()
			);
		case 'createdAt_desc':
			return sorted.sort(
				(a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
			);
		case 'createdAt_asc':
			return sorted.sort(
				(a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
			);
		case 'lastViewedAt_desc':
			// 閲覧日（新しい順）。未閲覧（lastViewedAt なし）は末尾に回す。
			// サーバーの ORDER BY COALESCE(last_viewed_at, 0) DESC, id DESC と揃える。
			return sorted.sort((a, b) => {
				const aTime = a.lastViewedAt ? new Date(a.lastViewedAt).getTime() : 0;
				const bTime = b.lastViewedAt ? new Date(b.lastViewedAt).getTime() : 0;
				if (aTime !== bTime) return bTime - aTime;
				return (b.id || '').localeCompare(a.id || '');
			});
		case 'title_asc':
			return sorted.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'ja'));
		case 'title_desc':
			return sorted.sort((a, b) => (b.title || '').localeCompare(a.title || '', 'ja'));
		default:
			return sorted;
	}
}

// ノートの詳細ページへのURLを生成する関数
export function getNoteDetailUrl(note: Note, username: string): string {
	return `/${username}/${generateSlug(note.title)}`;
}

// ノートのコンテンツからWikiリンク（例: [[Page Title]]）を抽出する関数
export const extractWikiLinks = (content: string | null | undefined): string[] => {
	if (!content) return [];
	// エスケープされた \[\[ も考慮する
	const regex = /\\?\[\\?\[(.*?)\\?\]\\?\]/g;
	const matches = [...content.matchAll(regex)];
	if (!matches.length) return [];
	// グループ1 (タイトル部分) を抽出（[[タイトル|表示名]] の | 以降は表示名なので除く）
	return matches.map((match) => {
		const raw = match[1];
		const pipe = raw.indexOf('|');
		return pipe === -1 ? raw : raw.slice(0, pipe).trim();
	});
};

/** 公開ページなど、アプリ内と異なる見せ方でWikiLinkを描画する時のオプション */
export type WikiLinkRenderOptions = {
	/** 解決済みIDから href を作る（既定はアプリ内の `/home/note/<id>`） */
	resolveHref?: (targetId: string) => string;
	/** 未解決リンクの出力。'span' は従来の `.wiki-link-unresolved`、'plain' はカッコを外した素のテキスト */
	unresolved?: 'span' | 'plain';
	/** `[[タイトル|表示名]]` の `|` 以降を表示名として使う（公開ページ用。既定は従来どおり全体をタイトル扱い） */
	alias?: boolean;
};

/**
 * Markdownコンテンツ内の [[Title]] 構文を実際のリンク（HTML）に変換する。
 * @param content Markdownコンテンツ
 * @param resolvedLinks 解決済みリンクのマップ (JSON文字列またはオブジェクト)
 * @param options リンク先・未解決時の出力・`|表示名` の扱い（省略時は従来のアプリ内表示）
 * @returns 変換後のHTML文字列
 */
export function renderWikiLinks(
	content: string | null | undefined,
	resolvedLinks: string | Record<string, string> | null | undefined,
	options: WikiLinkRenderOptions = {}
): string {
	if (!content) return '';

	let linksMap: Record<string, string> = {};
	if (typeof resolvedLinks === 'string') {
		try {
			linksMap = JSON.parse(resolvedLinks);
		} catch (e) {
			console.error('Failed to parse resolvedLinks:', e);
		}
	} else if (resolvedLinks && typeof resolvedLinks === 'object') {
		linksMap = resolvedLinks;
	}

	// キーをすべて小文字に変換（Case-insensitive用）
	const normalizedMap: Record<string, string> = {};
	for (const [key, value] of Object.entries(linksMap)) {
		normalizedMap[key.toLowerCase()] = value;
	}

	const resolveHref = options.resolveHref ?? ((targetId: string) => `/home/note/${targetId}`);
	const unresolvedMode = options.unresolved ?? 'span';
	const allowAlias = options.alias ?? false;

	// [[Title]] または \[\[Title\]\] を置換
	return content.replace(/\\?\[\\?\[(.*?)\\?\]\\?\]/g, (match, rawTitle: string) => {
		let title = rawTitle;
		let label = rawTitle;
		if (allowAlias) {
			const pipe = rawTitle.indexOf('|');
			if (pipe !== -1) {
				title = rawTitle.slice(0, pipe).trim();
				const alias = rawTitle.slice(pipe + 1).trim();
				label = alias || title;
			} else {
				title = rawTitle.trim();
				label = title;
			}
		}
		const targetId = normalizedMap[title.toLowerCase()];
		if (targetId) {
			// 解決済み: IDへのリンク
			return `<a href="${escapeHtml(resolveHref(targetId))}" class="wiki-link" data-wiki-link="resolved">${escapeHtml(label)}</a>`;
		}
		if (unresolvedMode === 'plain') {
			// 公開ページなど: 未解決・非公開はカッコを外した素のテキストにする
			return escapeHtml(label);
		}
		// 未解決: スタイルのみ適用（または特殊なリンク）
		return `<span class="wiki-link-unresolved" data-wiki-link="unresolved">${escapeHtml(label)}</span>`;
	});
}
