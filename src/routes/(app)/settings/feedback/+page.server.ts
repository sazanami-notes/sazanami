import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { db } from '$lib/server/db/connection';
import { feedback } from '$lib/server/db/schema';
import { desc, eq } from 'drizzle-orm';
import { getSessionCached } from '$lib/server/auth-session';

const HISTORY_LIMIT = 5;

export const load: PageServerLoad = async ({ request }) => {
	const sessionData = await getSessionCached(request.headers);

	if (!sessionData?.session) {
		throw redirect(302, '/login');
	}

	// 自分の過去の送信履歴（最新5件）。送信自体は POST /api/feedback を使う
	const history = await db
		.select({
			id: feedback.id,
			body: feedback.body,
			pageUrl: feedback.pageUrl,
			createdAt: feedback.createdAt,
			status: feedback.status
		})
		.from(feedback)
		.where(eq(feedback.userId, sessionData.session.userId ?? sessionData.user.id))
		.orderBy(desc(feedback.createdAt), desc(feedback.id))
		.limit(HISTORY_LIMIT);

	return { history };
};
