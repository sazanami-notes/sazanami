/**
 * 出会いページのカード集合を URL クエリ（?ids=a,b,c）に載せるためのヘルパー。
 *
 * 出会いページは複数枚のカードを表示する。ノート詳細から「戻る」で同じ集合を
 * 再現できるよう、表示中のノートIDをURLに載せる。シャッフル時はこのクエリを
 * 差し替える（履歴は増やさない）。
 */

export const ENCOUNTER_PAGE_PATH = '/home/encounters';

/** 一度に取得・表示するカード枚数（PCで4列、モバイルで2列） */
export const ENCOUNTER_SET_SIZE = 4;

/** URLやAPIから受け付けるIDの上限（壊れた・巨大なクエリを弾く） */
export const MAX_ENCOUNTER_SET_SIZE = 12;

const ID_MAX_LENGTH = 64;
const ID_PATTERN = /^[A-Za-z0-9_-]+$/;

/**
 * ids クエリを配列にする。空要素・重複・不正な文字・長すぎるIDを落とし、
 * 上限件数で打ち切る。クエリが無ければ空配列。
 */
export function parseEncounterIds(raw: string | null | undefined): string[] {
	if (!raw) return [];
	const ids: string[] = [];
	const seen = new Set<string>();
	for (const part of raw.split(',')) {
		const id = part.trim();
		if (!id || id.length > ID_MAX_LENGTH) continue;
		if (!ID_PATTERN.test(id) || seen.has(id)) continue;
		ids.push(id);
		seen.add(id);
		if (ids.length >= MAX_ENCOUNTER_SET_SIZE) break;
	}
	return ids;
}

/** 出会いページのURLを組み立てる。IDが無ければクエリなしのパス。 */
export function buildEncounterUrl(ids: string[]): string {
	const unique = parseEncounterIds(ids.join(','));
	if (unique.length === 0) return ENCOUNTER_PAGE_PATH;
	return `${ENCOUNTER_PAGE_PATH}?ids=${unique.join(',')}`;
}
