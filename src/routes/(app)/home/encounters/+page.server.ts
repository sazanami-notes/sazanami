import { redirect, type ServerLoad } from '@sveltejs/kit';
import { getSessionCached } from '$lib/server/auth-session';
import { getEncounterNotesByIds, pickEncounters } from '$lib/server/encounter';
import { ENCOUNTER_SET_SIZE, parseEncounterIds } from '$lib/utils/encounter-set';

export const load: ServerLoad = async ({ request, url }) => {
	const sessionData = await getSessionCached(request.headers);

	if (!sessionData?.session) {
		throw redirect(302, '/login');
	}

	const userId = sessionData.user.id;
	// ?ids=... があればそのセットをそのまま復元する（ノート詳細から戻った時）。
	// 復元時は出会いの記録を更新しない（消費済みのセットを再表示するだけ）。
	const requestedIds = parseEncounterIds(url.searchParams.get('ids'));
	let encounters =
		requestedIds.length > 0 ? await getEncounterNotesByIds(userId, requestedIds) : [];

	// 初回表示、または指定IDが全て無効（削除・非公開化など）なら新しいセットを引く
	if (encounters.length === 0) {
		encounters = await pickEncounters(userId, ENCOUNTER_SET_SIZE);
	}

	return {
		encounters,
		user: sessionData.user,
		session: sessionData.session
	};
};
