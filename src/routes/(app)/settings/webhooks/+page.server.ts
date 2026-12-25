import { fail, redirect } from '@sveltejs/kit';
import type { Cookies } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { db } from '$lib/server/db/connection';
import { userWebhooks } from '$lib/server/db/schema';
import { and, desc, eq } from 'drizzle-orm';
import { getSessionCached } from '$lib/server/auth-session';
import { localeFromRequest } from '$lib/server/locale';
import { translate, type Locale } from '$lib/i18n';
import {
	WEBHOOK_NAME_MAX_LENGTH,
	isAllowedWebhookUrl,
	sendTestNotification,
	validateWebhookRegistration
} from '$lib/server/notify-webhook';

/** リクエストのロケールを解決する（Cookie → Accept-Language → 既定）。 */
function requestLocale(cookies: Cookies | undefined, request: Request): Locale {
	// テスト用のイベントモックは cookies を持たないことがあるためフォールバックする
	const safeCookies = cookies ?? ({ get: () => undefined } as unknown as Cookies);
	return localeFromRequest(safeCookies, request.headers.get('accept-language'));
}

/** 共有バリデータが返す日本語メッセージを辞書の文言に置き換える。 */
function localizeValidationMessage(locale: Locale, message: string): string {
	if (message === `名前は${WEBHOOK_NAME_MAX_LENGTH}文字以内で入力してください。`) {
		return translate(locale, 'settingsTools.webhooks.errNameTooLong', {
			max: WEBHOOK_NAME_MAX_LENGTH
		});
	}
	if (message === 'Webhook URLを入力してください。') {
		return translate(locale, 'settingsTools.webhooks.errUrlRequired');
	}
	if (
		message === 'DiscordのWebhook URL（https://discord.com/api/webhooks/...）を入力してください。'
	) {
		return translate(locale, 'settingsTools.webhooks.errUrlInvalid');
	}
	return message;
}

export const load: PageServerLoad = async ({ request }) => {
	const sessionData = await getSessionCached(request.headers);

	if (!sessionData?.session) {
		throw redirect(302, '/login');
	}

	// 一覧はAPIを経由せずDBから直接読む（この画面はセッション必須のため）
	const webhooks = await db
		.select({
			id: userWebhooks.id,
			name: userWebhooks.name,
			url: userWebhooks.url,
			enabled: userWebhooks.enabled,
			createdAt: userWebhooks.createdAt
		})
		.from(userWebhooks)
		.where(eq(userWebhooks.userId, sessionData.user.id))
		.orderBy(desc(userWebhooks.createdAt), desc(userWebhooks.id));

	return { webhooks };
};

