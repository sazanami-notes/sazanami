/**
 * 出会い（Encounter）ロジック
 *
 * FSRS風の重み付きランダムで、過去のノートを再提示する。
 * - クーリングオフ: 最後に表示してから COOL_OFF_MS 経過したものだけ候補
 * - 重み: 経過日数（長い間見ていないノートほど出やすい）
 *
 * 出会いページは複数枚を同時に表示するため、重み付きランダムを重複なしで
 * 複数件引く pickEncounters を使う。pickEncounter（1件）はその特別な場合。
 */
import { db } from '$lib/server/db';
import { notes, noteTags, tags } from '$lib/server/db/schema';
import { eq, and, inArray, notInArray, sql } from 'drizzle-orm';
import { publicOnlyForUser } from '$lib/server/broadcast-mode';
import { MAX_ENCOUNTER_SET_SIZE } from '$lib/utils/encounter-set';

export const COOL_OFF_MS = 24 * 60 * 60 * 1000; // 24時間
const DAY_MS = 24 * 60 * 60 * 1000;

export interface EncounterCandidate {
	id: string;
	userId: string;
	title: string;
	content: string | null;
	slug: string;
	createdAt: Date;
	updatedAt: Date;
	isPublic: boolean;
	isPinned: boolean;
	status: string;
	resolvedLinks: string | null;
	tags: string[];
	encounterCount: number;
}

interface EncounterRow {
	id: string;
	userId: string;
	title: string;
	content: string | null;
	slug: string;
	createdAt: Date;
	updatedAt: Date;
	isPublic: boolean;
	isPinned: boolean;
	status: string;
	resolvedLinks: string | null;
	lastEncounteredAt: Date | null;
	encounterCount: number;
	tags: string | null;
}

const encounterSelect = {
	id: notes.id,
	userId: notes.userId,
	title: notes.title,
	content: notes.content,
	slug: notes.slug,
	createdAt: notes.createdAt,
	updatedAt: notes.updatedAt,
	isPublic: notes.isPublic,
	isPinned: notes.isPinned,
	status: notes.status,
	resolvedLinks: notes.resolvedLinks,
	lastEncounteredAt: notes.lastEncounteredAt,
	encounterCount: notes.encounterCount,
	tags: sql<string>`GROUP_CONCAT(${tags.name})`.as('tags')
} as const;

function mapRow(row: EncounterRow): EncounterCandidate {
	return {
		id: row.id,
		userId: row.userId,
		title: row.title,
		content: row.content,
		slug: row.slug,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
		isPublic: row.isPublic,
		isPinned: row.isPinned,
		status: row.status,
		resolvedLinks: row.resolvedLinks,
		tags: row.tags ? row.tags.split(',') : [],
		encounterCount: row.encounterCount
	};
}

function candidateQuery() {
	return db
		.select(encounterSelect)
		.from(notes)
		.leftJoin(noteTags, eq(notes.id, noteTags.noteId))
		.leftJoin(tags, eq(noteTags.tagId, tags.id));
}

/**
 * 次の出会いを複数件取得する。表示したノートには出会い記録（lastEncounteredAt / encounterCount）を付ける。
 * 重み付きランダムを「重複なし」で count 件引く（候補が足りなければあるだけ）。
 * excludeIds は今回のセットと同じノートを続けて出さないための追加の除外リスト。
 */
export async function pickEncounters(
	userId: string,
	count: number,
	options: { excludeIds?: string[] } = {}
): Promise<EncounterCandidate[]> {
	const limit = Math.min(Math.max(Math.trunc(count) || 1, 1), MAX_ENCOUNTER_SET_SIZE);
	const now = Date.now();
	const coolOffCutoff = new Date(now - COOL_OFF_MS);

	// 配信モード中は公開ノート（is_public）だけを出会いの候補にする
	//（判定は user_settings のサブクエリで同梱し、設定取得の別往復を行わない）
	const excludeIds = [...new Set(options.excludeIds ?? [])].filter(Boolean);

	const candidates = await candidateQuery()
		.where(
			and(
				eq(notes.userId, userId),
				inArray(notes.status, ['inbox', 'box']),
				publicOnlyForUser(userId),
				sql`(${notes.lastEncounteredAt} IS NULL OR ${notes.lastEncounteredAt} < ${coolOffCutoff.getTime()})`,
				...(excludeIds.length > 0 ? [notInArray(notes.id, excludeIds)] : [])
			)
		)
		.groupBy(notes.id);

	if (candidates.length === 0) {
		return [];
	}

	// 重み付きランダム選択（重複なし）
	const pool: { row: EncounterRow; weight: number }[] = candidates.map((row) => {
		// 初回（未表示）は作成時点からの経過日数で重み付け
		const lastSeen = row.lastEncounteredAt?.getTime() ?? row.createdAt.getTime();
		const elapsedDays = Math.max((now - lastSeen) / DAY_MS, 0.1);
		const weight = Math.max(elapsedDays, 0.1);
		return { row, weight };
	});

	const chosen: { row: EncounterRow; weight: number }[] = [];
	while (chosen.length < limit && pool.length > 0) {
		const totalWeight = pool.reduce((sum, c) => sum + c.weight, 0);
		let r = Math.random() * totalWeight;
		let index = pool.length - 1;
		for (let i = 0; i < pool.length; i++) {
			r -= pool[i].weight;
			if (r <= 0) {
				index = i;
				break;
			}
		}
		chosen.push(pool.splice(index, 1)[0]);
	}

	// 出会いとして記録（選んだ全件に同じ時刻を入れる）
	const seenAt = new Date(now);
	await Promise.all(
		chosen.map(({ row }) =>
			db
				.update(notes)
				.set({
					lastEncounteredAt: seenAt,
					encounterCount: row.encounterCount + 1
				})
				.where(eq(notes.id, row.id))
		)
	);

	return chosen.map(({ row }) => mapRow({ ...row, encounterCount: row.encounterCount + 1 }));
}

/**
 * 次の出会いを1件取得する。候補が無い場合は null を返す。
 */
export async function pickEncounter(userId: string): Promise<EncounterCandidate | null> {
	const [first] = await pickEncounters(userId, 1);
	return first ?? null;
}

/**
 * URLクエリ（?ids=...）で指定されたノートを表示順のまま取得する。
 * 出会いページからノート詳細へ入って戻った時に、消費済みのセットをそのまま再現する用途。
 * 出会いの記録（lastEncounteredAt / encounterCount）は更新しない。
 */
export async function getEncounterNotesByIds(
	userId: string,
	ids: string[]
): Promise<EncounterCandidate[]> {
	const uniqueIds = [...new Set(ids)].slice(0, MAX_ENCOUNTER_SET_SIZE);
	if (uniqueIds.length === 0) return [];

	const rows = await candidateQuery()
		.where(
			and(
				eq(notes.userId, userId),
				inArray(notes.id, uniqueIds),
				inArray(notes.status, ['inbox', 'box']),
				publicOnlyForUser(userId)
			)
		)
		.groupBy(notes.id);

	const byId = new Map(rows.map((row) => [row.id, row]));
	return uniqueIds.flatMap((id) => {
		const row = byId.get(id);
		return row ? [mapRow(row)] : [];
	});
}
