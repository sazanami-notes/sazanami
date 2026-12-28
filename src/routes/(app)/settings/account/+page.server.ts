import type { PageServerLoad, Actions } from './$types';
import { redirect, fail } from '@sveltejs/kit';
import { createAuth } from '$lib/server/auth';
import { getSessionCached } from '$lib/server/auth-session';
const auth = createAuth();
import { APIError } from 'better-auth/api';
import { verifyPassword } from 'better-auth/crypto';
import { env } from '$env/dynamic/private';
import { db } from '$lib/server/db/connection';
import { account, user, verification } from '$lib/server/db/auth-schema';
import { notes } from '$lib/server/db/schema';
import { count, eq, and, desc, like, gt } from 'drizzle-orm';
import { translate } from '$lib/i18n';
import { localeFromRequest } from '$lib/server/locale';
import { sendEmailChangeVerificationEmail } from '$lib/server/email';
import {
	normalizeEmail,
	isValidEmailChangeAddress,
	isEmailTaken,
	getUserEmailById,
	getCredentialPasswordHash,
	createEmailChangeRequest,
	clearEmailChangeRequests
} from '$lib/server/email-change';

export const load: PageServerLoad = async ({ request }) => {
	const sessionData = await getSessionCached(request.headers);

	if (!sessionData?.session) {
		throw redirect(302, '/login');
	}

	const [accounts, freshUser, noteCountRows] = await Promise.all([
		db.select().from(account).where(eq(account.userId, sessionData.user.id)),
		db.select({ email: user.email }).from(user).where(eq(user.id, sessionData.user.id)).limit(1),
		db.select({ count: count() }).from(notes).where(eq(notes.userId, sessionData.user.id))
	]);

	const hasPassword = accounts.some((a) => a.providerId === 'credential');

	return {
		// メールアドレスはセッションの cookieCache（最大30分）ではなく DB の最新値を見せる
		user: freshUser[0] ? { ...sessionData.user, email: freshUser[0].email } : sessionData.user,
		accounts,
		hasPassword,
		// 「すべてのノートを削除」の確認画面に出す件数（ゴミ箱・アーカイブも含む全ノート）
		noteCount: Number(noteCountRows[0]?.count ?? 0)
	};
};

