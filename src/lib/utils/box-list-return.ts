/**
 * ノート一覧（Box）の並び替え・タグ・公開範囲のクエリを、
 * ノート詳細から一覧へ戻る時まで保持するためのヘルパー。
 *
 * 一覧の状態は URL クエリに載せているが、並び替えの変更は
 * `goto(url, { replaceState: true })` なので、詳細画面の
 * 「一覧に戻る」リンクや削除後の `goto('/home/box')` はクエリを失ってしまう。
 * → 一覧を表示している間のクエリを sessionStorage に控え、戻り先に使う。
 */

export const BOX_LIST_PATH = '/home/box';
const STORAGE_KEY = 'sazanami:box-list-query';

/** クエリ文字列として使ってよい形か（改行や壊れた値が混ざっていたら捨てる） */
function isUsableQuery(query: string): boolean {
	if (query === '') return true;
	if (!query.startsWith('?')) return false;
	// ヘッダー・URLに化ける文字が混ざるものは使わない
	return !/[\r\n]/.test(query);
}

/** 一覧のURL（パス＋クエリ）を覚える。Box以外の場所では何もしない */
export function rememberBoxListQuery(url: URL | string): void {
	if (typeof sessionStorage === 'undefined') return;
	try {
		const parsed = typeof url === 'string' ? new URL(url, 'http://localhost') : url;
		if (parsed.pathname !== BOX_LIST_PATH) return;
		sessionStorage.setItem(STORAGE_KEY, isUsableQuery(parsed.search) ? parsed.search : '');
	} catch {
		// プライベートモード等でsessionStorageが使えない時は何もしない
	}
}

/** 一覧へ戻る時のURL（並び替え等のクエリ付き）。無ければ素の /home/box */
export function getBoxListReturnUrl(): string {
	if (typeof sessionStorage === 'undefined') return BOX_LIST_PATH;
	try {
		const query = sessionStorage.getItem(STORAGE_KEY) ?? '';
		return isUsableQuery(query) ? `${BOX_LIST_PATH}${query}` : BOX_LIST_PATH;
	} catch {
		return BOX_LIST_PATH;
	}
}
