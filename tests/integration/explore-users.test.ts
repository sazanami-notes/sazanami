import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { ulid } from 'ulid';
import { inArray } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { notes, user, userSettings } from '$lib/server/db/schema';
import { load } from '../../src/routes/(reader)/explore/+page.server';

/**
 * ユーザー探索 /explore の load。
 *
 * - 公開ノート（is_public=true かつ status='box'）を1件以上持つユーザーだけを返す
 * - username / 表示名 / bio の部分一致でサーバー側絞り込み（q）
 * - メールアドレスなどのプライバシー情報は返さない
 */

type ExploreUser = {
	id: string;
	name: string;
	username: string | null;
	image: string | null;
	bio: string;
	publicNoteCount: number;
};

type ExploreData = {
	q: string;
	page: number;
	pageSize: number;
	total: number;
	totalPages: number;
	hasPrev: boolean;
	hasNext: boolean;
	users: ExploreUser[];
};

const ORIGIN = 'https://sazanami.example';
const base = Date.UTC(2025, 0, 1);

function loadExplore(query = '') {
	const url = new URL(`${ORIGIN}/explore${query}`);
	return load({ url } as unknown as Parameters<typeof load>[0]) as Promise<ExploreData>;
}

describe('/explore ユーザー探索の load', () => {
	const suffix = ulid().slice(-8).toLowerCase();
	const aliceId = ulid();
	const bobId = ulid();
	const carolId = ulid();
	const daveId = ulid();
	const ids = [aliceId, bobId, carolId, daveId];
	const aliceUsername = `explore-alice-${suffix}`;
	const bobUsername = `explore-bob-${suffix}`;
	const carolUsername = `explore-carol-${suffix}`;
	const daveUsername = `explore-dave-${suffix}`;
	const aliceName = `Alice Explorer ${suffix}`;
	const bobName = `Bob Writer ${suffix}`;
	const carolName = `Carol Hidden ${suffix}`;

	beforeAll(async () => {
		await db.insert(user).values([
			{
				id: aliceId,
				email: `${aliceUsername}@example.com`,
				name: aliceName,
				username: aliceUsername,
				emailVerified: true,
				twoFactorEnabled: false,
				createdAt: new Date(base),
				updatedAt: new Date(base)
			},
			{
				id: bobId,
				email: `${bobUsername}@example.com`,
				name: bobName,
				username: bobUsername,
				emailVerified: true,
				twoFactorEnabled: false,
				createdAt: new Date(base),
				updatedAt: new Date(base)
			},
			{
				id: carolId,
				email: `${carolUsername}@example.com`,
				name: carolName,
				username: carolUsername,
				emailVerified: true,
				twoFactorEnabled: false,
				createdAt: new Date(base),
				updatedAt: new Date(base)
			},
			{
				id: daveId,
				email: `${daveUsername}@example.com`,
				name: `Dave Silent ${suffix}`,
				username: daveUsername,
				emailVerified: true,
				twoFactorEnabled: false,
				createdAt: new Date(base),
				updatedAt: new Date(base)
			}
		]);

		await db.insert(userSettings).values([
			{ userId: aliceId, bio: `自転車とコーヒー ${suffix}` },
			{ userId: bobId, bio: `日記を書いています ${suffix}` },
			{ userId: carolId, bio: `秘密のメモ ${suffix}` }
		]);

		await db.insert(notes).values([
			// alice: 公開Box 2件 + 非公開Box 1件 + 公開Inbox 1件 → 公開ノート数は2
			{
				id: ulid(),
				userId: aliceId,
				title: `Alice public 1 ${suffix}`,
				content: 'body',
				slug: `alice-public-1-${suffix}`,
				isPublic: true,
				isPinned: false,
				status: 'box',
				createdAt: new Date(base),
				updatedAt: new Date(base + 1000)
			},
			{
				id: ulid(),
				userId: aliceId,
				title: `Alice public 2 ${suffix}`,
				content: 'body',
				slug: `alice-public-2-${suffix}`,
				isPublic: true,
				isPinned: false,
				status: 'box',
				createdAt: new Date(base),
				updatedAt: new Date(base + 2000)
			},
			{
				id: ulid(),
				userId: aliceId,
				title: `Alice private ${suffix}`,
				content: 'secret',
				slug: `alice-private-${suffix}`,
				isPublic: false,
				isPinned: false,
				status: 'box',
				createdAt: new Date(base),
				updatedAt: new Date(base + 3000)
			},
			{
				id: ulid(),
				userId: aliceId,
				title: `Alice public inbox ${suffix}`,
				content: 'wip',
				slug: `alice-public-inbox-${suffix}`,
				isPublic: true,
				isPinned: false,
				status: 'inbox',
				createdAt: new Date(base),
				updatedAt: new Date(base + 4000)
			},
			// bob: 公開Box 1件
			{
				id: ulid(),
				userId: bobId,
				title: `Bob public 1 ${suffix}`,
				content: 'body',
				slug: `bob-public-1-${suffix}`,
				isPublic: true,
				isPinned: false,
				status: 'box',
				createdAt: new Date(base),
				updatedAt: new Date(base + 5000)
			},
			// carol: 非公開Box と 公開Inbox だけ → 一覧に出ない
			{
				id: ulid(),
				userId: carolId,
				title: `Carol private ${suffix}`,
				content: 'secret',
				slug: `carol-private-${suffix}`,
				isPublic: false,
				isPinned: false,
				status: 'box',
				createdAt: new Date(base),
				updatedAt: new Date(base + 6000)
			},
			{
				id: ulid(),
				userId: carolId,
				title: `Carol public inbox ${suffix}`,
				content: 'wip',
				slug: `carol-public-inbox-${suffix}`,
				isPublic: true,
				isPinned: false,
				status: 'inbox',
				createdAt: new Date(base),
				updatedAt: new Date(base + 7000)
			}
		]);
	});

	afterAll(async () => {
		await db.delete(notes).where(inArray(notes.userId, ids));
		await db.delete(userSettings).where(inArray(userSettings.userId, ids));
		await db.delete(user).where(inArray(user.id, ids));
	});

	it('公開ノート（公開Box）を1件以上持つユーザーだけを返す', async () => {
		const data = await loadExplore();

		const returnedIds = data.users.map((entry) => entry.id);
		expect(returnedIds).toContain(aliceId);
		expect(returnedIds).toContain(bobId);
		// 非公開Boxしかない / 公開Inboxしかないユーザーは出ない
		expect(returnedIds).not.toContain(carolId);
		// ノートが1件も無いユーザーは出ない
		expect(returnedIds).not.toContain(daveId);
		expect(data.total).toBe(new Set(returnedIds).size);
	});

	it('公開ノート数は公開Boxの件数だけを数える（非公開・Inboxは数えない）', async () => {
		const data = await loadExplore();
		const byId = new Map(data.users.map((entry) => [entry.id, entry]));

		expect(byId.get(aliceId)?.publicNoteCount).toBe(2);
		expect(byId.get(bobId)?.publicNoteCount).toBe(1);
	});

	it('公開ノート数の多い順に並ぶ', async () => {
		const data = await loadExplore();
		const aliceIndex = data.users.findIndex((entry) => entry.id === aliceId);
		const bobIndex = data.users.findIndex((entry) => entry.id === bobId);

		expect(aliceIndex).toBeGreaterThanOrEqual(0);
		expect(bobIndex).toBeGreaterThan(aliceIndex);
	});

	it('表示名・username・bio と公開ノート数を返し、メールなどは返さない', async () => {
		const data = await loadExplore();
		const alice = data.users.find((entry) => entry.id === aliceId)!;
		const bob = data.users.find((entry) => entry.id === bobId)!;

		expect(alice).toMatchObject({
			name: aliceName,
			username: aliceUsername,
			bio: `自転車とコーヒー ${suffix}`,
			publicNoteCount: 2
		});
		expect(bob).toMatchObject({
			name: bobName,
			username: bobUsername,
			publicNoteCount: 1
		});
		// 返す列は画面に出す項目だけ（email などを含めない）
		expect(Object.keys(alice).sort()).toEqual([
			'bio',
			'id',
			'image',
			'name',
			'publicNoteCount',
			'username'
		]);
		expect(JSON.stringify(data)).not.toContain('@example.com');
	});

	it('q で表示名・username・bio を部分一致検索できる（大文字小文字を無視）', async () => {
		const byName = await loadExplore(`?q=${encodeURIComponent('alice explorer')}`);
		expect(byName.users.map((entry) => entry.id)).toEqual([aliceId]);

		const byUsername = await loadExplore(`?q=${encodeURIComponent(bobUsername.toUpperCase())}`);
		expect(byUsername.users.map((entry) => entry.id)).toEqual([bobId]);

		const byBio = await loadExplore(`?q=${encodeURIComponent(`コーヒー ${suffix}`)}`);
		expect(byBio.users.map((entry) => entry.id)).toEqual([aliceId]);
	});

	it('検索は公開ノートの無いユーザーを拾わない（bioが一致しても除外）', async () => {
		const data = await loadExplore(`?q=${encodeURIComponent(`秘密のメモ ${suffix}`)}`);

		expect(data.users).toEqual([]);
		expect(data.total).toBe(0);
	});

	it('一致が無ければ空で返す', async () => {
		const data = await loadExplore(`?q=${encodeURIComponent(`no-such-user-${suffix}`)}`);

		expect(data.users).toEqual([]);
		expect(data.total).toBe(0);
		expect(data.totalPages).toBe(1);
		expect(data.hasNext).toBe(false);
	});

	it('q の前後空白を落とし、ワイルドカード（%）は文字として扱う', async () => {
		const trimmed = await loadExplore(`?q=${encodeURIComponent(`  alice explorer  `)}`);
		expect(trimmed.q).toBe('alice explorer');
		expect(trimmed.users.map((entry) => entry.id)).toEqual([aliceId]);

		// エスケープしないと全ユーザーに一致してしまう
		const wildcard = await loadExplore(`?q=${encodeURIComponent('%')}`);
		expect(wildcard.users).toEqual([]);
		expect(wildcard.total).toBe(0);
	});

	it('page パラメータが不正でも1ページ目として扱う', async () => {
		const data = await loadExplore('?page=abc');

		expect(data.page).toBe(1);
		expect(data.hasPrev).toBe(false);
	});
});
