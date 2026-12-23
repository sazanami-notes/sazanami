// POST /api/verify/turnstile
// クライアントが取得した Turnstile トークンを siteverify で検証し、
// 成功時に HMAC 署名付きの短期Cookie（sznm_human・10分）を発行する。
// TURNSTILE_SITE_KEY / TURNSTILE_SECRET_KEY が未設定の環境では 404（no-op）。
import { json, type RequestHandler } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import {
	HUMAN_COOKIE_MAX_AGE_SECONDS,
	HUMAN_COOKIE_NAME,
	clientIpFromHeaders,
	createHumanCookieValue,
	humanCookieSecretFrom,
	isTurnstileConfigured,
	verifyTurnstileToken
} from '$lib/server/turnstile';

export const POST: RequestHandler = async ({ request, cookies, url, platform }) => {
	const platformEnv = (platform?.env ?? {}) as Record<string, string | undefined>;
	const turnstileEnv = {
		TURNSTILE_SITE_KEY: platformEnv.TURNSTILE_SITE_KEY || env.TURNSTILE_SITE_KEY,
		TURNSTILE_SECRET_KEY: platformEnv.TURNSTILE_SECRET_KEY || env.TURNSTILE_SECRET_KEY
	};

	if (!isTurnstileConfigured(turnstileEnv)) {
		return json({ ok: false, error: 'not_configured' }, { status: 404 });
	}

	let token: string | null = null;
	try {
		const body = (await request.json()) as { token?: unknown } | null;
		if (typeof body?.token === 'string') token = body.token;
	} catch {
		return json({ ok: false, error: 'invalid_body' }, { status: 400 });
	}

	if (!token || !token.trim()) {
		return json({ ok: false, error: 'missing_token' }, { status: 400 });
	}

	const passed = await verifyTurnstileToken(
		token,
		turnstileEnv.TURNSTILE_SECRET_KEY,
		clientIpFromHeaders(request.headers)
	);
	if (!passed) {
		return json({ ok: false, error: 'verification_failed' }, { status: 400 });
	}

	const authSecret = platformEnv.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET;
	const cookieSecret = humanCookieSecretFrom(authSecret);
	if (!cookieSecret) {
		// 鍵が無いと署名できないので fail-closed（トークン検証は通ったがCookieを出さない）
		return json({ ok: false, error: 'not_configured' }, { status: 500 });
	}

	const value = await createHumanCookieValue(
		cookieSecret,
		Date.now(),
		HUMAN_COOKIE_MAX_AGE_SECONDS
	);
	cookies.set(HUMAN_COOKIE_NAME, value, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: url.protocol === 'https:',
		maxAge: HUMAN_COOKIE_MAX_AGE_SECONDS
	});

	return json({ ok: true });
};
