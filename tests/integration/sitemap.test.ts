import { describe, it, expect, beforeAll } from 'vitest';
import { ulid } from 'ulid';
import { db } from '$lib/server/db';
import { notes, user } from '$lib/server/db/schema';
import { GET } from '../../src/routes/sitemap.xml/+server';

const ORIGIN = 'https://sazanami.example';

async function fetchSitemap(origin = ORIGIN) {
	const response = await GET({
		url: new URL(`${origin}/sitemap.xml`)
	} as unknown as Parameters<typeof GET>[0]);
	return {
		response,
		body: await response.text()
	};
}

describe('GET /sitemap.xml', () => {
	let ownerId: string;
	let ownerUsername: string;
	let otherUserId: string;
	let otherUsername: string;
	let noPublicUserId: string;
	let noPublicUsername: string;
	let publicNoteId: string;
	let privateNoteId: string;
	let publicInboxId: string;
	let publicArchivedId: string;
	let otherPublicNoteId: string;
	let otherPrivateNoteId: string;
	let noPublicPrivateNoteId: string;

	const base = Date.UTC(2025, 5, 1);

	beforeAll(async () => {
		ownerId = ulid();
		ownerUsername = `sitemap-owner-${ownerId.slice(-8).toLowerCase()}&x`;
		otherUserId = ulid();
		otherUsername = `sitemap-other-${otherUserId.slice(-8).toLowerCase()}`;
		noPublicUserId = ulid();
		noPublicUsername = `sitemap-nopublic-${noPublicUserId.slice(-8).toLowerCase()}`;

		await db.insert(user).values([
			{
				id: ownerId,
				email: `${ownerId}@example.com`,
				name: 'Sitemap Owner',
				username: ownerUsername,
				emailVerified: false,
				twoFactorEnabled: false,
				createdAt: new Date(base),
				updatedAt: new Date(base)
			},
			{
				id: otherUserId,
				email: `${otherUserId}@example.com`,
				name: 'Sitemap Other',
				username: otherUsername,
				emailVerified: false,
				twoFactorEnabled: false,
				createdAt: new Date(base),
				updatedAt: new Date(base)
			},
			{
				id: noPublicUserId,
				email: `${noPublicUserId}@example.com`,
				name: 'No Public Notes',
				username: noPublicUsername,
				emailVerified: false,
				twoFactorEnabled: false,
				createdAt: new Date(base),
				updatedAt: new Date(base)
			}
		]);

		publicNoteId = ulid();
		privateNoteId = ulid();
		publicInboxId = ulid();
		publicArchivedId = ulid();
		otherPublicNoteId = ulid();
		otherPrivateNoteId = ulid();
		noPublicPrivateNoteId = ulid();

		await db.insert(notes).values([
			{
				id: publicNoteId,
				userId: ownerId,
				title: '公開ノート',
				content: '公開本文',
				slug: 'sitemap-public',
				isPublic: true,
				status: 'box',
				createdAt: new Date(base),
				updatedAt: new Date('2025-06-02T03:04:05.000Z')
			},
			{
				id: privateNoteId,
				userId: ownerId,
				title: '非公開ノート',
				content: '非公開本文',
				slug: 'sitemap-private',
				isPublic: false,
				status: 'box',
				createdAt: new Date(base),
				updatedAt: new Date('2025-06-03T03:04:05.000Z')
			},
			{
				id: publicInboxId,
				userId: ownerId,
				title: 'Inboxの公開ノート',
				content: 'Inbox本文',
				slug: 'sitemap-inbox',
				isPublic: true,
				status: 'inbox',
				createdAt: new Date(base),
				updatedAt: new Date('2025-06-04T03:04:05.000Z')
			},
			{
				id: publicArchivedId,
				userId: ownerId,
				title: 'アーカイブの公開ノート',
				content: 'アーカイブ本文',
				slug: 'sitemap-archived',
				isPublic: true,
				status: 'archived',
				createdAt: new Date(base),
				updatedAt: new Date('2025-06-05T03:04:05.000Z')
			},
			{
				id: otherPublicNoteId,
				userId: otherUserId,
				title: '別ユーザーの公開ノート',
				content: '別ユーザー本文',
				slug: 'sitemap-other-public',
				isPublic: true,
				status: 'box',
				createdAt: new Date(base),
				updatedAt: new Date('2025-06-06T03:04:05.000Z')
			},
			{
				id: otherPrivateNoteId,
				userId: otherUserId,
				title: '別ユーザーの非公開ノート',
				content: '別ユーザー非公開',
				slug: 'sitemap-other-private',
				isPublic: false,
				status: 'box',
				createdAt: new Date(base),
				updatedAt: new Date('2025-06-07T03:04:05.000Z')
			},
			{
				id: noPublicPrivateNoteId,
				userId: noPublicUserId,
				title: '公開ノートが無いユーザーの非公開ノート',
				content: '非公開のみ',
				slug: 'sitemap-nopublic-private',
				isPublic: false,
				status: 'box',
				createdAt: new Date(base),
				updatedAt: new Date('2025-06-08T03:04:05.000Z')
			}
		]);
	});

	it('公開ノートと公開プロフィールだけを origin 付きで返す', async () => {
		const { response, body } = await fetchSitemap();

		expect(response.status).toBe(200);
		expect(response.headers.get('content-type')).toBe('application/xml; charset=utf-8');
		expect(response.headers.get('cache-control')).toBe('public, max-age=3600');
		expect(body).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
		expect(body).toContain(`<loc>${ORIGIN}/p/${publicNoteId}</loc>`);
		expect(body).toContain('<lastmod>2025-06-02T03:04:05.000Z</lastmod>');
		expect(body).toContain(`<loc>${ORIGIN}/${ownerUsername.replace('&', '&amp;')}</loc>`);
		expect(body).toContain(`<loc>${ORIGIN}/p/${otherPublicNoteId}</loc>`);
		// 静的な公開ページも必ず含める
		expect(body).toContain(`<loc>${ORIGIN}/</loc>`);
		expect(body).toContain(`<loc>${ORIGIN}/about</loc>`);
		expect(body).toContain(`<loc>${ORIGIN}/terms</loc>`);
		expect(body).toContain(`<loc>${ORIGIN}/privacy</loc>`);
		expect(body).toContain(`<loc>${ORIGIN}/docs</loc>`);

		// 非公開・box以外のノートは含めない
		expect(body).not.toContain(privateNoteId);
		expect(body).not.toContain(publicInboxId);
		expect(body).not.toContain(publicArchivedId);
		expect(body).not.toContain(otherPrivateNoteId);
		expect(body).not.toContain(noPublicPrivateNoteId);
		// 公開ノートが無いユーザーはプロフィールを含めない
		expect(body).not.toContain(noPublicUsername);
		expect(body).not.toContain(`<loc>${ORIGIN}/${noPublicUserId}</loc>`);
	});

	it('dev/betaホストでは空のurlsetを返し、URLを出さない', async () => {
		for (const host of [
			'sazanami-dev.example',
			'dev.sznm.f5.si',
			'dev.sazanami-note.app',
			'beta.sazanami-note.app'
		]) {
			const { response, body } = await fetchSitemap(`https://${host}`);
			expect(response.status).toBe(200);
			expect(body).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
			expect(body).not.toContain('<url>');
			expect(body).not.toContain(publicNoteId);
		}
	});
});
