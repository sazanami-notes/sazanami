import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { db } from '$lib/server/db/connection';
import { userWebhooks } from '$lib/server/db/schema';
import { and, desc, eq } from 'drizzle-orm';
import { getSessionCached } from '$lib/server/auth-session';
import {
	isAllowedWebhookUrl,
	sendTestNotification,
	validateWebhookRegistration
} from '$lib/server/notify-webhook';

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
	create: async ({ request }) => {
		const sessionData = await getSessionCached(request.headers);

		if (!sessionData?.session) {
			return fail(401, { success: false, message: 'ログインが必要です。' });
		}

		const formData = await request.formData();
		const validation = validateWebhookRegistration(formData.get('name'), formData.get('url'));

		if (!validation.ok) {
			return fail(400, { success: false, message: validation.message });
		}

		const { name, url } = validation;
		const userId = sessionData.user.id;

		if (!isAllowedWebhookUrl(url)) {
			return fail(400, { success: false, message: 'Webhook URLが許可されていません。' });
		}

		try {
			const existing = await db
				.select({ id: userWebhooks.id })
				.from(userWebhooks)
				.where(and(eq(userWebhooks.userId, userId), eq(userWebhooks.url, url)))
				.limit(1);

			if (existing.length > 0) {
				return fail(400, { success: false, message: 'このWebhook URLはすでに登録されています。' });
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
				message: 'このWebhook URLはすでに登録されているか、登録に失敗しました。'
			});
		}

		return {
			success: true,
			message: name ? `Webhook「${name}」を追加しました。` : 'Webhookを追加しました。'
		};
	},

	delete: async ({ request }) => {
		const sessionData = await getSessionCached(request.headers);

		if (!sessionData?.session) {
			return fail(401, { success: false, message: 'ログインが必要です。' });
		}

		const formData = await request.formData();
		const id = Number(formData.get('id'));

		if (!Number.isInteger(id) || id <= 0) {
			return fail(400, { success: false, message: 'Webhook IDが指定されていません。' });
		}

		try {
			const [deleted] = await db
				.delete(userWebhooks)
				.where(and(eq(userWebhooks.id, id), eq(userWebhooks.userId, sessionData.user.id)))
				.returning({ id: userWebhooks.id });

			if (!deleted) {
				return fail(404, { success: false, message: 'Webhookが見つかりません。' });
			}
		} catch (e) {
			console.error('Failed to delete webhook:', e);
			return fail(500, { success: false, message: 'Webhookの削除に失敗しました。' });
		}

		return { success: true, message: 'Webhookを削除しました。' };
	},

	toggle: async ({ request }) => {
		const sessionData = await getSessionCached(request.headers);

		if (!sessionData?.session) {
			return fail(401, { success: false, message: 'ログインが必要です。' });
		}

		const formData = await request.formData();
		const id = Number(formData.get('id'));

		if (!Number.isInteger(id) || id <= 0) {
			return fail(400, { success: false, message: 'Webhook IDが指定されていません。' });
		}

		try {
			const [existing] = await db
				.select({ id: userWebhooks.id, enabled: userWebhooks.enabled })
				.from(userWebhooks)
				.where(and(eq(userWebhooks.id, id), eq(userWebhooks.userId, sessionData.user.id)))
				.limit(1);

			if (!existing) {
				return fail(404, { success: false, message: 'Webhookが見つかりません。' });
			}

			const enabled = !existing.enabled;
			await db
				.update(userWebhooks)
				.set({ enabled })
				.where(and(eq(userWebhooks.id, id), eq(userWebhooks.userId, sessionData.user.id)));

			return {
				success: true,
				message: enabled ? 'Webhookを有効にしました。' : 'Webhookを無効にしました。'
			};
		} catch (e) {
			console.error('Failed to toggle webhook:', e);
			return fail(500, { success: false, message: 'Webhookの切替に失敗しました。' });
		}
	},

	test: async ({ request }) => {
		const sessionData = await getSessionCached(request.headers);

		if (!sessionData?.session) {
			return fail(401, { success: false, message: 'ログインが必要です。' });
		}

		const formData = await request.formData();
		const id = Number(formData.get('id'));

		if (!Number.isInteger(id) || id <= 0) {
			return fail(400, { success: false, message: 'Webhook IDが指定されていません。' });
		}

		const [webhook] = await db
			.select({ id: userWebhooks.id, name: userWebhooks.name, url: userWebhooks.url })
			.from(userWebhooks)
			.where(and(eq(userWebhooks.id, id), eq(userWebhooks.userId, sessionData.user.id)))
			.limit(1);

		if (!webhook) {
			return fail(404, { success: false, message: 'Webhookが見つかりません。' });
		}

		// 保存済みURLも毎回 SSRF 検証する（https の Discord ホストのみ）
		if (!isAllowedWebhookUrl(webhook.url)) {
			return fail(400, {
				success: false,
				message: '登録されているWebhook URLが許可されたDiscordのURLではありません。'
			});
		}

		const result = await sendTestNotification(webhook.url);
		if (!result.ok) {
			const detail = result.status ? `（HTTP ${result.status}）` : '';
			return fail(502, {
				success: false,
				message: `テスト通知の送信に失敗しました${detail}。URLを確認してください。`
			});
		}

		return {
			success: true,
			message: webhook.name
				? `Webhook「${webhook.name}」にテスト通知を送信しました。`
				: 'Webhookにテスト通知を送信しました。'
		};
	}
};
