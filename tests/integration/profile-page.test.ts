import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { ulid } from 'ulid';
import { eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { notes, user } from '$lib/server/db/schema';
import { load } from '../../src/routes/(reader)/[username]/+page.server';

/**
 * 公開プロフィール /[username] の load。
 *
 * Issue #8: 所有者がログインして自分のプロフィールを開いた時も、
 * 公開設定（is_public=true）かつ Box（status='box'）のノートだけを返す。
 * またピン留めノートが先頭に来る（noteListOrderBy('updatedAt_desc')）ことを担保する。
 */

type ProfileData = {
	isOwner: boolean;
	notes: {
		id: string;
		title: string | null;
		isPublic: boolean;
		isPinned: boolean;
		updatedAt: Date;
		excerpt: string;
	}[];
};

const ORIGIN = 'https://sazanami.example';

function loadProfile(username: string, viewerId: string | null) {
	return load({
		params: { username },
		url: new URL(`${ORIGIN}/${username}`),
		request: new Request(`${ORIGIN}/${username}`),
		locals: { user: viewerId ? { id: viewerId } : null }
	} as unknown as Parameters<typeof load>[0]) as Promise<ProfileData>;
}

describe('/[username] プロフィールページの load', () => {
	let ownerId: string;
	let username: string;
	let pinnedPublicId: string;
	let newestPublicId: string;
	let olderPublicId: string;
	let privateBoxId: string;
	let publicInboxId: string;

	const base = Date.UTC(2025, 0, 1);

	beforeAll(async () => {
		ownerId = ulid();
		username = `profile-${ownerId.slice(-8).toLowerCase()}`;

		await db.insert(user).values({
			id: ownerId,
			email: `${username}@example.com`,
			name: 'Profile Owner',
			username,
			emailVerified: false,
			twoFactorEnabled: false,
			createdAt: new Date(base),
			updatedAt: new Date(base)
		});

		pinnedPublicId = ulid();
		newestPublicId = ulid();
		olderPublicId = ulid();
		privateBoxId = ulid();
		publicInboxId = ulid();

		await db.insert(notes).values([
			{
				id: pinnedPublicId,
				userId: ownerId,
				title: 'ピン留め公開ノート',
				content: 'ピン留め本文',
				isPublic: true,
				isPinned: true,
				status: 'box',
				slug: 'pinned-public',
				createdAt: new Date(base),
				// 更新日は古いが、ピン留めなので先頭に来る
				updatedAt: new Date(base + 1000)
			},
			{
				id: newestPublicId,
				userId: ownerId,
				title: '最新の公開ノート',
				content: '最新本文',
				isPublic: true,
				isPinned: false,
				status: 'box',
				slug: 'newest-public',
				createdAt: new Date(base),
				updatedAt: new Date(base + 3000)
			},
			{
				id: olderPublicId,
				userId: ownerId,
				title: '古い公開ノート',
				content: '古い本文',
				isPublic: true,
				isPinned: false,
				status: 'box',
				slug: 'older-public',
				createdAt: new Date(base),
				updatedAt: new Date(base + 2000)
			},
			{
				id: privateBoxId,
				userId: ownerId,
				title: '非公開Boxノート',
				content: '秘密の本文',
				isPublic: false,
				// ピン留めされていても非公開なので所有者にも出さない
				isPinned: true,
				status: 'box',
				slug: 'private-box',
				createdAt: new Date(base),
				updatedAt: new Date(base + 9000)
			},
			{
				id: publicInboxId,
				userId: ownerId,
				title: '公開Inboxノート',
				content: '走り書き',
				isPublic: true,
				isPinned: false,
				status: 'inbox',
				slug: 'public-inbox',
				createdAt: new Date(base),
				updatedAt: new Date(base + 8000)
			}
		]);
	});

	afterAll(async () => {
		await db.delete(notes).where(eq(notes.userId, ownerId));
		await db.delete(user).where(eq(user.id, ownerId));
	});

	it('所有者がログインして開いても公開Boxノートだけを返す（非公開・inboxは返さない）', async () => {
		const data = await loadProfile(username, ownerId);

		expect(data.isOwner).toBe(true);
		const ids = data.notes.map((n) => n.id);
		expect(ids).toHaveLength(3);
		expect(ids).not.toContain(privateBoxId);
		expect(ids).not.toContain(publicInboxId);
		expect(data.notes.every((n) => n.isPublic)).toBe(true);
		expect(data.notes.every((n) => !n.excerpt.includes('秘密'))).toBe(true);
	});

	it('訪問者にも同じ公開Boxノートだけを返す', async () => {
		const data = await loadProfile(username, null);

		expect(data.isOwner).toBe(false);
		expect(data.notes.map((n) => n.id)).toEqual([pinnedPublicId, newestPublicId, olderPublicId]);
	});

	it('ピン留めノートが先頭に来て、それ以降は更新日降順で並ぶ', async () => {
		const ownerData = await loadProfile(username, ownerId);
		const visitorData = await loadProfile(username, ulid());

		for (const data of [ownerData, visitorData]) {
			expect(data.notes.map((n) => n.id)).toEqual([
				pinnedPublicId,
				newestPublicId,
				olderPublicId
			]);
			expect(data.notes.map((n) => n.isPinned)).toEqual([true, false, false]);
		}
	});

	it('返すノートにカード表示用の title/isPublic/isPinned/updatedAt/excerpt を含む', async () => {
		const data = await loadProfile(username, ownerId);
		const pinned = data.notes.find((n) => n.id === pinnedPublicId)!;

		expect(pinned.title).toBe('ピン留め公開ノート');
		expect(pinned.isPublic).toBe(true);
		expect(pinned.isPinned).toBe(true);
		expect(pinned.updatedAt).toEqual(new Date(base + 1000));
		expect(pinned.excerpt).toBe('ピン留め本文');
	});
});
