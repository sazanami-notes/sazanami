// SSR 側で現在のロケールを解決する（Cookie → Accept-Language → 既定）。
import type { Cookies } from '@sveltejs/kit';
import { LOCALE_COOKIE, parseLocale, localeFromAcceptLanguage, type Locale } from '$lib/i18n';

/** cookies は単体テストのモックイベントでは未定義のことがあるので許容する。 */
export function localeFromRequest(
	cookies: Pick<Cookies, 'get'> | undefined,
	acceptLanguage?: string | null
): Locale {
	return (
		parseLocale(cookies?.get(LOCALE_COOKIE)) ?? localeFromAcceptLanguage(acceptLanguage) ?? 'ja'
	);
}
