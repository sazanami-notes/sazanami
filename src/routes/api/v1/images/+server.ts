// src/routes/api/v1/images/+server.ts
// 認証ユーザーのノート本文に含まれる画像（/uploads/<key>）を一覧する。
// attachments に本人所有の行がある画像だけを返し、alt が未設定のものを判定する。
import type { RequestHandler } from './$types';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { attachments, notes } from '$lib/server/db/schema';
import { getPrincipal, hasScope } from '$lib/server/api-auth';
import { apiError, apiJson, preflight } from '$lib/server/api-response';
import { extractMarkdownImages, isMissingAlt } from '$lib/server/image-alt';

export const OPTIONS: RequestHandler = () => preflight();

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

function parseLimit(raw: string | null): number {
	const parsed = Number.parseInt(raw ?? '', 10);
	if (!Number.isFinite(parsed) || parsed < 1) return DEFAULT_LIMIT;
	return Math.min(parsed, MAX_LIMIT);
}

function parseOffset(raw: string | null): number {
	const parsed = Number.parseInt(raw ?? '', 10);
	if (!Number.isFinite(parsed) || parsed < 0) return 0;
	return parsed;
}

export const GET: RequestHandler = async ({ request, url }) => {
	const principal = await getPrincipal(request);
	if (!principal) return apiError(401, 'unauthorized', '認証が必要です');
	if (!hasScope(principal, 'read'))
		return apiError(403, 'insufficient_scope', 'readスコープが必要です');

	const missingAltRaw = url.searchParams.get('missingAlt');
	const missingAltOnly = missingAltRaw === '1' || missingAltRaw === 'true';
	const limit = parseLimit(url.searchParams.get('limit'));
	const offset = parseOffset(url.searchParams.get('offset'));

	// ノートは全件1クエリで取得する（数千件規模を想定）。並びは updatedAt desc。
	const noteRows = await db
		.select({
			id: notes.id,
			title: notes.title,
			content: notes.content,
			updatedAt: notes.updatedAt
		})
		.from(notes)
		.where(eq(notes.userId, principal.userId))
		.orderBy(desc(notes.updatedAt), desc(notes.id));

	type Candidate = {
		noteId: string;
		noteTitle: string;
		url: string;
		key: string;
		alt: string;
		updatedAt: Date;
	};
	const candidates: Candidate[] = [];
	const keys = new Set<string>();
	for (const note of noteRows) {
		for (const image of extractMarkdownImages(note.content)) {
			candidates.push({
				noteId: note.id,
				noteTitle: note.title,
				url: image.url,
				key: image.key,
				alt: image.alt,
				updatedAt: note.updatedAt
			});
			keys.add(image.key);
		}
	}

	// attachments は inArray で1回だけ引く（N+1禁止）。本人所有のみ。
	const fileNameByKey = new Map<string, string>();
	if (keys.size > 0) {
		const attachmentRows = await db
			.select({ filePath: attachments.filePath, fileName: attachments.fileName })
			.from(attachments)
			.where(
				and(
					eq(attachments.userId, principal.userId),
					inArray(
						attachments.filePath,
						[...keys].map((key) => `uploads/${key}`)
					)
				)
			);
		for (const row of attachmentRows) {
			const key = row.filePath.startsWith('uploads/') ? row.filePath.slice('uploads/'.length) : '';
			if (key) fileNameByKey.set(key, row.fileName);
		}
	}

	const images = candidates
		.filter((candidate) => fileNameByKey.has(candidate.key))
		.map((candidate) => {
			const fileName = fileNameByKey.get(candidate.key) ?? null;
			return {
				noteId: candidate.noteId,
				noteTitle: candidate.noteTitle,
				url: candidate.url,
				key: candidate.key,
				alt: candidate.alt,
				missingAlt: isMissingAlt(candidate.alt, { fileName, key: candidate.key }),
				updatedAt: candidate.updatedAt.toISOString()
			};
		})
		.filter((image) => (missingAltOnly ? image.missingAlt : true));

	const total = images.length;
	const page = images.slice(offset, offset + limit);

	return apiJson({ images: page, total, limit, offset });
};
