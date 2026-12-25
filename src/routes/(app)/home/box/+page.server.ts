import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { db } from '$lib/server/db/connection';
import { notes, noteTags, tags } from '$lib/server/db/schema';
import { noteListSelect, listTotalCount } from '$lib/server/db/note-list';
import { noteListOrderBy, parseNoteListSort } from '$lib/server/db/note-order';
import {
	noteListTagConditions,
	parseNoteListTags,
	parseNoteListVisibility,
	visibilityConditions
} from '$lib/server/db/note-filter';
import { eq, and } from 'drizzle-orm';

import { publicOnlyForUser } from '$lib/server/broadcast-mode';
import { getSessionCached } from '$lib/server/auth-session';
export const load: PageServerLoad = async ({ request, url }) => {
	const sessionData = await getSessionCached(request.headers);

	if (!sessionData?.session) {
		throw redirect(302, '/login');
	}

	// 一覧は最初の60件だけ返す（全件読み込みは1,800件規模で1.2MB超になり、
	// SSR・転送・カード描画のすべてが重くなるため）。残りは「さらに読み込む」で取得する。
	const PAGE_SIZE = 60;
	const userId = sessionData.user.id;
	// 並び順・タグ・公開範囲はすべてサーバー側で全件に適用する。
	// （読み込み済みの60件だけを並べ替え・絞り込むと、残りが見えなくなるため）
	const sort = parseNoteListSort(url.searchParams.get('sort'));
	const filterTags = parseNoteListTags(url.searchParams);
	const visibility = parseNoteListVisibility(url.searchParams.get('vis'));

	// 配信モードONなら非公開ノートを一覧にもタグ一覧にも出さない
	//（タグ名だけ漏れると「何を書いているか」が分かってしまうため両方に掛ける）。
	// 判定は user_settings のサブクエリとして各クエリに同梱する（設定取得の別往復を廃止）。
	const publicCondition = publicOnlyForUser(userId);

	// ノート一覧とタグ一覧は互いに独立なので並列に投げる（Turso は1往復が数十ms）。
	// 総件数は COUNT(*) OVER () で一覧クエリに同梱し、COUNT の別クエリを廃止。
	const [userNotesResult, userTagsResult] = await Promise.all([
		db
			.select({ ...noteListSelect, totalCount: listTotalCount })
			.from(notes)
			.leftJoin(noteTags, eq(notes.id, noteTags.noteId))
			.leftJoin(tags, eq(noteTags.tagId, tags.id))
			.where(
				and(
					eq(notes.userId, userId),
					eq(notes.status, 'box'),
					publicCondition,
					...visibilityConditions(visibility),
					...noteListTagConditions(filterTags)
				)
			)
			.groupBy(notes.id)
			// 同じupdated_atのノートがあってもページングがずれないようIDもキーにする
			.orderBy(...noteListOrderBy(sort))
			.limit(PAGE_SIZE),
		db
			// タグ絞り込みの候補は、タグ一覧ページでピン留めしたものだけを出す
			//（全タグを並べると件数が増えたときに選びにくいため）
			.selectDistinct({ name: tags.name })
			.from(tags)
			.innerJoin(noteTags, eq(tags.id, noteTags.tagId))
			.innerJoin(notes, eq(noteTags.noteId, notes.id))
			.where(and(eq(notes.userId, userId), eq(tags.isPinned, true), publicCondition))
	]);

	// 総件数（「60件 / 全1,856件」の表示と、もっと読み込むかの判定に使う）
	// ウィンドウ関数の値は各行に載るので先頭行から取る（0件なら0）。
	const total = Number(userNotesResult[0]?.totalCount ?? 0);

	const userNotes = userNotesResult.map(({ totalCount: _totalCount, ...note }) => ({
		...note,
		title: note.title ?? '',
		content: note.content ?? '',
		tags: note.tags ? note.tags.split(',') : []
	}));

	const allTags = userTagsResult.map((t) => t.name);

	return {
		notes: userNotes,
		allTags,
		total,
		hasMore: userNotes.length < total,
		pageSize: PAGE_SIZE,
		sort,
		filterTags,
		visibility,
		user: sessionData.user
	};
};
