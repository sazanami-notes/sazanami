import { error } from '@sveltejs/kit';
import type { Cookies } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { db } from '$lib/server/db/connection';
import { notes, user, userSettings } from '$lib/server/db/schema';
import { and, eq } from 'drizzle-orm';
import {
	buildDynamicOgImageUrl,
	buildNoteOgTitle,
	buildOgDescription,
	buildOgImageUrl,
	extractFirstImage,
	OGP_DEFAULT_IMAGE,
	OGP_DEFAULT_IMAGE_HEIGHT,
	OGP_DEFAULT_IMAGE_WIDTH,
	OGP_SITE_NAME,
	twitterCardFor
} from '$lib/utils/ogp';
import {
	getPublicLinkSections,
	getPublicRelatedNotes,
	getPublicWikiLinks
} from '$lib/server/public-related';
import { localeFromRequest } from '$lib/server/locale';
import { translate } from '$lib/i18n';

/** リクエストのロケールを解決する（テストのイベントモック用に cookies / request 欠落を許容）。 */
function requestLocale(cookies: Cookies | undefined, request: Request | undefined) {
	const safeCookies = cookies ?? ({ get: () => undefined } as unknown as Cookies);
	return localeFromRequest(safeCookies, request?.headers?.get('accept-language') ?? null);
}

export const load: PageServerLoad = async ({ params, url, platform, request, cookies }) => {
	const locale = requestLocale(cookies, request);
	// 公開条件: is_public=true かつ status='box' のノートだけを返す。
	// 条件に合わない場合は「存在しない」のと同じ404にして、非公開ノートの存在を漏らさない。
	const note = await db
		.select({
			id: notes.id,
			userId: notes.userId,
			title: notes.title,
			content: notes.content,
			createdAt: notes.createdAt,
			updatedAt: notes.updatedAt,
			authorId: user.id,
			authorName: user.name,
			authorUsername: user.username,
			authorImage: user.image,
			authorBio: userSettings.bio
		})
		.from(notes)
		.innerJoin(user, eq(notes.userId, user.id))
		.leftJoin(userSettings, eq(user.id, userSettings.userId))
		.where(and(eq(notes.id, params.id), eq(notes.isPublic, true), eq(notes.status, 'box')))
		.get();

	if (!note) {
		throw error(404, { message: translate(locale, 'auth.publicNote.notFound') });
	}

	const content = note.content ?? '';
	// 本文の下に出す「このノートからのリンク」「被リンク」「2ホップリンク」
	// 「意味の近いノート（同じ人 / ほかの人）」。
	// どれも公開ノートだけを返す。無いセクションは空配列で隠す。
	// 本文中の [[WikiLink]] も同じ著者の公開ノートだけを解決する（非公開は素のテキスト）。
	const [linkSections, related, wikiLinks] = await Promise.all([
		getPublicLinkSections(note.id),
		getPublicRelatedNotes(
			platform?.env,
			{ id: note.id, userId: note.userId, title: note.title, content },
			{ excludeLinked: true }
		),
		getPublicWikiLinks(note.userId, content)
	]);

	// og:image は本文の先頭画像。無ければ既定画像。
	// URLはBETTER_AUTH_URLではなく、実際にアクセスされた origin から組む
	// （プレビューURL・別ドメインでもカードが壊れないように）。
	const imageUrl = extractFirstImage(content);
	const description = buildOgDescription(content);
	const title = buildNoteOgTitle(note.title, content);

	return {
		note: {
			id: note.id,
			title: note.title,
			content,
			createdAt: note.createdAt,
			updatedAt: note.updatedAt
		},
		author: {
			id: note.authorId,
			name: note.authorName,
			username: note.authorUsername,
			image: note.authorImage,
			bio: note.authorBio
		},
		excerpt: description,
		wikiLinks,
		related: {
			linked: linkSections.linked,
			backlinks: linkSections.backlinks,
			twoHop: linkSections.twoHop,
			sameAuthor: related.sameAuthor,
			otherAuthors: related.otherAuthors
		},
		ogp: {
			type: 'article',
			siteName: OGP_SITE_NAME,
			title,
			description,
			url: `${url.origin}/p/${note.id}`,
			// 本文画像があればそれを優先し、無ければタイトル入りの動的画像にする
			// （既定画像は画像生成に失敗したときのフォールバック）。
			image: imageUrl
				? buildOgImageUrl(url.origin, imageUrl)
				: buildDynamicOgImageUrl(url.origin, note.id, note.updatedAt),
			imageAlt: title,
			hasImage: Boolean(imageUrl),
			twitterCard: imageUrl ? twitterCardFor(imageUrl) : 'summary_large_image',
			// 本文画像のときは実寸が分からないため寸法を出さない。
			// 動的画像のときは 1200x630 が確定するので伝える。
			imageWidth: imageUrl ? null : OGP_DEFAULT_IMAGE_WIDTH,
			imageHeight: imageUrl ? null : OGP_DEFAULT_IMAGE_HEIGHT,
			defaultImagePath: OGP_DEFAULT_IMAGE
		}
	};
};
