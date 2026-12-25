// ロケールごとの日付整形ヘルパー（date-fns 用）。
// Intl 系（toLocaleDateString / Intl.DateTimeFormat）は `$lib/i18n` の `intlLocale()` を使う。
import { enUS, es, ja, ko, zhCN, zhTW, type Locale as DateFnsLocale } from 'date-fns/locale';
import { DEFAULT_LOCALE, type Locale } from './index';

const DATE_FNS_LOCALES: Record<Locale, DateFnsLocale> = {
	ja,
	en: enUS,
	ko,
	'zh-TW': zhTW,
	'zh-CN': zhCN,
	es
};

/** date-fns の `format` / `formatDistanceToNow` に渡すロケール。 */
export function dateFnsLocale(locale: Locale): DateFnsLocale {
	return DATE_FNS_LOCALES[locale] ?? DATE_FNS_LOCALES[DEFAULT_LOCALE];
}

const DATE_PATTERNS: Record<Locale, { dateTime: string; date: string; short: string }> = {
	ja: { dateTime: 'yyyy年M月d日 HH:mm', date: 'yyyy年M月d日', short: 'yyyy/M/d' },
	en: { dateTime: 'MMM d, yyyy HH:mm', date: 'MMM d, yyyy', short: 'M/d/yyyy' },
	ko: { dateTime: 'yyyy년 M월 d일 HH:mm', date: 'yyyy년 M월 d일', short: 'yyyy. M. d.' },
	'zh-TW': { dateTime: 'yyyy年M月d日 HH:mm', date: 'yyyy年M月d日', short: 'yyyy/M/d' },
	'zh-CN': { dateTime: 'yyyy年M月d日 HH:mm', date: 'yyyy年M月d日', short: 'yyyy/M/d' },
	es: { dateTime: 'd MMM yyyy HH:mm', date: 'd MMM yyyy', short: 'd/M/yyyy' }
};

/** ロケールに合った date-fns のフォーマットパターン。 */
export function datePattern(locale: Locale, kind: 'dateTime' | 'date' | 'short'): string {
	return (DATE_PATTERNS[locale] ?? DATE_PATTERNS[DEFAULT_LOCALE])[kind];
}
