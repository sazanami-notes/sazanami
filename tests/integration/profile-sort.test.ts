import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { ulid } from 'ulid';
import { eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { notes, user } from '$lib/server/db/schema';
import { load } from '../../src/routes/(reader)/[username]/+page.server';
import type { NoteListSort } from '$lib/server/db/note-order';

/**
 * 公開プロフィール /[username] の公開ノート一覧の並び替え（?sort=）。
 * 既存のノート一覧（noteListOrderBy）と同じ並び順をサーバー側で全件に適用する。
 */

type ProfileData = {
	isOwner: boolean;
	sort: NoteListSort;
	notes: { id: string; title: string | null; isPinned: boolean }[];
};

const ORIGIN = 'https://sazanami.example';
const base = Date.UTC(2025, 2, 1);

function loadProfile(username: string, query = '') {
	const url = new URL(`${ORIGIN}/${username}${query}`);
	return load({
		params: { username },
		url,
		request: new Request(url),
		locals: { user: null }
	} as unknown as Parameters<typeof load>[0]) as Promise<ProfileData>;
}

describe('/[username] 公開ノート一覧の並び替え', () => {
	const ownerId = ulid();
	const username = `sort-${ownerId.slice(-8).toLowerCase()}`;
	let alphaId: string;
	let betaId: string;
	let gammaId: string;
	let deltaId: string;

	beforeAll(async () => {
		await db.insert(user).values({
			id: ownerId,
			email: `${username}@example.com`,
			name: 'Sort Owner',
			username,
			emailVerified: true,
			twoFactorEnabled: false,
			createdAt: new Date(base),
			updatedAt: new Date(base)
		});

		alphaId = ulid();
		betaId = ulid();
		gammaId = ulid();
		deltaId = ulid();

		await db.insert(notes).values([
			{
				id: alphaId,
				userId: ownerId,
				title: 'Alpha',
				content: 'a',
				slug: `alpha-${ownerId}`,
				isPublic: true,
				isPinned: false,
				status: 'box',
				createdAt: new Date(base + 1000),
				updatedAt: new Date(base + 4000)
			},
			{
				id: betaId,
				userId: ownerId,
				title: 'Beta',
				content: 'b',
				slug: `beta-${ownerId}`,
				isPublic: true,
				isPinned: false,
				status: 'box',
				createdAt: new Date(base + 2000),
				updatedAt: new Date(base + 1000)
			},
			{
				id: gammaId,
				userId: ownerId,
				title: 'Gamma',
				content: 'c',
				slug: `gamma-${ownerId}`,
				isPublic: true,
				isPinned: true,
				status: 'box',
				createdAt: new Date(base + 3000),
				updatedAt: new Date(base + 3000)
			},
			{
				id: deltaId,
				userId: ownerId,
				title: 'Delta',
				content: 'd',
				slug: `delta-${ownerId}`,
				isPublic: true,
				isPinned: false,
				status: 'box',
				createdAt: new Date(base + 4000),
				updatedAt: new Date(base + 2000)
			},
			// 非公開・Inboxは並び順に関係なく出さない
			{
				id: ulid(),
				userId: ownerId,
				title: 'Zeta private',
				content: 'secret',
				slug: `zeta-${ownerId}`,
				isPublic: false,
				isPinned: false,
				status: 'box',
				createdAt: new Date(base + 9000),
				updatedAt: new Date(base + 9000)
			},
			{
				id: ulid(),
				userId: ownerId,
				title: 'Eta inbox',
				content: 'wip',
				slug: `eta-${ownerId}`,
				isPublic: true,
				isPinned: false,
				status: 'inbox',
				createdAt: new Date(base + 9000),
				updatedAt: new Date(base + 9000)
			}
		]);
	});

	afterAll(async () => {
		await db.delete(notes).where(eq(notes.userId, ownerId));
		await db.delete(user).where(eq(user.id, ownerId));
	});

	it('既定（sort未指定）はピン留め優先→更新日降順', async () => {
		const data = await loadProfile(username);

		expect(data.sort).toBe('updatedAt_desc');
		expect(data.notes.map((n) => n.id)).toEqual([gammaId, alphaId, deltaId, betaId]);
	});

	it('sort=updatedAt_asc は更新日昇順', async () => {
		const data = await loadProfile(username, '?sort=updatedAt_asc');

		expect(data.sort).toBe('updatedAt_asc');
		expect(data.notes.map((n) => n.id)).toEqual([betaId, deltaId, gammaId, alphaId]);
	});

	it('sort=createdAt_desc は作成日降順', async () => {
		const data = await loadProfile(username, '?sort=createdAt_desc');

		expect(data.sort).toBe('createdAt_desc');
		expect(data.notes.map((n) => n.id)).toEqual([deltaId, gammaId, betaId, alphaId]);
	});

	it('sort=createdAt_asc は作成日昇順', async () => {
		const data = await loadProfile(username, '?sort=createdAt_asc');

		expect(data.sort).toBe('createdAt_asc');
		expect(data.notes.map((n) => n.id)).toEqual([alphaId, betaId, gammaId, deltaId]);
	});

	it('sort=title_asc / title_desc はタイトル順', async () => {
		const asc = await loadProfile(username, '?sort=title_asc');
		expect(asc.sort).toBe('title_asc');
		expect(asc.notes.map((n) => n.title)).toEqual(['Alpha', 'Beta', 'Delta', 'Gamma']);

		const desc = await loadProfile(username, '?sort=title_desc');
		expect(desc.sort).toBe('title_desc');
		expect(desc.notes.map((n) => n.title)).toEqual(['Gamma', 'Delta', 'Beta', 'Alpha']);
	});

	it('未知の sort は既定（更新日降順）にフォールバックする', async () => {
		const data = await loadProfile(username, '?sort=no_such_sort');

		expect(data.sort).toBe('updatedAt_desc');
		expect(data.notes.map((n) => n.id)).toEqual([gammaId, alphaId, deltaId, betaId]);
	});

	it('どの並び順でも非公開・Inboxのノートは返さない', async () => {
		for (const sort of ['updatedAt_asc', 'createdAt_desc', 'createdAt_asc', 'title_asc']) {
			const data = await loadProfile(username, `?sort=${sort}`);
			expect(data.notes.map((n) => n.title)).not.toContain('Zeta private');
			expect(data.notes.map((n) => n.title)).not.toContain('Eta inbox');
			expect(data.notes).toHaveLength(4);
		}
	});
});
