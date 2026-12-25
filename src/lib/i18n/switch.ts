// 「言語を切り替えて元の画面へ戻る」処理。依存を差し替えられる形にして、
// ページ（/settings/language）と単体テストの両方から使う。
import type { Locale } from './index';

export interface LocaleSwitchDeps {
	/** ロケールを保存する（通常は `$lib/i18n/client` の `setLocale`）。 */
	switchLocale: (locale: Locale) => Promise<boolean>;
	/** 前の画面へ戻れるか（ブラウザ && history.length > 1）。 */
	canGoBack: () => boolean;
	/** 前の画面へ戻る（history.back）。 */
	goBack: () => void;
	/** 履歴が無い時の戻り先（/home）。 */
	goHome: () => Promise<unknown>;
}

/**
 * 言語を切り替えて元の画面へ戻る。
 * 切り替えに失敗したら false を返し、画面は移動しない。
 */
export async function changeLocaleAndReturn(
	locale: Locale,
	deps: LocaleSwitchDeps
): Promise<boolean> {
	const ok = await deps.switchLocale(locale);
	if (!ok) return false;
	if (deps.canGoBack()) deps.goBack();
	else await deps.goHome();
	return true;
}
