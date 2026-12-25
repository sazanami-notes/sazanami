import { redirect, type ServerLoad } from '@sveltejs/kit';
import { getSessionCached } from '$lib/server/auth-session';
import { getActivityData } from '$lib/server/activity';

export const load: ServerLoad = async ({ request }) => {
	const sessionData = await getSessionCached(request.headers);

	if (!sessionData?.session) {
		throw redirect(302, '/login');
	}

	const activity = await getActivityData(sessionData.user.id);
	return { activity };
};
