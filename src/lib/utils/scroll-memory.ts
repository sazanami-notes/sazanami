/**
 * アプリの主スクロールはレイアウトの <main>（overflow-y-auto）が担っていて、
 * SvelteKit が「戻る／進む」で復元するのは window のスクロールだけ。
 * そのままでは検索結果など <main> 内のスクロール位置が先頭に戻ってしまうため、
 * URL ごとに位置を覚えて戻す（sessionStorage・タブを閉じると消えてよい）。
 */

const STORAGE_PREFIX = 'sazanami:scroll:';

/** localStorage/sessionStorage が使えない環境（SSR・プライベートモード）用のフォールバック */
const memory = new Map<string, number>();

function storageKey(key: string): string {
	return `${STORAGE_PREFIX}${key}`;
}

/** スクロール位置を覚える。0以下なら「先頭」なので記憶を消す */
export function rememberScrollPosition(key: string, top: number): void {
	if (!key) return;
	if (!Number.isFinite(top) || top <= 0) {
		forgetScrollPosition(key);
		return;
	}
	const rounded = Math.round(top);
	memory.set(key, rounded);
	try {
		if (typeof sessionStorage !== 'undefined') {
			sessionStorage.setItem(storageKey(key), String(rounded));
		}
	} catch {
		// 保存できない環境ではメモリ保持のみ
	}
}

/** 覚えているスクロール位置。無ければ null */
export function getRememberedScrollPosition(key: string): number | null {
	if (!key) return null;
	try {
		if (typeof sessionStorage !== 'undefined') {
			const raw = sessionStorage.getItem(storageKey(key));
			if (raw !== null) {
				const parsed = Number(raw);
				if (Number.isFinite(parsed) && parsed >= 0) return parsed;
			}
		}
	} catch {
		// 読めない時はメモリの値を使う
	}
	return memory.get(key) ?? null;
}

/** 記憶を消す */
export function forgetScrollPosition(key: string): void {
	if (!key) return;
	memory.delete(key);
	try {
		if (typeof sessionStorage !== 'undefined') {
			sessionStorage.removeItem(storageKey(key));
		}
	} catch {
		// 消せない環境は無視
	}
}
