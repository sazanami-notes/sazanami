import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { ulid } from 'ulid';
import { db } from '$lib/server/db';
import { attachments, user as userSchema } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import type { RequestEvent } from '@sveltejs/kit';
import type { User, Session } from 'better-auth';
import { GET, POST } from '../../src/routes/api/attachments/+server';
import fs from 'fs/promises';
import path from 'path';

// Mock the auth module: routes call createAuth() at module load time and use
// auth.api.getSession({ headers }) to authenticate.
const { mockAuth } = vi.hoisted(() => ({
	mockAuth: {
		api: {
			getSession: vi.fn()
		}
	}
}));

vi.mock('$lib/server/auth', () => ({
	createAuth: vi.fn(() => mockAuth)
}));

const UPLOAD_DIR = path.resolve(process.cwd(), 'static/uploads');

// Mock user and session
const testUser = {
	id: ulid(),
	name: 'attachmentuser',
	email: 'attachmentuser@example.com'
};

const mockSession = {
	user: {
		...testUser,
		emailVerified: true,
		twoFactorEnabled: false,
		createdAt: new Date(),
		updatedAt: new Date()
	} as User,
	session: {
		id: ulid(),
		userId: testUser.id,
		expiresAt: new Date(Date.now() + 1000 * 60 * 60),
		createdAt: new Date(),
		updatedAt: new Date(),
		token: 'dummy-token'
	} as Session
};

beforeAll(async () => {
	await db.insert(userSchema).values({
		id: testUser.id,
		name: testUser.name,
		email: testUser.email,
		emailVerified: true
	});
	// Clean up any old test files before starting
	try {
		await fs.rm(UPLOAD_DIR, { recursive: true, force: true });
	} catch {
		// ignore
	}
});

afterAll(async () => {
	await db.delete(attachments).where(eq(attachments.userId, testUser.id));
	await db.delete(userSchema).where(eq(userSchema.id, testUser.id));
	// Clean up test files after finishing
	try {
		await fs.rm(UPLOAD_DIR, { recursive: true, force: true });
	} catch {
		// ignore
	}
});

describe('POST /api/attachments', () => {
	it('should upload a file, save metadata, and return the URL', async () => {
		// 1. Create a mock file (image MIME type + 実体がPNGであることが必要)
		// 1x1 の透明PNG（APIはマジックバイトを検証する）
		const fileContent = new Uint8Array(
			Buffer.from(
				'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
				'base64'
			)
		);
		const fileName = 'test-file.png';
		const file = new File([fileContent], fileName, { type: 'image/png' });

		// 2. Create FormData
		const formData = new FormData();
		formData.append('file', file);

		// 3. Create mock request
		const request = new Request('http://localhost/api/attachments', {
			method: 'POST',
			body: formData
		});

		const event = {
			request,
			locals: { user: mockSession.user, session: mockSession.session }
		} as unknown as RequestEvent;

		mockAuth.api.getSession.mockResolvedValue(mockSession);

		// 4. Call the endpoint handler
		const response = await POST(event as Parameters<typeof POST>[0]);
		const body = (await response.json()) as { success: boolean; url: string };

		// 5. Assert response
		expect(response.status).toBe(201);
		expect(body.success).toBe(true);
		expect(body.url).toMatch(/\/uploads\/[0-9A-HJKMNP-TV-Z]{26}\.png/);

		// 6. Verify database record
		const dbRecord = await db.query.attachments.findFirst({
			where: eq(attachments.filePath, body.url)
		});

		expect(dbRecord).toBeDefined();
		expect(dbRecord?.fileName).toBe(fileName);
		expect(dbRecord?.mimeType).toBe('image/png');
		expect(dbRecord?.fileSize).toBe(fileContent.length);
		expect(dbRecord?.userId).toBe(testUser.id);

		// 7. Verify file exists on filesystem
		const uploadedFilePath = path.join(process.cwd(), 'static', dbRecord!.filePath);
		const fileExists = await fs
			.access(uploadedFilePath)
			.then(() => true)
			.catch(() => false);
		expect(fileExists, 'Uploaded file should exist').toBe(true);
	});

	it('should reject a file whose content does not match the declared image type', async () => {
		mockAuth.api.getSession.mockResolvedValue(mockSession);

		const file = new File(['<script>alert(1)</script>'], 'evil.png', { type: 'image/png' });
		const formData = new FormData();
		formData.append('file', file);

		const request = new Request('http://localhost/api/attachments', {
			method: 'POST',
			body: formData
		});
		const event = {
			request,
			locals: { user: mockSession.user, session: mockSession.session }
		} as unknown as RequestEvent;

		const response = await POST(event as Parameters<typeof POST>[0]);
		expect(response.status).toBe(415);
	});

	it('should return 401 if user is not authenticated', async () => {
		mockAuth.api.getSession.mockResolvedValue(null);

		const request = new Request('http://localhost/api/attachments', { method: 'POST' });
		const event = { request } as unknown as RequestEvent;

		const response = await POST(event as Parameters<typeof POST>[0]);
		expect(response.status).toBe(401);
	});
});

