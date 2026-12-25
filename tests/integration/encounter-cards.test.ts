import { describe, it, expect, afterAll, vi } from 'vitest';
import { ulid } from 'ulid';
import { db } from '$lib/server/db';
import { notes, noteTags, tags, user, userSettings } from '$lib/server/db/schema';
import { eq, inArray } from 'drizzle-orm';
import type { RequestEvent, ServerLoadEvent } from '@sveltejs/kit';

import { GET as getEncounter } from '../../src/routes/api/notes/encounter/+server';
import { load as loadEncounters } from '../../src/routes/(app)/home/encounters/+page.server';
import { ENCOUNTER_SET_SIZE } from '$lib/utils/encounter-set';

// auth モック（ルートはロード時に createAuth() を呼ぶ）
const { mockAuth } = vi.hoisted(() => ({
	mockAuth: { api: { getSession: vi.fn() } }
}));

vi.mock('$lib/server/auth', () => ({
	createAuth: vi.fn(() => mockAuth)
}));

const mockSession = {
	user: {
		id: 'encounterCardsUser',
		email: 'encounter-cards@example.com',
		name: 'Encounter Cards User',
		emailVerified: false,
		twoFactorEnabled: false,
		createdAt: new Date(),
		updatedAt: new Date()
	},
	session: {
		id: ulid(),
		userId: 'encounterCardsUser',
		expiresAt: new Date(Date.now() + 1000 * 60 * 60),
		createdAt: new Date(),
		updatedAt: new Date(),
		token: 'dummy-token'
	}
};

type EncounterNote = {
	id: string;
	title: string;
	content: string | null;
	slug: string;
	createdAt: string;
	updatedAt: string;
	tags: string[];
	isPublic: boolean;
	isPinned: boolean;
	status: string;
	encounterCount: number;
};

type EncounterApiResponse = {
	note?: EncounterNote | null;
	notes?: EncounterNote[];
};

function setSessionFor(userId: string) {
	mockSession.user.id = userId;
	mockSession.session.userId = userId;
	mockAuth.api.getSession.mockResolvedValueOnce(mockSession);
}

const createMockRequestHandlerParams = (url: string, method: string): RequestEvent => {
	const request = new Request(url, { method, headers: { 'Content-Type': 'application/json' } });
	return {
		request,
		url: new URL(request.url),
		params: {},
		cookies: {
			get: vi.fn(),
			set: vi.fn(),
			delete: vi.fn(),
			serialize: vi.fn(),
			getAll: vi.fn()
		},
		fetch: vi.fn(),
		getClientAddress: vi.fn(() => '127.0.0.1'),
		locals: { user: mockSession.user, session: mockSession.session, auth: mockAuth.api },
		platform: { env: { DB: {} } },
		route: { id: '/api/notes/encounter' },
		setHeaders: vi.fn(),
		isDataRequest: false,
		isSubRequest: false
	} as unknown as RequestEvent;
};

const createMockLoadEvent = (path: string): ServerLoadEvent => {
	const url = new URL(`http://localhost${path}`);
	const request = new Request(url);
	return {
		request,
		url,
		params: {},
		locals: {},
		cookies: { get: vi.fn(), set: vi.fn(), delete: vi.fn(), serialize: vi.fn(), getAll: vi.fn() },
		fetch: vi.fn(),
		getClientAddress: () => '127.0.0.1',
		platform: undefined,
		route: { id: '/home/encounters' },
		setHeaders: vi.fn(),
		isDataRequest: false,
		isSubRequest: false
	} as unknown as ServerLoadEvent;
};

async function createUserWithNotes(
	noteCount: number,
	overrides: Partial<typeof notes.$inferInsert>[] = []
) {
	const userId = ulid();
	await db.insert(user).values({
		id: userId,
		name: `Encounter User ${userId}`,
		email: `encounter-cards-${userId}@test.com`,
		emailVerified: false,
		createdAt: new Date(),
		updatedAt: new Date()
	});

	const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
	const rows = Array.from({ length: noteCount }, (_, i) => ({
		id: ulid(),
		userId,
		title: `Encounter card note ${i}`,
		slug: `encounter-card-${i}-${ulid()}`,
		content: `本文 ${i}`,
		status: 'inbox',
		createdAt: threeDaysAgo,
		updatedAt: threeDaysAgo,
		...overrides[i]
	}));
	if (rows.length > 0) await db.insert(notes).values(rows);
	return { userId, noteIds: rows.map((row) => row.id) };
}

async function cleanupUser(userId: string) {
	const ownNoteIds = (
		await db.select({ id: notes.id }).from(notes).where(eq(notes.userId, userId))
	).map((row) => row.id);
	if (ownNoteIds.length > 0) {
		await db.delete(noteTags).where(inArray(noteTags.noteId, ownNoteIds));
	}
	await db.delete(userSettings).where(eq(userSettings.userId, userId));
	await db.delete(notes).where(eq(notes.userId, userId));
	await db.delete(user).where(eq(user.id, userId));
}

