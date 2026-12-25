import type { PageServerLoad } from './$types';
import { db } from '$lib/server/db/connection';
import { notes, user, userSettings } from '$lib/server/db/schema';
import { and, asc, desc, eq, or, sql, type SQL } from 'drizzle-orm';

const PAGE_SIZE = 24;

/** LIKE パターン用に `%` `_` `\` をエスケープする（検索語をワイルドカードとして解釈させない）。 */
function escapeLike(value: string): string {
	return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/**
 * ユーザー探索 /explore の load。
 *
 * - 公開ノート（is_public=true かつ status='box'）を1件以上持つユーザーだけを出す。
 *   スキーマにプロフィールの公開/非公開フラグは無いので、「公開ノートがあること」を
 *   公開プロフィールの条件にする（非公開・inbox・アーカイブ・ゴミ箱のノートは数えない）。
 * - 検索は username / 表示名 / bio の部分一致（大文字小文字を無視）で、サーバー側で絞る。
 * - メールアドレスなどのプライバシー情報は select しない（画面に出す列だけ返す）。
 */
export const load: PageServerLoad = async ({ url }) => {
	const q = (url.searchParams.get('q') ?? '').trim();
	const requestedPage = Number.parseInt(url.searchParams.get('page') ?? '1', 10);
	const page = Number.isFinite(requestedPage) && requestedPage > 0 ? requestedPage : 1;

	// 公開ノートの件数（ユーザーごと）。0件のユーザーは innerJoin で一覧から落ちる。
	const publicNoteCounts = db
		.select({
			userId: notes.userId,
			publicNoteCount: sql<number>`COUNT(*)`.as('public_note_count')
		})
		.from(notes)
		.where(and(eq(notes.isPublic, true), eq(notes.status, 'box')))
		.groupBy(notes.userId)
		.as('public_note_counts');

	const pattern = `%${escapeLike(q.toLowerCase())}%`;
	const searchCondition: SQL | undefined = q
		? or(
				sql`lower(coalesce(${user.name}, '')) LIKE ${pattern} ESCAPE '\\'`,
				sql`lower(coalesce(${user.username}, '')) LIKE ${pattern} ESCAPE '\\'`,
				sql`lower(coalesce(${userSettings.bio}, '')) LIKE ${pattern} ESCAPE '\\'`
			)
		: undefined;

	const rows = await db
		.select({
			id: user.id,
			name: user.name,
			username: user.username,
			image: user.image,
			bio: userSettings.bio,
			publicNoteCount: publicNoteCounts.publicNoteCount,
			// 総件数はウィンドウ関数で同じクエリに載せる（COUNT の別往復を増やさない）。
			totalCount: sql<number>`COUNT(*) OVER ()`.as('total_count')
		})
		.from(user)
		.innerJoin(publicNoteCounts, eq(user.id, publicNoteCounts.userId))
		.leftJoin(userSettings, eq(user.id, userSettings.userId))
		.where(searchCondition)
		.orderBy(
			desc(publicNoteCounts.publicNoteCount),
			asc(sql`lower(coalesce(${user.name}, ''))`),
			asc(user.id)
		)
		.limit(PAGE_SIZE)
		.offset((page - 1) * PAGE_SIZE);

	const total = Number(rows[0]?.totalCount ?? 0);

	return {
		q,
		page,
		pageSize: PAGE_SIZE,
		total,
		totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
		hasPrev: page > 1,
		hasNext: page * PAGE_SIZE < total,
		users: rows.map((row) => ({
			id: row.id,
			name: row.name,
			username: row.username,
			image: row.image,
			bio: row.bio ?? '',
			publicNoteCount: Number(row.publicNoteCount)
		}))
	};
};
