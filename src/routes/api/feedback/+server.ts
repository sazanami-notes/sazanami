import { json, type RequestHandler } from '@sveltejs/kit';
import { desc, eq } from 'drizzle-orm';

import { db } from '$lib/server/db';
import { feedback } from '$lib/server/db/schema';
import { getSessionCached } from '$lib/server/auth-session';
import {
	FEEDBACK_PAGE_URL_MAX_LENGTH,
	FEEDBACK_RATE_LIMIT_MS,
	normalizeFeedbackPagePath,
	scheduleFeedbackNotification,
	validateFeedbackBody
} from '$lib/server/feedback';

type FeedbackBody = {
	body?: unknown;
	pageUrl?: unknown;
	page_url?: unknown;
};

/**
 * アプリ内フィードバックの送信。
 * - セッション必須（未認証は401）
 * - body は trim 後 1〜4000字（空・長すぎは400）
 * - page_url は任意・200字まで。外部URLは保存せず path のみに正規化する
 * - 乱用防止: 同一ユーザーは10分に1件まで（直近 feedback の created_at で判定。超えたら429）
 * - 保存後、FEEDBACK_WEBHOOK_URL に Discord 通知（未設定なら no-op・失敗しても保存は成功）
 */
export const POST: RequestHandler = async ({ request, platform }) => {
	const session = await getSessionCached(request.headers);
	if (!session) {
		return json({ message: 'Unauthorized' }, { status: 401 });
	}

	let payload: FeedbackBody;
	try {
		payload = (await request.json()) as FeedbackBody;
	} catch {
		return json({ message: 'Invalid JSON body' }, { status: 400 });
	}

	const validation = validateFeedbackBody(payload?.body);
	if (!validation.ok) {
		return json({ message: validation.message }, { status: 400 });
	}

	const rawPage = payload.pageUrl ?? payload.page_url;
	if (typeof rawPage === 'string' && rawPage.trim().length > FEEDBACK_PAGE_URL_MAX_LENGTH) {
		return json(
			{ message: `page_url は${FEEDBACK_PAGE_URL_MAX_LENGTH}文字以内で指定してください` },
			{ status: 400 }
		);
	}
	const pagePath = normalizeFeedbackPagePath(rawPage);

	const userId = session.session.userId ?? session.user.id;
	const now = new Date();

	const [latest] = await db
		.select({ createdAt: feedback.createdAt })
		.from(feedback)
		.where(eq(feedback.userId, userId))
		.orderBy(desc(feedback.createdAt))
		.limit(1);

	if (latest && now.getTime() - latest.createdAt.getTime() < FEEDBACK_RATE_LIMIT_MS) {
		return json(
			{
				message: 'フィードバックは10分に1件まで送信できます。しばらく待ってから再度お試しください。'
			},
			{ status: 429 }
		);
	}

	const [created] = await db
		.insert(feedback)
		.values({
			userId,
			body: validation.body,
			pageUrl: pagePath,
			createdAt: now,
			status: 'new'
		})
		.returning({ id: feedback.id, createdAt: feedback.createdAt });

	scheduleFeedbackNotification(platform, {
		body: validation.body,
		pageUrl: pagePath,
		userId,
		userName: session.user.name ?? null
	});

	return json(
		{
			ok: true,
			id: created.id,
			createdAt: created.createdAt
		},
		{ status: 201 }
	);
};
