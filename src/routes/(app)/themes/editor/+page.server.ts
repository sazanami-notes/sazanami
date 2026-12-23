import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getSessionCached } from '$lib/server/auth-session';

export const load: PageServerLoad = async ({ request }) => {
	const session = await getSessionCached(request.headers);

	if (!session) {
		throw redirect(302, '/login');
	}

	return {};
};