describe('出会いカード: 複数枚取得 API', () => {
	const userIds: string[] = [];

	afterAll(async () => {
		for (const id of userIds) await cleanupUser(id);
	});

	it('count=4 で重複なしの4枚を返し、続けて呼ぶと同じノートを出さない', async () => {
		const { userId, noteIds } = await createUserWithNotes(8);
		userIds.push(userId);

		setSessionFor(userId);
		const firstRes = await getEncounter(
			createMockRequestHandlerParams(
				'http://localhost/api/notes/encounter?count=4',
				'GET'
			) as Parameters<typeof getEncounter>[0]
		);
		expect(firstRes.status).toBe(200);
		const first = (await firstRes.json()) as EncounterApiResponse;
		expect(first.notes).toHaveLength(4);
		expect(first.note?.id).toBe(first.notes![0].id);
		const firstIds = first.notes!.map((note) => note.id);
		expect(new Set(firstIds).size).toBe(4);
		for (const note of first.notes!) {
			expect(note.tags).toEqual([]);
			expect(note.encounterCount).toBe(1);
			expect(noteIds).toContain(note.id);
		}

		// 1回目で選ばれた4件は lastEncounteredAt が付く
		const consumed = await db
			.select({
				id: notes.id,
				encounterCount: notes.encounterCount,
				lastEncounteredAt: notes.lastEncounteredAt
			})
			.from(notes)
			.where(inArray(notes.id, firstIds));
		expect(
			consumed.every((row) => row.encounterCount === 1 && row.lastEncounteredAt !== null)
		).toBe(true);

		// 2回目は残りの4件だけ（1回目と重複しない）
		setSessionFor(userId);
		const secondRes = await getEncounter(
			createMockRequestHandlerParams(
				'http://localhost/api/notes/encounter?count=4',
				'GET'
			) as Parameters<typeof getEncounter>[0]
		);
		const second = (await secondRes.json()) as EncounterApiResponse;
		expect(second.notes).toHaveLength(4);
		const secondIds = second.notes!.map((note) => note.id);
		expect(secondIds.filter((id) => firstIds.includes(id))).toEqual([]);
		expect([...firstIds, ...secondIds].sort()).toEqual([...noteIds].sort());

		// 全件クーリングオフ中なので3回目は空
		setSessionFor(userId);
		const thirdRes = await getEncounter(
			createMockRequestHandlerParams(
				'http://localhost/api/notes/encounter?count=4',
				'GET'
			) as Parameters<typeof getEncounter>[0]
		);
		const third = (await thirdRes.json()) as EncounterApiResponse;
		expect(third.notes).toEqual([]);
		expect(third.note).toBeNull();
	});

	it('count 未指定は従来どおり1件（note と notes の両方に返る）', async () => {
		const { userId } = await createUserWithNotes(2);
		userIds.push(userId);

		setSessionFor(userId);
		const response = await getEncounter(
			createMockRequestHandlerParams('http://localhost/api/notes/encounter', 'GET') as Parameters<
				typeof getEncounter
			>[0]
		);
		const body = (await response.json()) as EncounterApiResponse;
		expect(body.notes).toHaveLength(1);
		expect(body.note?.id).toBe(body.notes![0].id);
		expect(body.note?.encounterCount).toBe(1);
	});

	it('exclude に指定したノートは同じセットに出さない', async () => {
		const { userId, noteIds } = await createUserWithNotes(3);
		userIds.push(userId);
		const [excludedId, ...expectedIds] = noteIds;

		setSessionFor(userId);
		const response = await getEncounter(
			createMockRequestHandlerParams(
				`http://localhost/api/notes/encounter?count=2&exclude=${excludedId}`,
				'GET'
			) as Parameters<typeof getEncounter>[0]
		);
		const body = (await response.json()) as EncounterApiResponse;
		expect(body.notes!.map((note) => note.id).sort()).toEqual([...expectedIds].sort());

		const excluded = await db
			.select({ encounterCount: notes.encounterCount, lastEncounteredAt: notes.lastEncounteredAt })
			.from(notes)
			.where(eq(notes.id, excludedId));
		expect(excluded[0].encounterCount).toBe(0);
		expect(excluded[0].lastEncounteredAt).toBeNull();
	});

	it('count が不正なら1件として扱う', async () => {
		const { userId } = await createUserWithNotes(3);
		userIds.push(userId);

		setSessionFor(userId);
		const response = await getEncounter(
			createMockRequestHandlerParams(
				'http://localhost/api/notes/encounter?count=abc',
				'GET'
			) as Parameters<typeof getEncounter>[0]
		);
		const body = (await response.json()) as EncounterApiResponse;
		expect(body.notes).toHaveLength(1);
	});

	it('配信モードONなら複数枚取得でも非公開ノートを出さない', async () => {
		const { userId, noteIds } = await createUserWithNotes(2, [
			{ status: 'inbox', isPublic: true },
			{ status: 'inbox', isPublic: false }
		]);
		userIds.push(userId);
		const [publicId] = noteIds;

		await db.insert(userSettings).values({ userId, broadcastMode: true });

		setSessionFor(userId);
		const response = await getEncounter(
			createMockRequestHandlerParams(
				'http://localhost/api/notes/encounter?count=4',
				'GET'
			) as Parameters<typeof getEncounter>[0]
		);
		const body = (await response.json()) as EncounterApiResponse;
		expect(body.notes!.map((note) => note.id)).toEqual([publicId]);
	});
});

