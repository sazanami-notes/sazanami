// src/lib/server/public-related.ts
// 公開ページ（/p/[id]）の本文の下に出す「リンクされているノート」と
// 「意味の近いノート（同じ人 / ほかの人）」を組み立てる。
//
// 誰でも見られるページなので、返すのは is_public=true かつ status='box' のノートだけ。
// 非公開ノートの存在は件数にも出さない（空配列にしてセクションごと隠す）。
import { sql } from 'drizzle-orm';

import { db } from '$lib/server/db';
import {
	isEmbeddingConfigured,
	resolveOpenRouterApiKey,
	type PlatformEnv
} from '$lib/server/embedding-env';
import { embedText, embeddingText, toVectorJson } from '$lib/server/embedding-text';
import { buildOgDescription } from '$lib/utils/ogp';

export type PublicRelatedNote = {
	id: string;
	title: string;
	excerpt: string;
	updatedAt: Date;
	authorName: string;
	authorUsername: string | null;
};

/** 本文から抜粋を作る（カードの1〜3行分） */
const EXCERPT_LENGTH = 120;
const LINK_LIMIT = 6;
const RELATED_LIMIT = 4;
/** vector_top_k で取る候補数。ユーザーをまたいで絞るので多めに取る */
const VECTOR_CANDIDATES = 200;

function toRelatedNote(row: {
	id: string;
	title: string | null;
	content: string | null;
	updatedAt: number | string | Date;
	authorName: string | null;
	authorUsername: string | null;
}): PublicRelatedNote {
	return {
		id: row.id,
		title: row.title ?? '',
		excerpt: buildOgDescription(row.content ?? '', EXCERPT_LENGTH),
		updatedAt: new Date(
			typeof row.updatedAt === 'number' ? row.updatedAt : new Date(row.updatedAt).getTime()
		),
		authorName: row.authorName ?? '',
		authorUsername: row.authorUsername ?? null
	};
}

/** このノートから張られているリンクのうち、公開されているノートだけを返す */
export async function getPublicLinkedNotes(noteId: string): Promise<PublicRelatedNote[]> {
	try {
		const rows = await db.all<{
			id: string;
			title: string | null;
			content: string | null;
			updated_at: number;
			name: string | null;
			username: string | null;
		}>(sql`
			SELECT n.id AS id, n.title AS title, n.content AS content, n.updated_at AS updated_at,
				u.name AS name, u.username AS username
			FROM note_links l
			JOIN notes n ON n.id = l.target_note_id
			JOIN user u ON u.id = n.user_id
			WHERE l.source_note_id = ${noteId}
				AND n.is_public = 1
				AND n.status = 'box'
				AND n.id != ${noteId}
			ORDER BY n.updated_at DESC, n.id DESC
			LIMIT ${LINK_LIMIT}
		`);

		return rows.map((row) =>
			toRelatedNote({
				id: row.id,
				title: row.title,
				content: row.content,
				updatedAt: row.updated_at,
				authorName: row.name,
				authorUsername: row.username
			})
		);
	} catch (error) {
		console.error('Failed to load public links:', error);
		return [];
	}
}

/**
 * 意味の近い公開ノートを「同じ人のもの」「ほかの人のもの」に分けて返す。
 * 保存済みの埋め込みがあればそれをクエリに使う（公開ページの閲覧でAPIを叩かない）。
 * 無いときだけ OpenRouter で作成する。埋め込みが使えない環境では空で返す。
 */
export async function getPublicRelatedNotes(
	platformEnv: PlatformEnv | undefined,
	note: { id: string; userId: string; title?: string | null; content?: string | null },
	options: { excludeIds?: string[]; excludeLinked?: boolean } = {}
): Promise<{ sameAuthor: PublicRelatedNote[]; otherAuthors: PublicRelatedNote[] }> {
	const empty = { sameAuthor: [], otherAuthors: [] };
	if (!isEmbeddingConfigured(platformEnv)) return empty;

	type Row = {
		id: string;
		title: string | null;
		content: string | null;
		updated_at: number;
		user_id: string;
		name: string | null;
		username: string | null;
		distance: number;
	};

	const linkedFilter = options.excludeLinked
		? sql`AND NOT EXISTS (
				SELECT 1 FROM note_links l
				WHERE l.source_note_id = ${note.id} AND l.target_note_id = n.id
			)`
		: sql``;

	const runQuery = async (vectorExpr: ReturnType<typeof sql>): Promise<Row[]> =>
		db.all<Row>(sql`
			SELECT n.id AS id, n.title AS title, n.content AS content, n.updated_at AS updated_at,
				n.user_id AS user_id, u.name AS name, u.username AS username,
				vector_distance_cos(e.embedding, ${vectorExpr}) AS distance
			FROM vector_top_k('note_embeddings_vec_idx', ${vectorExpr}, ${VECTOR_CANDIDATES}) AS k
			JOIN note_embeddings e ON e.rowid = k.id
			JOIN notes n ON n.id = e.note_id
			JOIN user u ON u.id = n.user_id
			WHERE n.id != ${note.id}
				AND n.is_public = 1
				AND n.status = 'box'
				${linkedFilter}
			ORDER BY distance ASC
		`);

	try {
		let rows: Row[] = [];
		// 1) 保存済みの埋め込みをそのままクエリベクトルにする（API呼び出しなし）
		if (await hasStoredEmbedding(note.id)) {
			rows = await runQuery(
				sql`(SELECT embedding FROM note_embeddings WHERE note_id = ${note.id})`
			).catch(() => []);
		}
		// 2) 無ければその場で作る
		if (rows.length === 0) {
			const text = embeddingText(note.title, note.content);
			const apiKey = resolveOpenRouterApiKey(platformEnv);
			if (text && apiKey) {
				// 公開ページの表示を待たせすぎないよう短めのタイムアウトにする
				const vector = await embedText(apiKey, text, undefined, {
					timeoutMs: 2500,
					maxAttempts: 1
				});
				rows = await runQuery(sql`vector8(vector32(${toVectorJson(vector)}))`);
			}
		}

		const excluded = new Set([note.id, ...(options.excludeIds ?? [])]);
		const sameAuthor: PublicRelatedNote[] = [];
		const otherAuthors: PublicRelatedNote[] = [];
		for (const row of rows) {
			if (excluded.has(row.id)) continue;
			const item = toRelatedNote({
				id: row.id,
				title: row.title,
				content: row.content,
				updatedAt: row.updated_at,
				authorName: row.name,
				authorUsername: row.username
			});
			if (row.user_id === note.userId) {
				if (sameAuthor.length < RELATED_LIMIT) sameAuthor.push(item);
			} else if (otherAuthors.length < RELATED_LIMIT) {
				otherAuthors.push(item);
			}
			if (sameAuthor.length >= RELATED_LIMIT && otherAuthors.length >= RELATED_LIMIT) break;
		}
		return { sameAuthor, otherAuthors };
	} catch (error) {
		console.error('Failed to load public related notes:', error);
		return empty;
	}
}

async function hasStoredEmbedding(noteId: string): Promise<boolean> {
	try {
		const row = await db.get<{ note_id: string }>(
			sql`SELECT note_id FROM note_embeddings WHERE note_id = ${noteId} LIMIT 1`
		);
		return Boolean(row);
	} catch {
		return false;
	}
}
