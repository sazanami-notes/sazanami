// コンポーネント用の翻訳ヘルパー。
// `$app/state` の page を読むので、テンプレート内で `t('key')` を呼ぶと
// page.data.locale の変化（言語切替後の invalidateAll）に追従して再描画される。
// ただし SvelteKit のリクエストコンテキスト無しで描画された場合（部品単体テスト等）は
// page の読み取りが投げるので、その時は既定ロケールにフォールバックする。
import { page } from '$app/state';
import { translate, parseLocale, DEFAULT_LOCALE, type Locale, type MessageParams } from './index';

/** 現在のロケール（page.data.locale、無ければ ja）。 */
export function currentLocale(): Locale {
	try {
		const value = (page.data as { locale?: unknown } | undefined)?.locale;
		return parseLocale(value) ?? DEFAULT_LOCALE;
	} catch {
		return DEFAULT_LOCALE;
	}
}

/** 翻訳を返す。テンプレート・スクリプトの両方から呼べる。 */
export function t(key: string, params?: MessageParams): string {
	return translate(currentLocale(), key, params);
}
