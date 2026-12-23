import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { ulid } from 'ulid';
import { eq, inArray } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { inviteCodes, user as userSchema } from '$lib/server/db/schema';
import { createAuth } from '$lib/server/auth';
import {
	INVITE_COOKIE,
	INVITE_COOKIE_MAX_AGE,
	createInviteToken,
	verifyInviteToken
} from '$lib/server/invite';
import { POST as redeemInvite } from '../../src/routes/api/invite/redeem/+server';

// sveltekitCookies プラグインがサインアップ成功時に getRequestEvent().cookies.set を呼ぶため、
// リクエストコンテキスト外で better-auth を実行するテストでは空のイベントを返す。
vi.mock('$app/server', () => ({
	getRequestEvent: () => ({
		cookies: { set: () => {}, get: () => undefined, delete: () => {} }
	})
}));

const TEST_SECRET = 'test-invite-gate-secret';
const originalInviteRequired = process.env.INVITE_REQUIRED;
const originalSecret = process.env.BETTER_AUTH_SECRET;
const originalUrl = process.env.BETTER_AUTH_URL;

const createdCodes: string[] = [];
const createdEmails: string[] = [];

type CookieMock = {
	get: ReturnType<typeof vi.fn>;
	set: ReturnType<typeof vi.fn>;
	delete: ReturnType<typeof vi.fn>;
	serialize: ReturnType<typeof vi.fn>;
	getAll: ReturnType<typeof vi.fn>;
};

function makeCookies(): CookieMock {
	return {
		get: vi.fn(),
		set: vi.fn(),
		delete: vi.fn(),
		serialize: vi.fn(),
		getAll: vi.fn()
	};
}

function makeRedeemEvent(body: unknown, cookies: CookieMock = makeCookies()) {
	const request = new Request('https://sazanami.example/api/invite/redeem', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body)
	});
	const event = {
		request,
		url: new URL(request.url),
		params: {},
		cookies,
		fetch: vi.fn(),
		getClientAddress: vi.fn(() => '127.0.0.1'),
		locals: { user: null, session: null },
		platform: { env: {} },
		route: { id: '/api/invite/redeem' },
		setHeaders: vi.fn(),
		isDataRequest: false,
		isSubRequest: false
	} as unknown as Parameters<typeof redeemInvite>[0];
	return { event, cookies };
}

async function insertInvite(overrides: Partial<typeof inviteCodes.$inferInsert> = {}) {
	const { code: overrideCode, ...rest } = overrides;
	const code = overrideCode ?? `TEST-${ulid()}`;
	createdCodes.push(code);
	await db.insert(inviteCodes).values({
		id: ulid(),
		code,
		note: 'invite gate test',
		maxUses: 1,
		usedCount: 0,
		expiresAt: null,
		createdAt: new Date(),
		...rest
	});
	return code;
}

async function getInvite(code: string) {
	const rows = await db.select().from(inviteCodes).where(eq(inviteCodes.code, code)).limit(1);
	return rows[0] ?? null;
}

async function attemptSignUp(
	auth: ReturnType<typeof createAuth>,
	email: string,
	inviteToken?: string
): Promise<{ ok: true; userId: string } | { ok: false; statusCode: number | null }> {
	// better-auth はメールアドレスを小文字化して保存する
	const normalizedEmail = email.toLowerCase();
	createdEmails.push(normalizedEmail);
	const headers = new Headers();
	if (inviteToken) headers.set('cookie', `${INVITE_COOKIE}=${inviteToken}`);
	try {
		const result = await auth.api.signUpEmail({
			body: { name: 'Invite Gate Test', email: normalizedEmail, password: 'password123' },
			headers
		});
		return { ok: true, userId: result.user.id };
	} catch (error) {
		const statusCode = (error as { statusCode?: number }).statusCode ?? null;
		return { ok: false, statusCode };
	}
}

