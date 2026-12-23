// POST /api/invite/redeem — 招待コードを検証し、署名付き短期Cookieを発行する。
// この時点では used_count を増やさない（実際の消費はサインアップ時の auth.ts フックで行う）。
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';
import {
	INVITE_COOKIE,
	INVITE_COOKIE_MAX_AGE,
	createInviteToken,
	findValidInviteCode
} from '$lib/server/invite';

export const POST: RequestHandler = async ({ request, cookies, url, platform }) => {
	let body: { code?: unknown } | null = null;
	try {
		body = (await request.json()) as { code?: unknown } | null;
	} catch {
		return json({ ok: false, error: 'invalid_body' }, { status: 400 });
	}

	const code = typeof body?.code === 'string' ? body.code.trim() : '';
	if (!code) {
		return json({ ok: false, error: 'invalid_code' }, { status: 400 });
	}

	const invite = await findValidInviteCode(code);
	if (!invite) {
		return json({ ok: false, error: 'invalid_code' }, { status: 400 });
	}

	const platformEnv = (platform?.env ?? {}) as Record<string, string | undefined>;
	const secret = platformEnv.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET;
	if (!secret) {
		return json({ ok: false, error: 'server_error' }, { status: 500 });
	}

	const token = await createInviteToken(code, secret);
	cookies.set(INVITE_COOKIE, token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: url.protocol === 'https:',
		maxAge: INVITE_COOKIE_MAX_AGE
	});

	return json({ ok: true });
};