describe('出会いカード: ページ load', () => {
	const userIds: string[] = [];

	afterAll(async () => {
		for (const id of userIds) await cleanupUser(id);
	});

	it('初回は複数枚（4枚）を取得して encounterCount を記録する', async () => {
		const { userId } = await createUserWithNotes(6);
		userIds.push(userId);

		setSessionFor(userId);
		const data = (await loadEncounters(
			createMockLoadEvent('/home/encounters') as never
		)) as unknown as { encounters: EncounterNote[] };
		expect(data.encounters).toHaveLength(ENCOUNTER_SET_SIZE);
		expect(new Set(data.encounters.map((note) => note.id)).size).toBe(ENCOUNTER_SET_SIZE);

		const rows = await db
			.select({ encounterCount: notes.encounterCount })
			.from(notes)
			.where(eq(notes.userId, userId));
		expect(rows.filter((row) => row.encounterCount === 1)).toHaveLength(ENCOUNTER_SET_SIZE);
	});

	it('ids クエリのセットを表示順のまま復元し、出会い記録は更新しない', async () => {
		const { userId, noteIds } = await createUserWithNotes(3);
		userIds.push(userId);
		const [firstId, secondId, thirdId] = noteIds;

		// タグ付きノートもカード用の形で返る
		const tagId = ulid();
		const tagName = `encounter-tag-${ulid()}`;
		await db.insert(tags).values({ id: tagId, name: tagName, createdAt: new Date() });
		await db.insert(noteTags).values({ noteId: secondId, tagId });

		setSessionFor(userId);
		const data = (await loadEncounters(
			createMockLoadEvent(`/home/encounters?ids=${thirdId},${firstId},${secondId}`) as never
		)) as unknown as { encounters: EncounterNote[] };

		expect(data.encounters.map((note) => note.id)).toEqual([thirdId, firstId, secondId]);
		const tagged = data.encounters.find((note) => note.id === secondId);
		expect(tagged?.tags).toEqual([tagName]);
		expect(data.encounters[0]).toHaveProperty('isPinned');
		expect(data.encounters[0]).toHaveProperty('resolvedLinks');

		// 復元では消費しない（backで戻った時に encounterCount が増えない）
		const rows = await db
			.select({ encounterCount: notes.encounterCount, lastEncounteredAt: notes.lastEncounteredAt })
			.from(notes)
			.where(eq(notes.userId, userId));
		expect(rows.every((row) => row.encounterCount === 0 && row.lastEncounteredAt === null)).toBe(
			true
		);
	});

	it('ids に他人のノート・ゴミ箱・重複・不正IDが混ざっても本人の有効なノートだけ返す', async () => {
		const { userId, noteIds } = await createUserWithNotes(2, [
			{ status: 'inbox' },
			{ status: 'trash' }
		]);
		userIds.push(userId);
		const [validId, trashedId] = noteIds;

		const other = await createUserWithNotes(1);
		userIds.push(other.userId);

		setSessionFor(userId);
		const data = (await loadEncounters(
			createMockLoadEvent(
				`/home/encounters?ids=${validId},${validId},${other.noteIds[0]},${trashedId},bad%20id`
			) as never
		)) as unknown as { encounters: EncounterNote[] };
		expect(data.encounters.map((note) => note.id)).toEqual([validId]);
	});

	it('配信モードONなら ids 指定でも非公開ノートを返さない', async () => {
		const { userId, noteIds } = await createUserWithNotes(2, [
			{ status: 'inbox', isPublic: true },
			{ status: 'inbox', isPublic: false }
		]);
		userIds.push(userId);
		const [publicId, privateId] = noteIds;

		await db.insert(userSettings).values({ userId, broadcastMode: true });

		setSessionFor(userId);
		const data = (await loadEncounters(
			createMockLoadEvent(`/home/encounters?ids=${publicId},${privateId}`) as never
		)) as unknown as { encounters: EncounterNote[] };
		expect(data.encounters.map((note) => note.id)).toEqual([publicId]);
	});

	it('ids が全て無効なら新しいセットを引く', async () => {
		const { userId, noteIds } = await createUserWithNotes(2);
		userIds.push(userId);

		setSessionFor(userId);
		const data = (await loadEncounters(
			createMockLoadEvent('/home/encounters?ids=doesnotexist') as never
		)) as unknown as { encounters: EncounterNote[] };
		expect(data.encounters.map((note) => note.id).sort()).toEqual([...noteIds].sort());
	});

	it('未認証なら /login へリダイレクトする', async () => {
		mockAuth.api.getSession.mockResolvedValueOnce(null);
		await expect(
			loadEncounters(createMockLoadEvent('/home/encounters') as never)
		).rejects.toMatchObject({
			status: 302,
			location: '/login'
		});
	});
});
