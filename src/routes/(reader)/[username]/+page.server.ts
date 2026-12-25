import { error } from '@sveltejs/kit';
import type { Cookies } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { db } from '$lib/server/db/connection';
import { user, userSettings, notes } from '$lib/server/db/schema';
import { eq, or, and } from 'drizzle-orm';
import { noteListOrderBy, parseNoteListSort } from '$lib/server/db/note-order';
import {
	buildOgDescription,
	buildOgImageUrl,
	OGP_DEFAULT_IMAGE_HEIGHT,
	OGP_DEFAULT_IMAGE_WIDTH,
	OGP_SITE_NAME
} from '$lib/utils/ogp';
import { localeFromRequest } from '$lib/server/locale';
import { translate } from '$lib/i18n';

/**
 * カードに出す本文の抜粋。Markdown記法を落としてプレーンテキスト化し、120字程度に丸める。
 */
function toExcerpt(markdown: string | null, maxLength = 120): string {
	if (!markdown) return '';

	const text = markdown
		.replace(/```[\s\S]*?```/g, ' ')
		.replace(/!\[\[([^\]]*)\]\]/g, '$1')
		.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/\[\[([^\]|]+)(\|[^\]]+)?\]\]/g, '$1')
		.replace(/<[^>]+>/g, ' ')
		.replace(/^[ \t]*(#{1,6}|>|[-*+]|\d+\.)[ \t]+/gm, '')
		.replace(/[*_~`]/g, '')
		.replace(/&nbsp;/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

	return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
}

/** リクエストのロケールを解決する（テストのイベントモック用に cookies / request 欠落を許容）。 */
function requestLocale(cookies: Cookies | undefined, request: Request | undefined) {
	const safeCookies = cookies ?? ({ get: () => undefined } as unknown as Cookies);
	return localeFromRequest(safeCookies, request?.headers?.get('accept-language') ?? null);
}

export const load: PageServerLoad = async ({ params, locals, url, request, cookies }) => {
	const locale = requestLocale(cookies, request);
	const identifier = params.username;

	// identifierがusernameかidに一致するユーザーを検索
	const foundUser = await db
		.select({
			id: user.id,
			name: user.name,
			username: user.username,
			image: user.image,
			createdAt: user.createdAt,
			bio: userSettings.bio
		})
		.from(user)
		.leftJoin(userSettings, eq(user.id, userSettings.userId))
		.where(or(eq(user.username, identifier), eq(user.id, identifier)))
		.get();

	if (!foundUser) {
		throw error(404, { message: translate(locale, 'auth.profile.userNotFound') });
	}

	// 現在のユーザーが自分自身のページを見ているか判定
	const isOwner = locals.user?.id === foundUser.id;

	// 並び順はクエリ（?sort=）で切り替える。未指定・未知の値は従来どおり更新日降順（ピン留め優先）。
	const sort = parseNoteListSort(url.searchParams.get('sort'));

	// 公開プロフィールに出すのは公開設定かつ Box（整理済み）のノートのみ。
	// 本人がログインして自分のページを見る場合も同じ条件にする（非公開ノートは出さない）。
	// 並び順はノート一覧と共通（noteListOrderBy）。
	const userNotes = await db.query.notes.findMany({
		where: and(
			eq(notes.userId, foundUser.id),
			eq(notes.isPublic, true),
			eq(notes.status, 'box') // archivedやtrash・inboxは除外
		),
		orderBy: noteListOrderBy(sort),
		limit: 50 // とりあえず50件
	});

	return {
		profile: foundUser,
		isOwner,
		sort,
		// カード描画に必要な項目だけを返す（本文は抜粋に落として転送量を抑える）
		notes: userNotes.map((note) => ({
			id: note.id,
			title: note.title,
			isPublic: note.isPublic,
			isPinned: note.isPinned,
			updatedAt: note.updatedAt,
			excerpt: toExcerpt(note.content)
		})),
		// プロフィールもSNSでカード表示できるようにする（画像は既定画像）。
		ogp: {
			type: 'profile',
			siteName: OGP_SITE_NAME,
			title: `${foundUser.name} | ${OGP_SITE_NAME}`,
			description: buildOgDescription(foundUser.bio),
			url: `${url.origin}/${foundUser.username || foundUser.id}`,
			image: buildOgImageUrl(url.origin, null),
			imageAlt: foundUser.name,
			twitterCard: 'summary' as const,
			imageWidth: OGP_DEFAULT_IMAGE_WIDTH,
			imageHeight: OGP_DEFAULT_IMAGE_HEIGHT
		}
	};
};
