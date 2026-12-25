import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { ulid } from 'ulid';
import { db } from '$lib/server/db';
import { apiTokens, attachments, notes, user } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import { generateRawToken, sha256Hex } from '$lib/server/api-auth';
import {
	GET as listImages,
	OPTIONS as listImagesOptions
} from '../../src/routes/api/v1/images/+server';
import {
	GET as getImage,
	OPTIONS as getImageOptions
} from '../../src/routes/api/v1/images/[key]/+server';
import {
	PUT as setImageAlt,
	OPTIONS as setImageAltOptions
} from '../../src/routes/api/v1/images/alt/+server';

const userId = ulid();
const otherUserId = ulid();
const writeToken = generateRawToken();
const readToken = generateRawToken();

const attA = ulid();
const attB = ulid();
const attC = ulid();
const attOther = ulid();
const attMissing = ulid();

const noteDocId = ulid();
const noteNullId = ulid();
const noteOtherId = ulid();

const KEY_A = `${attA}.png`;
const KEY_B = `${attB}.jpg`;
const KEY_C = `${attC}.webp`;
const KEY_OTHER = `${attOther}.png`;

const noteDocUpdatedAt = new Date(Date.now() - 30_000);
const noteNullUpdatedAt = new Date(Date.now() - 60_000);

const IMAGE_BYTES = 'fake-png-bytes';

function fakeBucket() {
	return {
		get: vi.fn(async (key: string) => {
			if (key === `uploads/${KEY_A}`) {
				return { body: IMAGE_BYTES, size: IMAGE_BYTES.length, httpEtag: '"etag-a"' };
			}
			return null;
		})
	};
}

function makeEvent(
	url: string,
	method: string,
	token?: string,
	body?: unknown,
	params?: Record<string, string>,
	env: Record<string, unknown> = {}
): never {
	const headers: Record<string, string> = { 'Content-Type': 'application/json' };
	if (token) headers.Authorization = `Bearer ${token}`;
	const request = new Request(url, {
		method,
		headers,
		body: body === undefined ? undefined : JSON.stringify(body)
	});
	return {
		request,
		url: new URL(url),
		params: params ?? {},
		cookies: { get: () => undefined, set: () => undefined, delete: () => undefined },
		locals: {},
		platform: { env }
	} as unknown as never;
}

async function json(res: Response) {
	return (await res.json()) as Record<string, unknown>;
}

const noteDocContent = `# 見出し

![photo.png](/uploads/${KEY_A})

本文テキストと[リンク](https://example.com)。

![美しい夕焼け](/uploads/${KEY_B})

![secret](/uploads/${KEY_OTHER})

![noatt](/uploads/${attMissing}.png)
`;

const noteDocContentDoc = JSON.stringify({
	type: 'doc',
	content: [
		{ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: '見出し' }] },
		{ type: 'image', attrs: { src: `/uploads/${KEY_A}`, alt: 'photo.png', title: null } },
		{ type: 'paragraph', content: [{ type: 'text', text: '本文テキストとリンク。' }] },
		{
			type: 'image',
			attrs: {
				src: `/uploads/${KEY_B}`,
				alt: '美しい夕焼け',
				title: null
			}
		}
	]
});

const noteNullContent = `前 ![extra.webp](https://sazanami-note.app/uploads/${KEY_C}) 後`;

async function loadNote(id: string) {
	const [row] = await db.select().from(notes).where(eq(notes.id, id)).limit(1);
	return row;
}

