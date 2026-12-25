/**
 * タグ入力（TagInput）の候補計算。
 * ピン留めタグは検索文字列に関係なく候補の先頭に別グループで常設し、
 * 通常のタグ候補は従来どおり入力文字列で絞り込む。
 */

export function normalizeTagQuery(value: string): string {
	return value.trim().replace(/^#+/, '');
}

/** ピン留めタグのうち、まだこのノートに付いていないもの。 */
export function getPinnedTagCandidates(pinnedTags: string[], tags: string[]): string[] {
	return pinnedTags.filter((name) => !tags.includes(name));
}

/** 入力文字列で絞り込む通常のタグ候補（付与済み・ピン留め済みは除く）。 */
export function getFilteredTagSuggestions(
	suggestions: string[],
	options: { tags: string[]; pinnedTags: string[]; query: string; limit?: number }
): string[] {
	const query = normalizeTagQuery(options.query);
	if (query.length === 0) return [];

	const lower = query.toLowerCase();
	const pinned = new Set(options.pinnedTags);
	return (
		suggestions
			.filter((name) => !options.tags.includes(name))
			// ピン留めは上の別グループに出すので通常候補からは除く
			.filter((name) => !pinned.has(name))
			.filter((name) => name.toLowerCase().includes(lower))
			.slice(0, options.limit ?? 8)
	);
}

/** 入力中の名前を「新規タグとして作成」できるか。既存（ピン留め含む）なら作らない。 */
export function canCreateTag(
	inputValue: string,
	options: { tags: string[]; suggestions: string[]; pinnedTags: string[] }
): boolean {
	const name = normalizeTagQuery(inputValue);
	if (!name) return false;
	if (options.tags.includes(name)) return false;
	if (options.suggestions.includes(name)) return false;
	const lower = name.toLowerCase();
	return !options.pinnedTags.some((pinned) => pinned.trim().toLowerCase() === lower);
}