describe('POST /api/attachments 容量上限（MEDIA_QUOTA_BYTES）', () => {
	// 1x1 PNG（APIのマジックバイト検証を通る最小サイズの画像）
	const PNG_BYTES = new Uint8Array(
		Buffer.from(
			'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
			'base64'
		)
	);

	function buildEvent(quota: string | null) {
		const file = new File([PNG_BYTES], 'quota-test.png', { type: 'image/png' });
		const formData = new FormData();
		formData.append('file', file);
		const request = new Request('http://localhost/api/attachments', {
			method: 'POST',
			body: formData
		});
		return {
			request,
			locals: { user: mockSession.user, session: mockSession.session },
			platform: quota === null ? undefined : { env: { MEDIA_QUOTA_BYTES: quota } }
		} as unknown as RequestEvent;
	}

	beforeEach(async () => {
		await db.delete(attachments).where(eq(attachments.userId, testUser.id));
		mockAuth.api.getSession.mockResolvedValue(mockSession);
	});

	afterAll(async () => {
		await db.delete(attachments).where(eq(attachments.userId, testUser.id));
	});

	it('合計が上限ちょうどなら保存できる', async () => {
		const event = buildEvent(String(PNG_BYTES.length));

		const response = await POST(event as Parameters<typeof POST>[0]);
		expect(response.status).toBe(201);
	});

	it('上限を超えるアップロードは 413 と理由・使用量を返す', async () => {
		const event = buildEvent(String(PNG_BYTES.length - 1));

		const response = await POST(event as Parameters<typeof POST>[0]);
		const body = (await response.json()) as {
			message: string;
			usedBytes: number;
			limitBytes: number;
		};

		expect(response.status).toBe(413);
		expect(body.message).toContain('容量上限');
		expect(body.usedBytes).toBe(0);
		expect(body.limitBytes).toBe(PNG_BYTES.length - 1);

		// 保存されていないこと
		const rows = await db.select().from(attachments).where(eq(attachments.userId, testUser.id));
		expect(rows.length).toBe(0);
	});

	it('既存ファイルの合計を加味して判定する', async () => {
		// 既存使用量 100 バイト
		await db.insert(attachments).values({
			id: ulid(),
			userId: testUser.id,
			fileName: 'existing.png',
			filePath: `/uploads/${ulid()}.png`,
			mimeType: 'image/png',
			fileSize: 100,
			createdAt: new Date()
		});

		// 上限 = 100 + 68 - 1 相当（既存 + 今回で1バイト超過）
		const limit = 100 + PNG_BYTES.length - 1;
		const event = buildEvent(String(limit));

		const response = await POST(event as Parameters<typeof POST>[0]);
		const body = (await response.json()) as { usedBytes: number; limitBytes: number };

		expect(response.status).toBe(413);
		expect(body.usedBytes).toBe(100);
		expect(body.limitBytes).toBe(limit);

		const rows = await db.select().from(attachments).where(eq(attachments.userId, testUser.id));
		expect(rows.length).toBe(1); // 既存の1件のみ
	});

	it('上限が未設定（0）なら従来どおり無制限', async () => {
		const event = buildEvent('0');

		const response = await POST(event as Parameters<typeof POST>[0]);
		expect(response.status).toBe(201);
	});
});

describe('GET /api/attachments（limit/offset のクランプ）', () => {
	function buildGetEvent(query: string) {
		const request = new Request(`http://localhost/api/attachments${query}`, { method: 'GET' });
		return {
			request,
			url: new URL(request.url),
			locals: { user: mockSession.user, session: mockSession.session }
		} as unknown as RequestEvent;
	}

	beforeEach(async () => {
		await db.delete(attachments).where(eq(attachments.userId, testUser.id));
		mockAuth.api.getSession.mockResolvedValue(mockSession);
		for (let i = 0; i < 3; i++) {
			await db.insert(attachments).values({
				id: ulid(),
				userId: testUser.id,
				fileName: `f${i}.png`,
				filePath: `/uploads/${ulid()}.png`,
				mimeType: 'image/png',
				fileSize: 1,
				createdAt: new Date(Date.now() + i * 1000)
			});
		}
	});

	it('数値でない limit/offset でも 200 で既定値にフォールバックする', async () => {
		const response = await GET(buildGetEvent('?limit=abc&offset=xyz') as Parameters<typeof GET>[0]);
		expect(response.status).toBe(200);
		const body = (await response.json()) as unknown[];
		expect(body.length).toBe(3);
	});

	it('負の limit でも 200 で既定値にフォールバックする', async () => {
		const response = await GET(buildGetEvent('?limit=-5&offset=-1') as Parameters<typeof GET>[0]);
		expect(response.status).toBe(200);
		const body = (await response.json()) as unknown[];
		expect(body.length).toBe(3);
	});

	it('limit は最大 100 にクランプされる', async () => {
		const response = await GET(buildGetEvent('?limit=99999') as Parameters<typeof GET>[0]);
		expect(response.status).toBe(200);
		const body = (await response.json()) as unknown[];
		expect(body.length).toBe(3);
	});
});
