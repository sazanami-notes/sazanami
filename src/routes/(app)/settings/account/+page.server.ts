import type { PageServerLoad, Actions } from './$types';
import { redirect, fail } from '@sveltejs/kit';
import { createAuth } from '$lib/server/auth';
import { getSessionCached } from '$lib/server/auth-session';
const auth = createAuth();
import { APIError } from 'better-auth/api';
import { db } from '$lib/server/db/connection';
import { account, verification } from '$lib/server/db/auth-schema';
import { eq, and, desc } from 'drizzle-orm';
import { translate } from '$lib/i18n';
import { localeFromRequest } from '$lib/server/locale';

export const load: PageServerLoad = async ({ request }) => {
	const sessionData = await getSessionCached(request.headers);

	if (!sessionData?.session) {
		throw redirect(302, '/login');
	}

	const accounts = await db.select().from(account).where(eq(account.userId, sessionData.user.id));

	const hasPassword = accounts.some((a) => a.providerId === 'credential');

	return {
		user: sessionData.user,
		accounts,
		hasPassword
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
					forgetPassword: (p: { body: { email: string; redirectTo?: string } }) => Promise<unknown>;
				}
			).forgetPassword({
				body: {
					email: sessionData.user.email,
					redirectTo: '/reset-password'
				}
			});

			// Get the token from the database
			const [v] = await db
				.select()
				.from(verification)
				.where(eq(verification.identifier, sessionData.user.email))
				.orderBy(desc(verification.createdAt))
				.limit(1);

			if (!v) {
				return fail(500, { message: translate(locale, 'settings.account.errTokenGeneration') });
			}

			throw redirect(302, `/reset-password?token=${v.value}`);
		} catch (e: unknown) {
			if ((e as { status?: number }).status === 302) throw e;
			console.error('Reset password direct error:', e);
			return fail(500, { message: translate(locale, 'settings.account.errGeneric') });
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