describe('API v1 画像（一覧・取得・alt更新）', () => {
	beforeAll(async () => {
		const now = new Date();
		await db.insert(user).values([
			{
				id: userId,
				name: 'Image API User',
				email: `image-api-${userId}@example.com`,
				emailVerified: false,
				createdAt: now,
				updatedAt: now
			},
			{
				id: otherUserId,
				name: 'Image API Other',
				email: `image-api-other-${otherUserId}@example.com`,
				emailVerified: false,
				createdAt: now,
				updatedAt: now
			}
		]);

		await db.insert(apiTokens).values([
			{
				id: ulid(),
				userId,
				name: 'write token',
				tokenHash: await sha256Hex(writeToken),
				prefix: 'sznm_write…',
				scopes: 'read,write',
				createdAt: now
			},
			{
				id: ulid(),
				userId,
				name: 'read token',
				tokenHash: await sha256Hex(readToken),
				prefix: 'sznm_read…',
				scopes: 'read',
				createdAt: now
			}
		]);

		await db.insert(attachments).values([
			{
				id: attA,
				userId,
				fileName: 'photo.png',
				filePath: `uploads/${KEY_A}`,
				mimeType: 'image/png',
				fileSize: 16,
				createdAt: now
			},
			{
				id: attB,
				userId,
				fileName: 'cat-01.jpg',
				filePath: `uploads/${KEY_B}`,
				mimeType: 'image/jpeg',
				fileSize: 16,
				createdAt: now
			},
			{
				id: attC,
				userId,
				fileName: 'extra.webp',
				filePath: `uploads/${KEY_C}`,
				mimeType: 'image/webp',
				fileSize: 16,
				createdAt: now
			},
			{
				id: attOther,
				userId: otherUserId,
				fileName: 'secret.png',
				filePath: `uploads/${KEY_OTHER}`,
				mimeType: 'image/png',
				fileSize: 16,
				createdAt: now
			}
		]);

		await db.insert(notes).values([
			{
				id: noteDocId,
				userId,
				title: 'ドキュメントあり',
				slug: `doc-${noteDocId}`,
				content: noteDocContent,
				contentDoc: noteDocContentDoc,
				status: 'inbox',
				isPublic: false,
				createdAt: noteDocUpdatedAt,
				updatedAt: noteDocUpdatedAt
			},
			{
				id: noteNullId,
				userId,
				title: 'ドキュメントなし',
				slug: `null-${noteNullId}`,
				content: noteNullContent,
				contentDoc: null,
				status: 'inbox',
				isPublic: false,
				createdAt: noteNullUpdatedAt,
				updatedAt: noteNullUpdatedAt
			},
			{
				id: noteOtherId,
				userId: otherUserId,
				title: '他人のノート',
				slug: `other-${noteOtherId}`,
				content: `![secret](/uploads/${KEY_OTHER})`,
				contentDoc: null,
				status: 'inbox',
				isPublic: false,
				createdAt: now,
				updatedAt: now
			}
		]);
	});

	afterAll(async () => {
		await db.delete(notes).where(eq(notes.userId, userId));
		await db.delete(notes).where(eq(notes.userId, otherUserId));
		await db.delete(attachments).where(eq(attachments.userId, userId));
		await db.delete(attachments).where(eq(attachments.userId, otherUserId));
		await db.delete(apiTokens).where(eq(apiTokens.userId, userId));
		await db.delete(user).where(eq(user.id, userId));
		await db.delete(user).where(eq(user.id, otherUserId));
	});

	describe('GET /api/v1/images', () => {
		it('未認証は401', async () => {
			const res = await listImages(makeEvent('http://x/api/v1/images', 'GET'));
			expect(res.status).toBe(401);
			const body = await json(res);
			expect((body.error as { code: string }).code).toBe('unauthorized');
		});

		it('readトークンで一覧を返す（本人所有の添付だけ・正規化URL・updatedAt desc）', async () => {
			const res = await listImages(makeEvent('http://x/api/v1/images', 'GET', readToken));
			expect(res.status).toBe(200);
			const body = await json(res);
			expect(body.total).toBe(3);
			expect(body.limit).toBe(50);
			expect(body.offset).toBe(0);

			const images = body.images as Array<Record<string, unknown>>;
			expect(images.map((image) => image.key)).toEqual([KEY_A, KEY_B, KEY_C]);

			expect(images[0]).toEqual({
				noteId: noteDocId,
				noteTitle: 'ドキュメントあり',
				url: `/uploads/${KEY_A}`,
				key: KEY_A,
				alt: 'photo.png',
				missingAlt: true,
				updatedAt: noteDocUpdatedAt.toISOString()
			});
			// 日本語のaltはmissingではない
			expect(images[1].missingAlt).toBe(false);
			expect(images[1].alt).toBe('美しい夕焼け');
			// 絶対URLで書かれた画像も /uploads/<key> に正規化され、ファイル名altはmissing扱い
			expect(images[2]).toEqual({
				noteId: noteNullId,
				noteTitle: 'ドキュメントなし',
				url: `/uploads/${KEY_C}`,
				key: KEY_C,
				alt: 'extra.webp',
				missingAlt: true,
				updatedAt: noteNullUpdatedAt.toISOString()
			});
		});

		it('missingAlt=1 で alt 未設定の画像だけを返す', async () => {
			const res = await listImages(
				makeEvent('http://x/api/v1/images?missingAlt=1', 'GET', readToken)
			);
			expect(res.status).toBe(200);
			const body = await json(res);
			const images = body.images as Array<Record<string, unknown>>;
			expect(body.total).toBe(2);
			expect(images.map((image) => image.key)).toEqual([KEY_A, KEY_C]);
		});

		it('missingAlt=true も同じ', async () => {
			const res = await listImages(
				makeEvent('http://x/api/v1/images?missingAlt=true', 'GET', readToken)
			);
			const body = await json(res);
			expect(body.total).toBe(2);
		});

		it('limit と offset でページングし、total は絞り込み後の総数', async () => {
			const page1 = await listImages(makeEvent('http://x/api/v1/images?limit=1', 'GET', readToken));
			const body1 = await json(page1);
			expect((body1.images as unknown[]).length).toBe(1);
			expect((body1.images as Array<{ key: string }>)[0].key).toBe(KEY_A);
			expect(body1.total).toBe(3);
			expect(body1.limit).toBe(1);

			const page2 = await listImages(
				makeEvent('http://x/api/v1/images?limit=1&offset=1', 'GET', readToken)
			);
			const body2 = await json(page2);
			expect((body2.images as Array<{ key: string }>)[0].key).toBe(KEY_B);
			expect(body2.offset).toBe(1);
		});

		it('limit は100で上限クランプされる', async () => {
			const res = await listImages(makeEvent('http://x/api/v1/images?limit=999', 'GET', readToken));
			const body = await json(res);
			expect(body.limit).toBe(100);
		});
	});

	describe('GET /api/v1/images/[key]', () => {
		it('未認証は401', async () => {
			const res = await getImage(
				makeEvent(
					`http://x/api/v1/images/${KEY_A}`,
					'GET',
					undefined,
					undefined,
					{
						key: KEY_A
					},
					{ R2: fakeBucket() }
				)
			);
			expect(res.status).toBe(401);
		});

		it('readトークンで所有者本人の画像バイトを返す（ヘッダー付き）', async () => {
			const res = await getImage(
				makeEvent(
					`http://x/api/v1/images/${KEY_A}`,
					'GET',
					readToken,
					undefined,
					{ key: KEY_A },
					{ R2: fakeBucket() }
				)
			);
			expect(res.status).toBe(200);
			expect(res.headers.get('content-type')).toBe('image/png');
			expect(res.headers.get('content-length')).toBe(String(IMAGE_BYTES.length));
			expect(res.headers.get('x-content-type-options')).toBe('nosniff');
			expect(res.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");
			expect(res.headers.get('cache-control')).toBe('private, max-age=60');
			expect(res.headers.get('access-control-allow-origin')).toBe('*');
			expect(await res.text()).toBe(IMAGE_BYTES);
		});

		it('他人の画像は404', async () => {
			const res = await getImage(
				makeEvent(
					`http://x/api/v1/images/${KEY_OTHER}`,
					'GET',
					readToken,
					undefined,
					{ key: KEY_OTHER },
					{ R2: fakeBucket() }
				)
			);
			expect(res.status).toBe(404);
			expect((await json(res)).error).toEqual({
				code: 'not_found',
				message: '画像が見つかりません'
			});
		});

		it('存在しないkeyは404', async () => {
			const missingKey = `${attMissing}.png`;
			const res = await getImage(
				makeEvent(
					`http://x/api/v1/images/${missingKey}`,
					'GET',
					readToken,
					undefined,
					{ key: missingKey },
					{ R2: fakeBucket() }
				)
			);
			expect(res.status).toBe(404);
		});

		it('R2が無い環境では404', async () => {
			const res = await getImage(
				makeEvent(`http://x/api/v1/images/${KEY_A}`, 'GET', readToken, undefined, {
					key: KEY_A
				})
			);
			expect(res.status).toBe(404);
		});

		it('R2にオブジェクトが無ければ404', async () => {
			const res = await getImage(
				makeEvent(
					`http://x/api/v1/images/${KEY_B}`,
					'GET',
					readToken,
					undefined,
					{ key: KEY_B },
					{ R2: fakeBucket() }
				)
			);
			expect(res.status).toBe(404);
		});

		it('.. を含む不正なkeyは400', async () => {
			const res = await getImage(
				makeEvent(
					'http://x/api/v1/images/..%2Fsecret.png',
					'GET',
					readToken,
					undefined,
					{ key: '../secret.png' },
					{ R2: fakeBucket() }
				)
			);
			expect(res.status).toBe(400);
			expect((await json(res)).error).toHaveProperty('code', 'invalid_key');
		});

		it('許可されていない拡張子は400', async () => {
			const res = await getImage(
				makeEvent(
					'http://x/api/v1/images/file.svg',
					'GET',
					readToken,
					undefined,
					{ key: 'file.svg' },
					{ R2: fakeBucket() }
				)
			);
			expect(res.status).toBe(400);
		});
	});

	describe('PUT /api/v1/images/alt', () => {
		it('未認証は401', async () => {
			const res = await setImageAlt(
				makeEvent('http://x/api/v1/images/alt', 'PUT', undefined, {
					noteId: noteDocId,
					url: `/uploads/${KEY_A}`,
					alt: 'x'
				})
			);
			expect(res.status).toBe(401);
		});

		it('readトークンは403', async () => {
			const res = await setImageAlt(
				makeEvent('http://x/api/v1/images/alt', 'PUT', readToken, {
					noteId: noteDocId,
					url: `/uploads/${KEY_A}`,
					alt: 'x'
				})
			);
			expect(res.status).toBe(403);
			expect((await json(res)).error).toHaveProperty('code', 'insufficient_scope');
		});

		it('同じaltなら本文もupdatedAtも変えない', async () => {
			const res = await setImageAlt(
				makeEvent('http://x/api/v1/images/alt', 'PUT', writeToken, {
					noteId: noteDocId,
					url: `/uploads/${KEY_A}`,
					alt: 'photo.png'
				})
			);
			expect(res.status).toBe(200);
			const body = await json(res);
			expect(body).toEqual({
				ok: true,
				noteId: noteDocId,
				url: `/uploads/${KEY_A}`,
				alt: 'photo.png',
				updated: 1
			});
			const row = await loadNote(noteDocId);
			expect(row.content).toBe(noteDocContent);
			expect(row.contentDoc).toBe(noteDocContentDoc);
			expect(row.updatedAt.getTime()).toBe(noteDocUpdatedAt.getTime());
		});

		it('writeトークンでcontentとcontent_docの両方のaltだけを更新する', async () => {
			const res = await setImageAlt(
				makeEvent('http://x/api/v1/images/alt', 'PUT', writeToken, {
					noteId: noteDocId,
					url: `/uploads/${KEY_A}`,
					alt: '夕焼けに染まる海辺の写真'
				})
			);
			expect(res.status).toBe(200);
			expect(await json(res)).toEqual({
				ok: true,
				noteId: noteDocId,
				url: `/uploads/${KEY_A}`,
				alt: '夕焼けに染まる海辺の写真',
				updated: 1
			});

			const row = await loadNote(noteDocId);
			expect(row.title).toBe('ドキュメントあり');
			expect(row.status).toBe('inbox');
			expect(row.updatedAt.getTime()).toBeGreaterThan(noteDocUpdatedAt.getTime());

			// 本文: 該当画像の alt だけが変わり、他のテキスト・リンク・他の画像は不変
			expect(row.content).toContain(`![夕焼けに染まる海辺の写真](/uploads/${KEY_A})`);
			expect(row.content).toContain(`![美しい夕焼け](/uploads/${KEY_B})`);
			expect(row.content).toContain('![secret](/uploads/' + KEY_OTHER + ')');
			expect(row.content).toContain('# 見出し');
			expect(row.content).toContain('本文テキストと[リンク](https://example.com)。');
			expect(row.content?.replace('夕焼けに染まる海辺の写真', 'photo.png')).toBe(noteDocContent);

			// content_doc: attA の alt だけが変わり、他のノードは不変
			const parsed = JSON.parse(row.contentDoc as string) as {
				type: string;
				content: Array<Record<string, unknown>>;
			};
			expect(parsed.content[0]).toEqual({
				type: 'heading',
				attrs: { level: 1 },
				content: [{ type: 'text', text: '見出し' }]
			});
			expect((parsed.content[1].attrs as Record<string, unknown>).alt).toBe(
				'夕焼けに染まる海辺の写真'
			);
			expect(parsed.content[2]).toEqual({
				type: 'paragraph',
				content: [{ type: 'text', text: '本文テキストとリンク。' }]
			});
			expect((parsed.content[3].attrs as Record<string, unknown>).alt).toBe('美しい夕焼け');
		});

		it('alt の ] と改行は除去して保存する', async () => {
			const res = await setImageAlt(
				makeEvent('http://x/api/v1/images/alt', 'PUT', writeToken, {
					noteId: noteDocId,
					url: KEY_B,
					alt: ' 猫]の写真\n（横向き）  '
				})
			);
			expect(res.status).toBe(200);
			expect((await json(res)).alt).toBe('猫の写真（横向き）');
			const row = await loadNote(noteDocId);
			expect(row.content).toContain(`![猫の写真（横向き）](/uploads/${KEY_B})`);
		});

		it('空文字でaltを消せる（content_docも空altになる）', async () => {
			const res = await setImageAlt(
				makeEvent('http://x/api/v1/images/alt', 'PUT', writeToken, {
					noteId: noteDocId,
					url: `/uploads/${KEY_B}`,
					alt: ''
				})
			);
			expect(res.status).toBe(200);
			const row = await loadNote(noteDocId);
			expect(row.content).toContain(`![](/uploads/${KEY_B})`);
			const parsed = JSON.parse(row.contentDoc as string) as {
				content: Array<{ attrs?: Record<string, unknown> }>;
			};
			expect(parsed.content[3].attrs?.alt).toBe('');
		});

		it('絶対URLを渡しても正規化して更新する', async () => {
			const res = await setImageAlt(
				makeEvent('http://x/api/v1/images/alt', 'PUT', writeToken, {
					noteId: noteDocId,
					url: `https://sazanami-note.app/uploads/${KEY_A}?v=2`,
					alt: '絶対URL経由のalt'
				})
			);
			expect(res.status).toBe(200);
			const body = await json(res);
			expect(body.url).toBe(`/uploads/${KEY_A}`);
			const row = await loadNote(noteDocId);
			expect(row.content).toContain(`![絶対URL経由のalt](/uploads/${KEY_A})`);
		});

		it('content_doc が null なら null のまま更新する', async () => {
			const res = await setImageAlt(
				makeEvent('http://x/api/v1/images/alt', 'PUT', writeToken, {
					noteId: noteNullId,
					url: `https://sazanami-note.app/uploads/${KEY_C}`,
					alt: '背景画像'
				})
			);
			expect(res.status).toBe(200);
			expect((await json(res)).updated).toBe(1);

			const row = await loadNote(noteNullId);
			expect(row.content).toBe(`前 ![背景画像](https://sazanami-note.app/uploads/${KEY_C}) 後`);
			expect(row.contentDoc).toBeNull();
			expect(row.updatedAt.getTime()).toBeGreaterThan(noteNullUpdatedAt.getTime());
		});

		it('他人のノートは404（DB不変）', async () => {
			const before = await loadNote(noteOtherId);
			const res = await setImageAlt(
				makeEvent('http://x/api/v1/images/alt', 'PUT', writeToken, {
					noteId: noteOtherId,
					url: `/uploads/${KEY_OTHER}`,
					alt: '乗っ取り'
				})
			);
			expect(res.status).toBe(404);
			const after = await loadNote(noteOtherId);
			expect(after.content).toBe(before.content);
			expect(after.contentDoc).toBe(before.contentDoc);
			expect(after.updatedAt.getTime()).toBe(before.updatedAt.getTime());
		});

		it('ノートに該当画像が無ければ422 image_not_found', async () => {
			const res = await setImageAlt(
				makeEvent('http://x/api/v1/images/alt', 'PUT', writeToken, {
					noteId: noteNullId,
					url: `/uploads/${KEY_A}`,
					alt: '存在しない画像'
				})
			);
			expect(res.status).toBe(422);
			expect((await json(res)).error).toHaveProperty('code', 'image_not_found');
		});

		it('不正なボディは400', async () => {
			const missingUrl = await setImageAlt(
				makeEvent('http://x/api/v1/images/alt', 'PUT', writeToken, {
					noteId: noteDocId,
					alt: 'x'
				})
			);
			expect(missingUrl.status).toBe(400);
			expect((await json(missingUrl)).error).toHaveProperty('code', 'invalid_url');

			const badAlt = await setImageAlt(
				makeEvent('http://x/api/v1/images/alt', 'PUT', writeToken, {
					noteId: noteDocId,
					url: `/uploads/${KEY_A}`,
					alt: 123
				})
			);
			expect(badAlt.status).toBe(400);
			expect((await json(badAlt)).error).toHaveProperty('code', 'invalid_alt');
		});
	});

	describe('OPTIONS（preflight）', () => {
		it('一覧・取得・更新のOPTIONSは204でCORSヘッダーを返す', async () => {
			const listRes = await listImagesOptions(makeEvent('http://x/api/v1/images', 'OPTIONS'));
			expect(listRes.status).toBe(204);
			expect(listRes.headers.get('access-control-allow-origin')).toBe('*');

			const getRes = await getImageOptions(
				makeEvent(`http://x/api/v1/images/${KEY_A}`, 'OPTIONS', undefined, undefined, {
					key: KEY_A
				})
			);
			expect(getRes.status).toBe(204);
			expect(getRes.headers.get('access-control-allow-origin')).toBe('*');

			const altRes = await setImageAltOptions(makeEvent('http://x/api/v1/images/alt', 'OPTIONS'));
			expect(altRes.status).toBe(204);
			expect(altRes.headers.get('access-control-allow-origin')).toBe('*');
		});
	});
});
