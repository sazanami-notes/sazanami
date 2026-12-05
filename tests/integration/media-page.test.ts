import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { ulid } from 'ulid';
import { db } from '$lib/server/db';
import { attachments, user as userSchema } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import type { User, Session } from 'better-auth';
import { load } from '../../src/routes/(app)/home/media/+page.server';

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

const testUser = { id: ulid(), name: 'mediauser', email: 'mediauser@example.com' };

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

/** load は同一Headersオブジェクトのセッションをキャッシュするので毎回新しく作る */
function buildEvent(platformQuota?: string) {
	return {
		request: new Request('http://localhost/home/media', { headers: new Headers() }),
		platform:
			platformQuota === undefined
				? undefined
				: { env: { MEDIA_QUOTA_BYTES: platformQuota } }
	} as unknown as Parameters<typeof load>[0];
}

beforeAll(async () => {
	await db.insert(userSchema).values({
		id: testUser.id,
		name: testUser.name,
		email: testUser.email,
		emailVerified: true
	});
});

beforeEach(async () => {
	await db.delete(attachments).where(eq(attachments.userId, testUser.id));
	mockAuth.api.getSession.mockResolvedValue(mockSession);
});

afterAll(async () => {
	await db.delete(attachments).where(eq(attachments.userId, testUser.id));
	await db.delete(userSchema).where(eq(userSchema.id, testUser.id));
});

describe('GET /home/media load', () => {
	it('使用量サマリを SUM/COUNT で返す', async () => {
		for (const size of [1000, 2000]) {
			await db.insert(attachments).values({
				id: ulid(),
				userId: testUser.id,
				fileName: `${size}.png`,
				filePath: `/uploads/${ulid()}.png`,
				mimeType: 'image/png',
				fileSize: size,
				createdAt: new Date()
			});
		}

		const result = (await load(buildEvent('100000'))) as {
			attachments: unknown[];
			usage: { usedBytes: number; count: number; limitBytes: number | null };
		};

		expect(result.attachments.length).toBe(2);
		expect(result.usage.usedBytes).toBe(3000);
		expect(result.usage.count).toBe(2);
		expect(result.usage.limitBytes).toBe(100000);
	});

	it('上限が未設定なら limitBytes は null（無制限）', async () => {
		const result = (await load(buildEvent())) as {
			usage: { usedBytes: number; count: number; limitBytes: number | null };
		};

		expect(result.usage.usedBytes).toBe(0);
		expect(result.usage.count).toBe(0);
		expect(result.usage.limitBytes).toBeNull();
	});

	it('未ログインなら /login へリダイレクトする', async () => {
		mockAuth.api.getSession.mockResolvedValue(null);

		await expect(load(buildEvent())).rejects.toMatchObject({ status: 302, location: '/login' });
	});
});
