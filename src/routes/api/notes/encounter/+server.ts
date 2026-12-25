import { json, type RequestHandler } from '@sveltejs/kit';

import { getSessionCached } from '$lib/server/auth-session';
import { pickEncounters } from '$lib/server/encounter';
import { parseEncounterIds } from '$lib/utils/encounter-set';

export const GET: RequestHandler = async ({ request, url }) => {
	const session = await getSessionCached(request.headers);
	if (!session) {
		return json({ message: 'Unauthorized' }, { status: 401 });
	}

	try {
		// count 未指定は従来どおり1件（note も互換のため返す）。複数枚は count で指定する。
		const rawCount = url.searchParams.get('count');
		const parsedCount = rawCount === null ? 1 : Number.parseInt(rawCount, 10);
		const count = Number.isFinite(parsedCount) ? parsedCount : 1;
		const excludeIds = parseEncounterIds(url.searchParams.get('exclude'));
		const notes = await pickEncounters(session.session.userId, count, { excludeIds });
		return json({ note: notes[0] ?? null, notes }, { status: 200 });
	} catch (error) {
		console.error('Error getting encounter:', error);
		// 内部エラーの詳細はクライアントに返さない（情報漏洩対策）。詳細はサーバーログのみ。
		return json({ message: 'Internal Server Error' }, { status: 500 });
	}
};
