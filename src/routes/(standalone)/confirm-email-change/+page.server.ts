import type { PageServerLoad, Actions } from './$types';
import { fail } from '@sveltejs/kit';
import { getSessionCached } from '$lib/server/auth-session';
import { findActiveEmailChangeRequest, confirmEmailChange } from '$lib/server/email-change';
import { translate } from '$lib/i18n';
import { localeFromRequest } from '$lib/server/locale';

export const load: PageServerLoad = async ({ url, request }) => {
	const token = url.searchParams.get('token') ?? '';
	const pending = token ? await findActiveEmailChangeRequest(token) : null;

	let session: Awaited<ReturnType<typeof getSessionCached>> = null;
	try {
		session = await getSessionCached(request.headers);
	} catch (e) {
		console.error('Failed to get session on confirm-email-change page:', e);
	}

	const loggedIn = Boolean(session?.user);
	const wrongUser = Boolean(pending && session?.user && session.user.id !== pending.userId);

	return {
		token: pending && !wrongUser ? token : '',
		valid: Boolean(pending) && !wrongUser,
		wrongUser,
		loggedIn,
		newEmail: pending && !wrongUser ? pending.newEmail : null
	};
};

export const actions: Actions = {
	confirm: async ({ request, cookies }) => {
		const locale = localeFromRequest(cookies, request.headers.get('accept-language'));
		const formData = await request.formData();
		const token = String(formData.get('token') ?? '');

		if (!token) {
			return fail(400, {
				error: translate(locale, 'settings.account.confirmEmailInvalid')
			});
		}

		let session: Awaited<ReturnType<typeof getSessionCached>> = null;
		try {
			session = await getSessionCached(request.headers);
		} catch (e) {
			console.error('Failed to get session on confirm email change:', e);
		}

		let result: Awaited<ReturnType<typeof confirmEmailChange>>;
		try {
			result = await confirmEmailChange({
				token,
				sessionUserId: session?.user?.id ?? null
			});
		} catch (e) {
			console.error('Failed to confirm email change:', e);
			return fail(500, {
				error: translate(locale, 'settings.account.errEmailChangeFailed')
			});
		}

		if (result.status === 'ok') {
			// cookieCache（better-auth.session_data）に旧メールが残るため、確認したブラウザの
			// キャッシュだけ消して次のリクエストで DB から読み直させる（セッション自体は維持）。
			cookies.delete('better-auth.session_data', { path: '/' });
			cookies.delete('__Secure-better-auth.session_data', { path: '/' });
			return {
				success: translate(locale, 'settings.account.confirmEmailSuccess'),
				newEmail: result.newEmail
			};
		}
		if (result.status === 'wrong_user') {
			return fail(403, {
				error: translate(locale, 'settings.account.confirmEmailWrongUser')
			});
		}
		if (result.status === 'email_taken') {
			return fail(400, {
				error: translate(locale, 'settings.account.errEmailTaken')
			});
		}
		return fail(400, {
			error: translate(locale, 'settings.account.confirmEmailInvalid')
		});
	}
};
