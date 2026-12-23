import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { ulid } from 'ulid';
import { eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { notes, noteLinks, user } from '$lib/server/db/schema';
import { load } from '../../src/routes/p/[id]/+page.server';

/**
 * 公開ノート単体ページ /p/[id] の公開条件。
 *
 * 読者向けレイアウトに切り替えても既存仕様（is_public=true かつ status='box' のみ200、
 * それ以外は存在を漏らさず404）が変わっていないことを担保する。
 */

type PublicNoteData = {
	note: { id: string; title: string | null; content: string };
	ogp: {
		type: string;
		siteName: string;
		title: string;
		description: string;
		url: string;
		image: string;
		imageWidth: number | null;
		imageHeight: number | null;
		hasImage: boolean;
		twitterCard: string;
	};
	author: {
		id: string;
		name: string | null;
		username: string | null;
		image: string | null;
		bio: string | null;
	};
	excerpt: string;
	related: {
		linked: { id: string; title: string; excerpt: string; authorName: string }[];
		sameAuthor: { id: string }[];
		otherAuthors: { id: string }[];
	};
};

const ORIGIN = 'https://sazanami.example';

const loadPage = (id: string) =>
	load({
		params: { id },
		url: new URL(`${ORIGIN}/p/${id}`)
	} as unknown as Parameters<typeof load>[0]) as Promise<PublicNoteData>;

describe('/p/[id] 公開ノートページ', () => {
	let userId: string;
	let publicBoxNoteId: string;
	let publicInboxNoteId: string;
	let privateBoxNoteId: string;
	let linkedPublicNoteId: string;

	beforeAll(async () => {
		userId = ulid();

		await db.insert(user).values({
			id: userId,
			email: `public-page-${userId}@example.com`,
			name: 'Public Author',
			username: `pub-${userId.slice(-8).toLowerCase()}`,
			image: 'https://example.com/avatar.png',
			emailVerified: false,
			twoFactorEnabled: false,
			createdAt: new Date(),
			updatedAt: new Date()
		});

		publicBoxNoteId = ulid();
		publicInboxNoteId = ulid();
		privateBoxNoteId = ulid();
		linkedPublicNoteId = ulid();

		await db.insert(notes).values([
			{
				id: publicBoxNoteId,
				userId,
				title: '公開ノート',
				content: '# 見出し\n\n公開本文です。',
				isPublic: true,
				status: 'box',
				slug: 'public-box-note',
				createdAt: new Date(),
				updatedAt: new Date()
			},
			{
				id: publicInboxNoteId,
				userId,
				title: '公開設定のinbox',
				content: '走り書き',
				isPublic: true,
				status: 'inbox',
				slug: 'public-inbox-note',
				createdAt: new Date(),
				updatedAt: new Date()
			},
			{
				id: privateBoxNoteId,
				userId,
				title: '非公開ノート',
				content: '秘密',
				isPublic: false,
				status: 'box',
				slug: 'private-box-note',
				createdAt: new Date(),
				updatedAt: new Date()
			},
			{
				id: linkedPublicNoteId,
				userId,
				title: 'リンク先の公開ノート',
				content: 'リンク先の本文です。',
				isPublic: true,
				status: 'box',
				slug: 'linked-public-note',
				createdAt: new Date(),
				updatedAt: new Date()
			}
		]);

		// 公開ノートから「公開ノート」と「非公開ノート」の両方へリンクしている状態にする
		await db.insert(noteLinks).values([
			{ sourceNoteId: publicBoxNoteId, targetNoteId: linkedPublicNoteId, createdAt: new Date() },
			{ sourceNoteId: publicBoxNoteId, targetNoteId: privateBoxNoteId, createdAt: new Date() }
		]);
	});

	afterAll(async () => {
		await db.delete(notes).where(eq(notes.userId, userId));
		await db.delete(user).where(eq(user.id, userId));
	});

	it('is_public=true かつ status=box のノートは本文と著者を返す', async () => {
		const data = await loadPage(publicBoxNoteId);

		expect(data.note.id).toBe(publicBoxNoteId);
		expect(data.note.title).toBe('公開ノート');
		expect(data.note.content).toContain('公開本文です。');
		expect(data.author.id).toBe(userId);
		expect(data.author.name).toBe('Public Author');
		expect(data.author.image).toBe('https://example.com/avatar.png');
		expect(data.excerpt).toBe('見出し 公開本文です。');
	});

	it('OGP用の絶対URLとタイトル入りの動的画像を返す', async () => {
		const data = await loadPage(publicBoxNoteId);

		expect(data.ogp.type).toBe('article');
		expect(data.ogp.siteName).toBe('Sazanami');
		expect(data.ogp.title).toBe('公開ノート');
		expect(data.ogp.description).toBe('見出し 公開本文です。');
		expect(data.ogp.url).toBe(`${ORIGIN}/p/${publicBoxNoteId}`);
		expect(data.ogp.hasImage).toBe(false);
		// 本文画像が無い場合はタイトル入りの動的OGP画像（/p/<id>.png?v=<updatedAt>）
		expect(data.ogp.image).toMatch(new RegExp(`^${ORIGIN}/p/${publicBoxNoteId}\\.png\\?v=\\d+$`));
		expect(data.ogp.twitterCard).toBe('summary_large_image');
		expect(data.ogp.imageWidth).toBe(1200);
		expect(data.ogp.imageHeight).toBe(630);
	});

	it('公開設定でも status=inbox は404', async () => {
		await expect(loadPage(publicInboxNoteId)).rejects.toMatchObject({ status: 404 });
	});

	it('非公開ノートは404', async () => {
		await expect(loadPage(privateBoxNoteId)).rejects.toMatchObject({ status: 404 });
	});

	it('存在しないIDは404', async () => {
		await expect(loadPage(ulid())).rejects.toMatchObject({ status: 404 });
	});

	it('本文の下に出す関連リンクは公開ノートだけを返す（非公開は含めない）', async () => {
		const data = await loadPage(publicBoxNoteId);

		expect(data.related.linked.map((n) => n.id)).toEqual([linkedPublicNoteId]);
		expect(data.related.linked[0].title).toBe('リンク先の公開ノート');
		expect(data.related.linked[0].authorName).toBe('Public Author');
		// 非公開ノートの存在は漏らさない
		expect(data.related.linked.some((n) => n.id === privateBoxNoteId)).toBe(false);
	});
});