export const actions: Actions = {
	resetPasswordDirect: async ({ request, cookies }) => {
		const sessionData = await getSessionCached(request.headers);

		if (!sessionData?.session) {
			throw redirect(302, '/login');
		}

		const locale = localeFromRequest(cookies, request.headers.get('accept-language'));

		try {
			await (
				auth.api as unknown as {
					requestPasswordReset: (p: {
						body: { email: string; redirectTo?: string };
					}) => Promise<unknown>;
				}
			).requestPasswordReset({
				body: {
					email: sessionData.user.email,
					redirectTo: '/reset-password'
				}
			});

			// better-auth は verification に identifier=`reset-password:<token>` / value=<userId> で
			// トークンを保存する。このユーザーの未期限切れ行のうち最新のものだけを拾う
			// （他人の行・古い行と混ざらないよう value を userId で絞る）。
			const [v] = await db
				.select({ identifier: verification.identifier })
				.from(verification)
				.where(
					and(
						eq(verification.value, sessionData.user.id),
						like(verification.identifier, 'reset-password:%'),
						gt(verification.expiresAt, new Date())
					)
				)
				.orderBy(desc(verification.createdAt))
				.limit(1);

			const prefix = 'reset-password:';
			const token = v?.identifier.startsWith(prefix) ? v.identifier.slice(prefix.length) : '';

			if (!token) {
				return fail(500, { message: translate(locale, 'settings.account.errTokenGeneration') });
			}

			throw redirect(302, `/reset-password?token=${encodeURIComponent(token)}`);
		} catch (e: unknown) {
			if ((e as { status?: number }).status === 302) throw e;
			console.error('Reset password direct error:', e);
			return fail(500, { message: translate(locale, 'settings.account.errGeneric') });
		}
	},
	changeEmail: async ({ request, cookies, url, platform }) => {
		const locale = localeFromRequest(cookies, request.headers.get('accept-language'));
		const sessionData = await getSessionCached(request.headers);

		if (!sessionData?.session || !sessionData.user) {
			return fail(401, {
				emailChangeError: translate(locale, 'settings.account.errUnauthorized')
			});
		}

		const formData = await request.formData();
		const newEmailInput = formData.get('newEmail');
		const passwordInput = formData.get('currentPassword');
		const newEmail = normalizeEmail(typeof newEmailInput === 'string' ? newEmailInput : '');
		const currentPassword = typeof passwordInput === 'string' ? passwordInput : '';

		if (!newEmail) {
			return fail(400, {
				emailChangeError: translate(locale, 'settings.account.errEmailRequired')
			});
		}
		if (!isValidEmailChangeAddress(newEmail)) {
			return fail(400, {
				emailChangeError: translate(locale, 'settings.account.errEmailInvalid')
			});
		}

		const currentEmail =
			(await getUserEmailById(sessionData.user.id)) ?? normalizeEmail(sessionData.user.email);
		if (newEmail === currentEmail) {
			return fail(400, {
				emailChangeError: translate(locale, 'settings.account.errEmailSame')
			});
		}
		if (await isEmailTaken(newEmail, sessionData.user.id)) {
			return fail(400, {
				emailChangeError: translate(locale, 'settings.account.errEmailTaken')
			});
		}

		// パスワード設定済みアカウントでは現在のパスワード確認を必須にする
		// （OAuth・マジックリンクのみのアカウントはパスワードが無いのでスキップ）
		const passwordHash = await getCredentialPasswordHash(sessionData.user.id);
		if (passwordHash) {
			if (!currentPassword) {
				return fail(400, {
					emailChangeError: translate(locale, 'settings.account.errCurrentPasswordRequired')
				});
			}
			const passwordOk = await verifyPassword({
				hash: passwordHash,
				password: currentPassword
			}).catch(() => false);
			if (!passwordOk) {
				return fail(400, {
					emailChangeError: translate(locale, 'settings.account.errCurrentPasswordIncorrect')
				});
			}
		}

		try {
			const { token } = await createEmailChangeRequest({
				userId: sessionData.user.id,
				oldEmail: currentEmail,
				newEmail
			});
			const base =
				(platform?.env as Record<string, string | undefined> | undefined)?.BETTER_AUTH_URL ||
				env.BETTER_AUTH_URL ||
				url.origin;
			const confirmUrl = new URL('/confirm-email-change', base);
			confirmUrl.searchParams.set('token', token);
			await sendEmailChangeVerificationEmail(
				{ name: sessionData.user.name || '', newEmail },
				confirmUrl.toString()
			);
			return {
				emailChangeSuccess: translate(locale, 'settings.account.emailChangeSent', {
					email: newEmail
				})
			};
		} catch (e) {
			console.error('Failed to request email change:', e);
			await clearEmailChangeRequests(sessionData.user.id).catch(() => undefined);
			return fail(500, {
				emailChangeError: translate(locale, 'settings.account.errEmailSendFailed')
			});
		}
	},
	changePassword: async ({ request, cookies }) => {
		const locale = localeFromRequest(cookies, request.headers.get('accept-language'));
		const formData = await request.formData();
		const currentPassword = formData.get('currentPassword') as string;
		const newPassword = formData.get('newPassword') as string;
		const confirmPassword = formData.get('confirmPassword') as string;

		if (newPassword !== confirmPassword) {
			return fail(400, {
				message: translate(locale, 'settings.account.errPasswordMismatch')
			});
		}

		try {
			await auth.api.changePassword({
				body: {
					currentPassword,
					newPassword
				},
				headers: request.headers
			});
			return {
				message: translate(locale, 'settings.account.passwordChanged')
			};
		} catch (e: unknown) {
			if (e instanceof APIError) {
				return fail(e.statusCode, {
					message: e.body?.message
				});
			}
			return fail(500, {
				message: translate(locale, 'settings.account.errUnknown')
			});
		}
	},
	unlinkAccount: async ({ request, cookies }) => {
		const sessionData = await getSessionCached(request.headers);
		const locale = localeFromRequest(cookies, request.headers.get('accept-language'));

		if (!sessionData?.session) {
			return fail(401, { message: translate(locale, 'settings.account.errUnauthorized') });
		}

		const formData = await request.formData();
		const providerId = formData.get('providerId') as string;

		if (!providerId) {
			return fail(400, { message: translate(locale, 'settings.account.errProviderRequired') });
		}

		try {
			// Check if user has enough authentication methods remaining
			const userAccounts = await db
				.select()
				.from(account)
				.where(eq(account.userId, sessionData.user.id));

			// If the user only has one account (the one they are trying to unlink), prevent it.
			// Note: This logic assumes that 'password' auth also creates an entry in 'account' table.
			// If password auth is handled differently (e.g. only in user table but hidden), this check might be too strict or incorrect.
			// However, based on schema, 'account' table has 'password' field, so it's likely used for credential auth too.
			if (userAccounts.length <= 1) {
				return fail(400, {
					message: translate(locale, 'settings.account.errLastLoginMethod')
				});
			}

			// Also check if the specific account exists before deleting
			const accountToDelete = userAccounts.find((a) => a.providerId === providerId);
			if (!accountToDelete) {
				return fail(404, {
					message: translate(locale, 'settings.account.errAccountNotFound')
				});
			}

			await db
				.delete(account)
				.where(and(eq(account.userId, sessionData.user.id), eq(account.providerId, providerId)));
			return {
				message: translate(locale, 'settings.account.unlinked')
			};
		} catch (e) {
			console.error('Failed to unlink account:', e);
			return fail(500, {
				message: translate(locale, 'settings.account.errUnlinkFailed')
			});
		}
	}
};
