// 右サイドバーの時計表示用フォーマット（純粋関数）。
import { intlLocale, type Locale } from '$lib/i18n';

export function formatClockTime(date: Date, locale: Locale = 'ja', timeZone?: string): string {
	return new Intl.DateTimeFormat(intlLocale(locale), {
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		hourCycle: 'h23',
		...(timeZone ? { timeZone } : {})
	}).format(date);
}

export function formatClockDate(date: Date, locale: Locale = 'ja', timeZone?: string): string {
	return new Intl.DateTimeFormat(intlLocale(locale), {
		year: 'numeric',
		month: 'short',
		day: 'numeric',
		weekday: 'short',
		...(timeZone ? { timeZone } : {})
	}).format(date);
}
