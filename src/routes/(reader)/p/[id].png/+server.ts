import type { RequestHandler } from './$types';
import { db } from '$lib/server/db/connection';
import { notes, user, userSettings } from '$lib/server/db/schema';
import { and, eq } from 'drizzle-orm';
import { buildNoteOgTitle, buildOgDescription } from '$lib/utils/ogp';
import { generateOgImage } from '$lib/server/og-image';

/**
 * 公開ノートのOGP画像（タイトル入りPNG）。
 * 公開条件は /p/[id] と同一（is_public かつ box）。条件外は404。
 * 生成に失敗したら既定画像へリダイレクトする（カードが壊れないように）。
 */
export const GET: RequestHandler = async ({ params, url, platform }) => {
	const note = await db
		.select({
			id: notes.id,
			title: notes.title,
			content: notes.content,
			updatedAt: notes.updatedAt,
			authorName: user.name,
			authorUsername: user.username,
			authorBio: userSettings.bio
		})
		.from(notes)
		.innerJoin(user, eq(notes.userId, user.id))
		.leftJoin(userSettings, eq(user.id, userSettings.userId))
		.where(and(eq(notes.id, params.id), eq(notes.isPublic, true), eq(notes.status, 'box')))
		.get();

	if (!note) {
		return new Response('Not Found', { status: 404 });
	}

	const content = note.content ?? '';
	const title = buildNoteOgTitle(note.title, content);
	const description = buildOgDescription(content);
	const author = note.authorUsername || note.authorName || '';

	try {
		const assets = (platform?.env as { ASSETS?: never } | undefined)?.ASSETS as
			{ fetch: typeof fetch } | undefined;
		const png = await generateOgImage({ title, description, author }, url.origin, assets);
		// キャッシュバスター: updatedAt をクエリに載せる（更新されたら作り直す）。
		// max-age は長めに取り、CDNにも残す（生成はCPU集約的なので毎回やらない）。
		return new Response(png as unknown as BodyInit, {
			headers: {
				'Content-Type': 'image/png',
				'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
				'Cache-Version': String(note.updatedAt?.getTime?.() ?? note.updatedAt)
			}
		});
	} catch (err) {
		console.error('[og-image] generation failed', err);
		return Response.redirect(new URL('/ogp-default.png', url.origin).toString(), 302);
	}
};
