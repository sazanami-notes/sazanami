/**
 * ノート一覧（Box）の並び替え・タグ・公開範囲のクエリを、
 * ノート詳細から一覧へ戻る時まで保持するためのヘルパー。
 *
 * 一覧の状態は URL クエリに載せているが、並び替えの変更は
 * `goto(url, { replaceState: true })` なので、詳細画面の
 * 「一覧に戻る」リンクや削除後の `goto('/home/box')` はクエリを失ってしまう。
 * → 一覧のクエリを保存しておき、戻り先URLの組み立てに使う。
 *
 * 保存先は localStorage（タブを閉じても残す）。sessionStorage だと
 * スマホのPWAやタブ破棄で消えて「たまに並び順が戻る」になるため。
 */

export const BOX_LIST_PATH = '/home/box';
const STORAGE_KEY = 'sazanami:box-list-query';
/** 一覧で意味のあるクエリだけを通す（古い・壊れた値や余計なパラメータを戻り先に使わない） */
const ALLOWED_PARAMS = ['sort', 'tag', 'vis'];

/** モジュール内フォールバック（localStorageが使えない環境でもSPA遷移中は保持する） */
let memoryQuery = '';
let hasMemory = false;

/** クエリ文字列から一覧用のパラメータだけを抜き出して正規化する */
export function normalizeBoxListQuery(query: string): string {
	const params = new URLSearchParams(query);
	const kept = new URLSearchParams();
	for (const name of ALLOWED_PARAMS) {
		for (const value of params.getAll(name)) {
			if (value === '' || /[\r\n]/.test(value)) continue;
			kept.append(name, value);
		}
	}
	const normalized = kept.toString();
	return normalized ? `?${normalized}` : '';
}

function readStoredQuery(): string {
	if (typeof localStorage !== 'undefined') {
		try {
			return normalizeBoxListQuery(localStorage.getItem(STORAGE_KEY) ?? '');
		} catch {
			// プライベートモード等で読めない時はメモリの値を使う
		}
	}
	return hasMemory ? memoryQuery : '';
}

function writeStoredQuery(query: string): void {
	memoryQuery = query;
	hasMemory = true;
	if (typeof localStorage === 'undefined') return;
	try {
		if (query === '') localStorage.removeItem(STORAGE_KEY);
		else localStorage.setItem(STORAGE_KEY, query);
	} catch {
		// 保存できない環境ではメモリ保持のみ
	}
}

/** 一覧のURL（パス＋クエリ）を覚える。Box以外の場所では何もしない */
export function rememberBoxListQuery(url: URL | string): void {
	try {
		const parsed = typeof url === 'string' ? new URL(url, 'http://localhost') : url;
		if (parsed.pathname !== BOX_LIST_PATH) return;
		writeStoredQuery(normalizeBoxListQuery(parsed.search));
	} catch {
		// 壊れたURLは無視
	}
}

/** 一覧へ戻る時のURL（並び替え等のクエリ付き）。無ければ素の /home/box */
export function getBoxListReturnUrl(): string {
	return `${BOX_LIST_PATH}${readStoredQuery()}`;
}
