// src/lib/server/public-related.ts
// 公開ページ（/p/[id]）の本文の下に出す「このノートからのリンク」「被リンク」
// 「2ホップリンク」「意味の近いノート（同じ人 / ほかの人）」を組み立てる。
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
import { extractWikiLinks } from '$lib/utils/note-utils';
import { findWikiLinkTargets } from '$lib/server/wiki-links';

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
const BACKLINK_LIMIT = 20;
const TWO_HOP_LIMIT = 20;
const TWO_HOP_MAX_SOURCES = 12;
const RELATED_LIMIT = 4;
/** vector_top_k で取る候補数。ユーザーをまたいで絞るので多めに取る */
const VECTOR_CANDIDATES = 200;

type PublicNoteRow = {
	id: string;
	title: string | null;
	content: string | null;
	updated_at: number;
	name: string | null;
	username: string | null;
};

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

/** DBの行（snake_case）をカード用の形へ */
function rowToRelatedNote(row: PublicNoteRow): PublicRelatedNote {
	return toRelatedNote({
		id: row.id,
		title: row.title,
		content: row.content,
		updatedAt: row.updated_at,
		authorName: row.name,
		authorUsername: row.username
	});
}

/**
 * 公開ページの本文に書かれた `[[WikiLink]]` の解決マップ（小文字タイトル → ノートID）。
 *
 * 同じ著者の公開ノート（is_public=true かつ status='box'）に一致するものだけを返す。
 * 非公開・inbox・他ユーザー・存在しないタイトルは含めない＝存在を漏らさない。
 * 未解決リンクは公開ページ側でカッコを外した素のテキストとして描画される。
 */
