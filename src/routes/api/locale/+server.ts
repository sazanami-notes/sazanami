// 言語（ロケール）の保存。Cookie に保存して layout load から返す。
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { LOCALE_COOKIE, parseLocale } from '$lib/i18n';

export const POST: RequestHandler = async ({ request, cookies, url }) => {
	let raw: unknown = null;
	try {
		const body = (await request.json()) as { locale?: unknown } | null;
		raw = body?.locale;
	} catch {
		return json({ ok: false, message: 'invalid body' }, { status: 400 });
	}

	const locale = parseLocale(raw);
	if (!locale) {
		return json({ ok: false, message: 'unsupported locale' }, { status: 400 });
	}

	cookies.set(LOCALE_COOKIE, locale, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: url.protocol === 'https:',
		maxAge: 60 * 60 * 24 * 365
	});

	return json({ ok: true, locale });
};
