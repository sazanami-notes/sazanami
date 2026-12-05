import { redirect, type ServerLoad } from '@sveltejs/kit';
import { db } from '$lib/server/db';
import { attachments } from '$lib/server/db/schema';
import { eq, desc } from 'drizzle-orm';
import { getSessionCached } from '$lib/server/auth-session';
import { getMediaUsage, resolveMediaQuotaBytes } from '$lib/server/media-quota';

export const load: ServerLoad = async ({ request, platform }) => {
	const sessionData = await getSessionCached(request.headers);

	if (!sessionData?.session) {
		throw redirect(302, '/login');
	}

	const userId = sessionData.user.id;

	// 一覧（最大300件）と使用量サマリ（SUM/COUNT の1クエリ）を並行取得
	const [items, usage] = await Promise.all([
		db
			.select()
			.from(attachments)
			.where(eq(attachments.userId, userId))
			.orderBy(desc(attachments.createdAt))
			// 全件読み込みはメモリを圧迫するので上限を設ける（必要ならページングを追加する）
			.limit(300),
		getMediaUsage(userId)
	]);

	const limitBytes = resolveMediaQuotaBytes(platform?.env as Record<string, unknown> | undefined);

	return {
		attachments: items,
		usage: {
			usedBytes: usage.usedBytes,
			count: usage.count,
			limitBytes
		}
	};
};