export async function getPublicWikiLinks(
	userId: string,
	content: string | null | undefined
): Promise<Record<string, string>> {
	// `[[タイトル|表示名]]` はタイトル部分だけで照合する
	const titles = extractWikiLinks(content)
		.map((title) => title.split('|')[0].trim())
		.filter(Boolean);
	if (titles.length === 0) return {};

	const lowerTitles = [...new Set(titles.map((title) => title.toLowerCase()))];
	try {
		const rows = await findWikiLinkTargets(userId, lowerTitles, { publicOnly: true });
		const map: Record<string, string> = {};
		for (const row of rows) {
			if (row.title) map[row.title.toLowerCase()] = row.id;
		}
		return map;
	} catch (error) {
		// 解決できない時は未解決扱い（素のテキスト）で表示を継続する
		console.error('Failed to load public wiki links:', error);
		return {};
	}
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
 * このノートへの被リンク（このノートを引用している公開ノート）を返す。
 *
 * 返すのは「引用元が公開ノート（is_public=1 かつ status='box'）」だけ。
 * 著者が他ユーザーでも公開ノートなら表示する（カードには著者名も出す）。
 * 「このノートからのリンク」と相互リンクしているノートは重複するので除く。
 */
export async function getPublicBacklinks(noteId: string): Promise<PublicRelatedNote[]> {
	try {
		const rows = await db.all<PublicNoteRow>(sql`
			SELECT n.id AS id, n.title AS title, n.content AS content, n.updated_at AS updated_at,
				u.name AS name, u.username AS username
			FROM note_links l
			JOIN notes n ON n.id = l.source_note_id
			JOIN user u ON u.id = n.user_id
			WHERE l.target_note_id = ${noteId}
				AND n.is_public = 1
				AND n.status = 'box'
				AND n.id != ${noteId}
				AND n.id NOT IN (
					SELECT l2.target_note_id FROM note_links l2 WHERE l2.source_note_id = ${noteId}
				)
			ORDER BY n.updated_at DESC, n.id DESC
			LIMIT ${BACKLINK_LIMIT}
		`);

		return rows.map(rowToRelatedNote);
	} catch (error) {
		console.error('Failed to load public backlinks:', error);
		return [];
	}
}

/**
 * 2ホップリンク（リンク先の公開ノートが、さらにリンクしている公開ノート）を返す。
 *
 * 経路の途中（1-hop）も行き先（2-hop）も公開ノートだけを辿る。
 * 非公開・inbox のノートは途中にも行き先にも出さない（存在を漏らさない）。
 * 元ノート自身・直接リンク先・被リンク元は重複になるので除く。
 */
export async function getPublicTwoHopLinks(noteId: string): Promise<PublicRelatedNote[]> {
	try {
		const rows = await db.all<PublicNoteRow>(sql`
			SELECT n.id AS id, n.title AS title, n.content AS content, n.updated_at AS updated_at,
				u.name AS name, u.username AS username
			FROM note_links l
			JOIN notes n ON n.id = l.target_note_id
			JOIN user u ON u.id = n.user_id
			WHERE l.source_note_id IN (
				SELECT l1.target_note_id
				FROM note_links l1
				JOIN notes s ON s.id = l1.target_note_id
				WHERE l1.source_note_id = ${noteId}
					AND s.is_public = 1
					AND s.status = 'box'
					AND s.id != ${noteId}
				ORDER BY s.updated_at DESC, s.id DESC
				LIMIT ${TWO_HOP_MAX_SOURCES}
			)
			AND l.source_note_id != ${noteId}
			AND n.is_public = 1
			AND n.status = 'box'
			AND n.id != ${noteId}
			AND n.id NOT IN (
				SELECT l2.target_note_id FROM note_links l2 WHERE l2.source_note_id = ${noteId}
			)
			AND n.id NOT IN (
				SELECT l3.source_note_id FROM note_links l3 WHERE l3.target_note_id = ${noteId}
			)
			GROUP BY n.id
			ORDER BY n.updated_at DESC, n.id DESC
			LIMIT ${TWO_HOP_LIMIT}
		`);

		return rows.map(rowToRelatedNote);
	} catch (error) {
		console.error('Failed to load public two-hop links:', error);
		return [];
	}
}

/**
 * 公開ページのリンク系セクションをまとめて取得する。
 * 3クエリは互いに独立なので並列に投げ、最後にJS側でも重複を落とす（SQL側の除外は保険込み）。
 */
export async function getPublicLinkSections(noteId: string): Promise<{
	linked: PublicRelatedNote[];
	backlinks: PublicRelatedNote[];
	twoHop: PublicRelatedNote[];
}> {
	const [linked, backlinks, twoHop] = await Promise.all([
		getPublicLinkedNotes(noteId),
		getPublicBacklinks(noteId),
		getPublicTwoHopLinks(noteId)
	]);

	const seen = new Set([noteId, ...linked.map((n) => n.id)]);
	const uniqueBacklinks = backlinks.filter((n) => {
		if (seen.has(n.id)) return false;
		seen.add(n.id);
		return true;
	});
	const uniqueTwoHop = twoHop.filter((n) => {
		if (seen.has(n.id)) return false;
		seen.add(n.id);
		return true;
	});

	return { linked, backlinks: uniqueBacklinks, twoHop: uniqueTwoHop };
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

	// 直接リンク・被リンク・2ホップは別セクションに出るので、関連ノートでは重複させない
	const linkedFilter = options.excludeLinked
		? sql`AND NOT EXISTS (
				SELECT 1 FROM note_links l
				WHERE l.source_note_id = ${note.id} AND l.target_note_id = n.id
			)
			AND NOT EXISTS (
				SELECT 1 FROM note_links l
				WHERE l.target_note_id = ${note.id} AND l.source_note_id = n.id
			)
			AND NOT EXISTS (
				SELECT 1
				FROM note_links l1
				JOIN notes s ON s.id = l1.target_note_id
				JOIN note_links l2 ON l2.source_note_id = l1.target_note_id
				WHERE l1.source_note_id = ${note.id}
					AND s.is_public = 1
					AND s.status = 'box'
					AND l2.target_note_id = n.id
					AND l1.target_note_id != n.id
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