export const actions: Actions = {
	create: async ({ request, cookies }) => {
		const locale = requestLocale(cookies, request);
		const sessionData = await getSessionCached(request.headers);

		if (!sessionData?.session) {
			return fail(401, {
				success: false,
				message: translate(locale, 'settingsTools.webhooks.errUnauthorized')
			});
		}

		const formData = await request.formData();
		const validation = validateWebhookRegistration(formData.get('name'), formData.get('url'));

		if (!validation.ok) {
			return fail(400, {
				success: false,
				message: localizeValidationMessage(locale, validation.message)
			});
		}

		const { name, url } = validation;
		const userId = sessionData.user.id;

		if (!isAllowedWebhookUrl(url)) {
			return fail(400, {
				success: false,
				message: translate(locale, 'settingsTools.webhooks.errUrlNotAllowed')
			});
		}

		try {
			const existing = await db
				.select({ id: userWebhooks.id })
				.from(userWebhooks)
				.where(and(eq(userWebhooks.userId, userId), eq(userWebhooks.url, url)))
				.limit(1);

			if (existing.length > 0) {
				return fail(400, {
					success: false,
					message: translate(locale, 'settingsTools.webhooks.errDuplicate')
				});
			}

			await db.insert(userWebhooks).values({
				userId,
				name,
				url,
				enabled: true,
				createdAt: new Date()
			});
		} catch (e) {
			console.error('Failed to create webhook:', e);
			return fail(400, {
				success: false,
				message: translate(locale, 'settingsTools.webhooks.errCreateFailed')
			});
		}

		return {
			success: true,
			message: name
				? translate(locale, 'settingsTools.webhooks.createdWithName', { name })
				: translate(locale, 'settingsTools.webhooks.created')
		};
	},

	delete: async ({ request, cookies }) => {
		const locale = requestLocale(cookies, request);
		const sessionData = await getSessionCached(request.headers);

		if (!sessionData?.session) {
			return fail(401, {
				success: false,
				message: translate(locale, 'settingsTools.webhooks.errUnauthorized')
			});
		}

		const formData = await request.formData();
		const id = Number(formData.get('id'));

		if (!Number.isInteger(id) || id <= 0) {
			return fail(400, {
				success: false,
				message: translate(locale, 'settingsTools.webhooks.errIdMissing')
			});
		}

		try {
			const [deleted] = await db
				.delete(userWebhooks)
				.where(and(eq(userWebhooks.id, id), eq(userWebhooks.userId, sessionData.user.id)))
				.returning({ id: userWebhooks.id });

			if (!deleted) {
				return fail(404, {
					success: false,
					message: translate(locale, 'settingsTools.webhooks.errNotFound')
				});
			}
		} catch (e) {
			console.error('Failed to delete webhook:', e);
			return fail(500, {
				success: false,
				message: translate(locale, 'settingsTools.webhooks.errDeleteFailed')
			});
		}

		return { success: true, message: translate(locale, 'settingsTools.webhooks.deleted') };
	},

	toggle: async ({ request, cookies }) => {
		const locale = requestLocale(cookies, request);
		const sessionData = await getSessionCached(request.headers);

		if (!sessionData?.session) {
			return fail(401, {
				success: false,
				message: translate(locale, 'settingsTools.webhooks.errUnauthorized')
			});
		}

		const formData = await request.formData();
		const id = Number(formData.get('id'));

		if (!Number.isInteger(id) || id <= 0) {
			return fail(400, {
				success: false,
				message: translate(locale, 'settingsTools.webhooks.errIdMissing')
			});
		}

		try {
			const [existing] = await db
				.select({ id: userWebhooks.id, enabled: userWebhooks.enabled })
				.from(userWebhooks)
				.where(and(eq(userWebhooks.id, id), eq(userWebhooks.userId, sessionData.user.id)))
				.limit(1);

			if (!existing) {
				return fail(404, {
					success: false,
					message: translate(locale, 'settingsTools.webhooks.errNotFound')
				});
			}

			const enabled = !existing.enabled;
			await db
				.update(userWebhooks)
				.set({ enabled })
				.where(and(eq(userWebhooks.id, id), eq(userWebhooks.userId, sessionData.user.id)));

			return {
				success: true,
				message: translate(
					locale,
					enabled
						? 'settingsTools.webhooks.enabledMessage'
						: 'settingsTools.webhooks.disabledMessage'
				)
			};
		} catch (e) {
			console.error('Failed to toggle webhook:', e);
			return fail(500, {
				success: false,
				message: translate(locale, 'settingsTools.webhooks.errToggleFailed')
			});
		}
	},

	test: async ({ request, cookies }) => {
		const locale = requestLocale(cookies, request);
		const sessionData = await getSessionCached(request.headers);

		if (!sessionData?.session) {
			return fail(401, {
				success: false,
				message: translate(locale, 'settingsTools.webhooks.errUnauthorized')
			});
		}

		const formData = await request.formData();
		const id = Number(formData.get('id'));

		if (!Number.isInteger(id) || id <= 0) {
			return fail(400, {
				success: false,
				message: translate(locale, 'settingsTools.webhooks.errIdMissing')
			});
		}

		const [webhook] = await db
			.select({ id: userWebhooks.id, name: userWebhooks.name, url: userWebhooks.url })
			.from(userWebhooks)
			.where(and(eq(userWebhooks.id, id), eq(userWebhooks.userId, sessionData.user.id)))
			.limit(1);

		if (!webhook) {
			return fail(404, {
				success: false,
				message: translate(locale, 'settingsTools.webhooks.errNotFound')
			});
		}

		// 保存済みURLも毎回 SSRF 検証する（https の Discord ホストのみ）
		if (!isAllowedWebhookUrl(webhook.url)) {
			return fail(400, {
				success: false,
				message: translate(locale, 'settingsTools.webhooks.errUrlNotAllowedSaved')
			});
		}

		const result = await sendTestNotification(webhook.url);
		if (!result.ok) {
			const detail = result.status
				? locale === 'en' || locale === 'ko' || locale === 'es'
					? ` (HTTP ${result.status})`
					: `（HTTP ${result.status}）`
				: '';
			return fail(502, {
				success: false,
				message: translate(locale, 'settingsTools.webhooks.errTestFailed', { detail })
			});
		}

		return {
			success: true,
			message: webhook.name
				? translate(locale, 'settingsTools.webhooks.testSentWithName', { name: webhook.name })
				: translate(locale, 'settingsTools.webhooks.testSent')
		};
	}
};