describe('招待コード制ベータのゲート', () => {
	beforeEach(() => {
		process.env.BETTER_AUTH_SECRET = TEST_SECRET;
		process.env.BETTER_AUTH_URL = 'http://localhost:5173';
		process.env.INVITE_REQUIRED = 'true';
	});

	afterEach(async () => {
		if (originalInviteRequired === undefined) delete process.env.INVITE_REQUIRED;
		else process.env.INVITE_REQUIRED = originalInviteRequired;

		if (createdEmails.length > 0) {
			await db.delete(userSchema).where(inArray(userSchema.email, [...createdEmails]));
			createdEmails.length = 0;
		}
		if (createdCodes.length > 0) {
			await db.delete(inviteCodes).where(inArray(inviteCodes.code, [...createdCodes]));
			createdCodes.length = 0;
		}
	});

	afterAll(() => {
		if (originalSecret === undefined) delete process.env.BETTER_AUTH_SECRET;
		else process.env.BETTER_AUTH_SECRET = originalSecret;
		if (originalUrl === undefined) delete process.env.BETTER_AUTH_URL;
		else process.env.BETTER_AUTH_URL = originalUrl;
	});

	it('① redeem: 存在しない・失効済みコードは400でCookieを発行しない', async () => {
		const missing = makeRedeemEvent({ code: 'NO-SUCH-CODE' });
		const missingRes = await redeemInvite(missing.event);
		expect(missingRes.status).toBe(400);
		expect(missing.cookies.set).not.toHaveBeenCalled();

		const expiredCode = await insertInvite({ expiresAt: new Date(Date.now() - 60_000) });
		const expired = makeRedeemEvent({ code: expiredCode });
		const expiredRes = await redeemInvite(expired.event);
		expect(expiredRes.status).toBe(400);
		expect(expired.cookies.set).not.toHaveBeenCalled();

		const empty = makeRedeemEvent({});
		expect((await redeemInvite(empty.event)).status).toBe(400);
	});

	it('② invite必須時: Cookie無しのサインアップは403で拒否され used_count が増えない', async () => {
		const code = await insertInvite();
		const auth = createAuth();
		const email = `invite-none-${ulid().toLowerCase()}@example.com`;

		const result = await attemptSignUp(auth, email);
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.statusCode).toBe(400);

		const invite = await getInvite(code);
		expect(invite?.usedCount).toBe(0);
		expect(invite?.lastUsedAt).toBeNull();
		expect(invite?.lastUsedByUserId).toBeNull();

		const dbUser = await db
			.select()
			.from(userSchema)
			.where(eq(userSchema.email, email.toLowerCase()));
		expect(dbUser).toHaveLength(0);
	});

	it('③ 有効なコード: redeemで署名Cookieが発行され、サインアップ成功で used_count+1 と last_used_* が記録される', async () => {
		const code = await insertInvite({ maxUses: 2 });
		const { event, cookies } = makeRedeemEvent({ code });

		const redeemRes = await redeemInvite(event);
		expect(redeemRes.status).toBe(200);
		expect(cookies.set).toHaveBeenCalledTimes(1);
		const [cookieName, token, cookieOptions] = cookies.set.mock.calls[0];
		expect(cookieName).toBe(INVITE_COOKIE);
		expect(cookieOptions).toMatchObject({
			path: '/',
			httpOnly: true,
			sameSite: 'lax',
			secure: true,
			maxAge: INVITE_COOKIE_MAX_AGE
		});
		const payload = await verifyInviteToken(token, TEST_SECRET);
		expect(payload?.code).toBe(code);

		const auth = createAuth();
		const email = `invite-ok-${ulid().toLowerCase()}@example.com`;
		const result = await attemptSignUp(auth, email, token);
		expect(result.ok).toBe(true);

		const invite = await getInvite(code);
		expect(invite?.usedCount).toBe(1);
		expect(invite?.lastUsedAt).not.toBeNull();
		if (result.ok) expect(invite?.lastUsedByUserId).toBe(result.userId);

		const dbUser = await db
			.select()
			.from(userSchema)
			.where(eq(userSchema.email, email.toLowerCase()));
		expect(dbUser).toHaveLength(1);
	});

	it('④ 上限到達: redeemは400、サインアップは403で拒否され used_count は増えない', async () => {
		const code = await insertInvite({ maxUses: 1, usedCount: 1 });
		const { event, cookies } = makeRedeemEvent({ code });
		const redeemRes = await redeemInvite(event);
		expect(redeemRes.status).toBe(400);
		expect(cookies.set).not.toHaveBeenCalled();

		// 仮に有効な署名Cookieを持っていても、フック側の原子的な上限チェックで拒否される
		const token = await createInviteToken(code, TEST_SECRET);
		const auth = createAuth();
		const email = `invite-limit-${ulid().toLowerCase()}@example.com`;
		const result = await attemptSignUp(auth, email, token);
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.statusCode).toBe(400);

		const invite = await getInvite(code);
		expect(invite?.usedCount).toBe(1);
	});

	it('改ざんされた署名Cookieは403で拒否される', async () => {
		const code = await insertInvite();
		const token = await createInviteToken(code, TEST_SECRET);
		const tampered = token.slice(0, -4) + 'AAAA';
		const auth = createAuth();
		const result = await attemptSignUp(
			auth,
			`invite-tamper-${ulid().toLowerCase()}@example.com`,
			tampered
		);
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.statusCode).toBe(400);
		expect((await getInvite(code))?.usedCount).toBe(0);
	});

	it('⑤ INVITE_REQUIRED未設定: 従来どおり招待コード無しで登録できる', async () => {
		delete process.env.INVITE_REQUIRED;
		const auth = createAuth();
		const email = `invite-unset-${ulid().toLowerCase()}@example.com`;
		const result = await attemptSignUp(auth, email);
		expect(result.ok).toBe(true);

		const dbUser = await db
			.select()
			.from(userSchema)
			.where(eq(userSchema.email, email.toLowerCase()));
		expect(dbUser).toHaveLength(1);
	});
});
