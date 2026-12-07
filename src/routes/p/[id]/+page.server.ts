import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { db } from '$lib/server/db/connection';
import { notes, user, userSettings } from '$lib/server/db/schema';
import { and, eq } from 'drizzle-orm';

/**
 * Markdownをプレーンテキストに落として要約（meta description用）を作る。
 * 本文そのものは表示側でレンダリングする。
 */
function toPlainText(markdown: string | null, maxLength = 120): string {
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

export const load: PageServerLoad = async ({ params }) => {
	// 公開条件: is_public=true かつ status='box' のノートだけを返す。
	// 条件に合わない場合は「存在しない」のと同じ404にして、非公開ノートの存在を漏らさない。
	const note = await db
		.select({
			id: notes.id,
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
		throw error(404, { message: 'Note not found' });
	}

	return {
		note: {
			id: note.id,
			title: note.title,
			content: note.content ?? '',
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
		excerpt: toPlainText(note.content)
	};
};
