import { json, type RequestHandler } from '@sveltejs/kit';

import { sendNotificationDigest } from '$lib/server/notify-webhook';

/**
 * 溜まった通知のまとめ配信。外部cron（2〜3時間おき）から叩く。
 * 認証は Bearer トークン（Worker secret `NOTIFY_DIGEST_TOKEN`）。
 */
export const POST: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env as unknown as Record<string, string | undefined> | undefined;
	const expected = env?.NOTIFY_DIGEST_TOKEN;
	if (!expected) {
		return json({ message: 'digest is not configured' }, { status: 503 });
	}

	const authorization = request.headers.get('authorization') ?? '';
	const provided = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
	if (!provided || provided !== expected) {
		return json({ message: 'Unauthorized' }, { status: 401 });
	}

	const result = await sendNotificationDigest(new URL(request.url).origin);
	return json(result);
};
