// DELETE /api/account
// 認証済み本人が自分のアカウントと全データを削除する（退会）。
// 誤操作防止のため JSON ボディで `{ "confirm": true }` を必須にする。
// セッション Cookie は better-auth の session_token / session_data（Secure付き含む）を削除する。
import { json, type RequestHandler } from '@sveltejs/kit';
import { getSessionCached } from '$lib/server/auth-session';
import { deleteAccountData } from '$lib/server/account-deletion';
import type { R2Bucket } from '$lib/server/storage';

/** better-auth が発行するセッション関連 Cookie（http / https 両方） */
const AUTH_COOKIE_NAMES = [
	'better-auth.session_token',
	'__Secure-better-auth.session_token',
	'better-auth.session_data',
	'__Secure-better-auth.session_data'
];

export const DELETE: RequestHandler = async ({ request, cookies, platform }) => {
	const session = await getSessionCached(request.headers);
	if (!session?.user || !session.session) {
		return json({ ok: false, error: 'unauthorized' }, { status: 401 });
	}

	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ ok: false, error: 'confirmation_required' }, { status: 400 });
	}
	if (
		typeof body !== 'object' ||
		body === null ||
		(body as { confirm?: unknown }).confirm !== true
	) {
		return json({ ok: false, error: 'confirmation_required' }, { status: 400 });
	}

	try {
		await deleteAccountData({
			userId: session.user.id,
			email: session.user.email,
			r2: (platform?.env as { R2?: R2Bucket } | undefined)?.R2
		});
	} catch (error) {
		console.error('Account deletion failed:', error);
		return json({ ok: false, error: 'internal_error' }, { status: 500 });
	}

	for (const name of AUTH_COOKIE_NAMES) {
		cookies.delete(name, { path: '/' });
	}

	return json({ ok: true });
};
