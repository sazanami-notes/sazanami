/**
 * ノート詳細の「戻る」ボタンの行き先を決めるヘルパー。
 *
 * 以前は直前の画面に関係なく必ずノート一覧（/home/box）へ戻していたため、
 * 検索結果からノートを開いて戻ると検索結果が失われていた。
 * 直前の画面が検索ページ（/home/search）なら、クエリ・モード・ページを
 * そのまま付けて検索画面へ戻す。
 *
 * 出会いページ（/home/encounters）も同様に、表示していたカード集合
 * （?ids=...）を保ったまま戻す。
 */

import { ENCOUNTER_PAGE_PATH } from './encounter-set';

export const SEARCH_PATH = '/home/search';

/**
 * 指定したパスのページなら「パス＋クエリ」を返す。それ以外は null。
 * 戻り先に使うのはパスとクエリだけなので、オリジンは捨てる（外部URLを渡されても安全）。
 */
function pageReturnUrl(
	candidate: string | URL | null | undefined,
	pathname: string
): string | null {
	if (!candidate) return null;
	try {
		const parsed =
			typeof candidate === 'string' ? new URL(candidate, 'http://localhost') : candidate;
		if (parsed.pathname !== pathname) return null;
		return `${pathname}${parsed.search}`;
	} catch {
		return null;
	}
}

export function searchReturnUrl(candidate: string | URL | null | undefined): string | null {
	return pageReturnUrl(candidate, SEARCH_PATH);
}

export function encounterReturnUrl(candidate: string | URL | null | undefined): string | null {
	return pageReturnUrl(candidate, ENCOUNTER_PAGE_PATH);
}

/**
 * ノート詳細から「戻る」時のURL。
 *
 * - 直前の画面（SvelteKit の afterNavigate の from）が検索ページならそのURL（q/mode/page付き）
 * - 直前の画面が出会いページならそのURL（ids付き）
 * - from が無い（初回表示・リロード）時だけ document.referrer を見る
 * - それ以外は従来どおりノート一覧の戻り先URL（並び替え・絞り込み付き）
 *
 * SPA遷移では document.referrer が古いまま残るので、from がある時は referrer を使わない
 * （検索 → ノート → 一覧 → 別のノート、の時に検索へ戻ってしまうのを防ぐ）。
 */
export function resolveNoteBackUrl(options: {
	from?: string | URL | null;
	referrer?: string | null;
	boxReturnUrl: string;
}): string {
	const fromSearch = searchReturnUrl(options.from);
	if (fromSearch) return fromSearch;

	const fromEncounter = encounterReturnUrl(options.from);
	if (fromEncounter) return fromEncounter;

	if (options.from == null) {
		const referrerSearch = searchReturnUrl(options.referrer);
		if (referrerSearch) return referrerSearch;

		const referrerEncounter = encounterReturnUrl(options.referrer);
		if (referrerEncounter) return referrerEncounter;
	}

	return options.boxReturnUrl;
}
