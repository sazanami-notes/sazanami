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
	wikiLinks: Record<string, string>;
	related: {
		linked: { id: string; title: string; excerpt: string; authorName: string }[];
		backlinks: { id: string; title: string; excerpt: string; authorName: string }[];
		twoHop: { id: string; title: string; excerpt: string; authorName: string }[];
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
	let otherUserId: string;
	let publicBoxNoteId: string;
	let publicInboxNoteId: string;
	let privateBoxNoteId: string;
	let linkedPublicNoteId: string;
	let otherPublicNoteId: string;
	let wikiSourceNoteId: string;
	let twoHopPublicNoteId: string;
	let twoHopPrivateNoteId: string;
	let twoHopInboxNoteId: string;
	let twoHopViaPrivateNoteId: string;
	let backlinkPublicNoteId: string;
	let backlinkPrivateNoteId: string;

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
		wikiSourceNoteId = ulid();
		twoHopPublicNoteId = ulid();
		twoHopPrivateNoteId = ulid();
		twoHopInboxNoteId = ulid();
		twoHopViaPrivateNoteId = ulid();
		backlinkPrivateNoteId = ulid();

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
				id: wikiSourceNoteId,
				userId,
				title: 'Wikiリンク本文',
				content:
					'[[公開ノート]] [[非公開ノート|秘密の別名]] [[存在しないノート]] [[リンク先の公開ノート|別名]] [[公開設定のinbox]] [[他ユーザーの公開ノート]]',
				isPublic: true,
				status: 'box',
				slug: 'wiki-source-note',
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
			},
			{
				id: twoHopPublicNoteId,
				userId,
				title: '2ホップ先の公開ノート',
				content: '2ホップ先の本文です。',
				isPublic: true,
				status: 'box',
				slug: 'two-hop-public-note',
				createdAt: new Date(),
				updatedAt: new Date()
			},
			{
				id: twoHopPrivateNoteId,
				userId,
				title: '2ホップ先の非公開ノート',
				content: '秘密',
				isPublic: false,
				status: 'box',
				slug: 'two-hop-private-note',
				createdAt: new Date(),
				updatedAt: new Date()
			},
			{
				id: twoHopInboxNoteId,
				userId,
				title: '2ホップ先のinbox',
				content: '走り書き',
				isPublic: true,
				status: 'inbox',
				slug: 'two-hop-inbox-note',
				createdAt: new Date(),
				updatedAt: new Date()
			},
			{
				id: twoHopViaPrivateNoteId,
				userId,
				title: '非公開経由の2ホップ公開ノート',
				content: '非公開ノートの先にある公開ノート。',
				isPublic: true,
				status: 'box',
				slug: 'two-hop-via-private-note',
				createdAt: new Date(),
				updatedAt: new Date()
			},
			{
				id: backlinkPrivateNoteId,
				userId,
				title: '非公開の被リンク',
				content: '秘密の引用。',
				isPublic: false,
				status: 'box',
				slug: 'backlink-private-note',
				createdAt: new Date(),
				updatedAt: new Date()
			}
		]);

		// WikiLinkの解決が「同じユーザーの公開ノートだけ」であることを確かめるための別ユーザー
		otherUserId = ulid();
		otherPublicNoteId = ulid();
		backlinkPublicNoteId = ulid();
		await db.insert(user).values({
			id: otherUserId,
			email: `public-page-other-${otherUserId}@example.com`,
			name: 'Other Author',
			username: `oth-${otherUserId.slice(-8).toLowerCase()}`,
			image: null,
			emailVerified: false,
			twoFactorEnabled: false,
			createdAt: new Date(),
			updatedAt: new Date()
		});
		await db.insert(notes).values({
			id: otherPublicNoteId,
			userId: otherUserId,
			title: '他ユーザーの公開ノート',
			content: '他人の公開ノートの本文。',
			isPublic: true,
			status: 'box',
			slug: 'other-public-note',
			createdAt: new Date(),
			updatedAt: new Date()
		});
		await db.insert(notes).values({
			id: backlinkPublicNoteId,
			userId: otherUserId,
			title: '他ユーザーからの被リンク',
			content: '公開ノートを引用している別ユーザーの公開ノート。',
			isPublic: true,
			status: 'box',
			slug: 'other-backlink-public-note',
			createdAt: new Date(),
			updatedAt: new Date()
		});

		// 公開ノートから「公開ノート」と「非公開ノート」の両方へリンクしている状態にする
		await db.insert(noteLinks).values([
			{ sourceNoteId: publicBoxNoteId, targetNoteId: linkedPublicNoteId, createdAt: new Date() },
			{ sourceNoteId: publicBoxNoteId, targetNoteId: privateBoxNoteId, createdAt: new Date() },
			// 2-hop: 公開リンク先からの公開・非公開・inbox へのリンク
			{ sourceNoteId: linkedPublicNoteId, targetNoteId: twoHopPublicNoteId, createdAt: new Date() },
			{
				sourceNoteId: linkedPublicNoteId,
				targetNoteId: twoHopPrivateNoteId,
				createdAt: new Date()
			},
			{ sourceNoteId: linkedPublicNoteId, targetNoteId: twoHopInboxNoteId, createdAt: new Date() },
			// 相互リンク（linked と backlinks で重複させないこと）
			{ sourceNoteId: linkedPublicNoteId, targetNoteId: publicBoxNoteId, createdAt: new Date() },
			// 非公開ノートを経由した2-hop（経路が非公開なので出さない）
			{
				sourceNoteId: privateBoxNoteId,
				targetNoteId: twoHopViaPrivateNoteId,
				createdAt: new Date()
			},
			// 被リンク: 他ユーザーの公開ノートと、自分の非公開ノート
			{ sourceNoteId: backlinkPublicNoteId, targetNoteId: publicBoxNoteId, createdAt: new Date() },
			{ sourceNoteId: backlinkPrivateNoteId, targetNoteId: publicBoxNoteId, createdAt: new Date() }
		]);
	});

	afterAll(async () => {
		await db.delete(notes).where(eq(notes.userId, userId));
		await db.delete(user).where(eq(user.id, userId));
		await db.delete(notes).where(eq(notes.userId, otherUserId));
		await db.delete(user).where(eq(user.id, otherUserId));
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

	it('被リンクは公開ノートだけを返し、リンクと重複しない（他ユーザーの公開ノートも表示）', async () => {
		const data = await loadPage(publicBoxNoteId);

		expect(data.related.backlinks.map((n) => n.id)).toEqual([backlinkPublicNoteId]);
		expect(data.related.backlinks[0].title).toBe('他ユーザーからの被リンク');
		expect(data.related.backlinks[0].authorName).toBe('Other Author');
		// 相互リンクしているノートは linked 側に出るので backlinks には重複させない
		expect(data.related.backlinks.some((n) => n.id === linkedPublicNoteId)).toBe(false);
		// 非公開ノートの存在は漏らさない
		expect(data.related.backlinks.some((n) => n.id === backlinkPrivateNoteId)).toBe(false);
	});

	it('2ホップリンクは公開ノートだけを返す（非公開・inbox・非公開経由は含めない）', async () => {
		const data = await loadPage(publicBoxNoteId);

		expect(data.related.twoHop.map((n) => n.id)).toEqual([twoHopPublicNoteId]);
		expect(data.related.twoHop[0].title).toBe('2ホップ先の公開ノート');
		expect(data.related.twoHop[0].authorName).toBe('Public Author');
		// 非公開・inbox は行き先からも外す
		expect(data.related.twoHop.some((n) => n.id === twoHopPrivateNoteId)).toBe(false);
		expect(data.related.twoHop.some((n) => n.id === twoHopInboxNoteId)).toBe(false);
		// 1-hop が非公開ノートの経路は辿らない
		expect(data.related.twoHop.some((n) => n.id === twoHopViaPrivateNoteId)).toBe(false);
		// 直接リンク先・被リンク元・元ノート自身は重複させない
		expect(data.related.twoHop.some((n) => n.id === linkedPublicNoteId)).toBe(false);
		expect(data.related.twoHop.some((n) => n.id === backlinkPublicNoteId)).toBe(false);
		expect(data.related.twoHop.some((n) => n.id === publicBoxNoteId)).toBe(false);
	});

	it('本文のWikiLinkは同じ著者の公開ノートだけを解決する', async () => {
		const data = await loadPage(wikiSourceNoteId);

		// 同じ著者の公開ノート（box + is_public）
		expect(data.wikiLinks['公開ノート']).toBe(publicBoxNoteId);
		expect(data.wikiLinks['リンク先の公開ノート']).toBe(linkedPublicNoteId);
		// 非公開・inbox・他ユーザー・存在しないノートは含めない
		expect(data.wikiLinks).not.toHaveProperty('非公開ノート');
		expect(data.wikiLinks).not.toHaveProperty('秘密の別名');
		expect(data.wikiLinks).not.toHaveProperty('存在しないノート');
		expect(data.wikiLinks).not.toHaveProperty('公開設定のinbox');
		expect(data.wikiLinks).not.toHaveProperty('他ユーザーの公開ノート');
	});
});
