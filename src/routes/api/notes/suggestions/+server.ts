import { json } from '@sveltejs/kit';
import type { RequestHandler } from '@sveltejs/kit';
import { db } from '$lib/server/db';
import { notes } from '$lib/server/db/schema';
import { eq, and, like, ne, desc, type SQL } from 'drizzle-orm';
import { getBroadcastMode, publicOnly } from '$lib/server/broadcast-mode';
import { getSessionCached } from '$lib/server/auth-session';
/**
 * GET /api/notes/suggestions?q=xxx
 * Boxノート（タイトル付き）の候補を返す。WikiLink入力補完用。
 */
export const GET: RequestHandler = async ({ url, request }) => {
	const session = await getSessionCached(request.headers);
	if (!session) {
		return json({ message: 'Unauthorized' }, { status: 401 });
	}

	const q = url.searchParams.get('q') || '';
	const scope = url.searchParams.get('scope') || 'box';
	const limit = 10;

	try {
		const conditions: SQL[] = [eq(notes.userId, session.session.userId), ne(notes.title, '')];

		if (scope === 'box') {
			conditions.push(eq(notes.status, 'box'));
		}

		// 配信モードONなら非公開ノートのタイトルは候補に出さない
		const broadcast = await getBroadcastMode(session.session.userId);
		conditions.push(...publicOnly(broadcast));

		if (q) {
			conditions.push(like(notes.title, `%${q}%`));
		}

		const results = await db
			.select({ id: notes.id, title: notes.title, slug: notes.slug, status: notes.status })
			.from(notes)
			.where(and(...conditions))
			.orderBy(desc(notes.updatedAt))
			.limit(limit);

		return json(results);
	} catch (error) {
		console.error('Error fetching note suggestions:', error);
		return json({ message: 'Internal Server Error' }, { status: 500 });
	}
};
