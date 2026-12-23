/**
 * アプリ内フィードバックの共通処理（検証・正規化・Discord通知）。
 *
 * - 送信先は環境変数 FEEDBACK_WEBHOOK_URL（Discord の https Webhook のみ）。
 *   未設定なら完全な no-op（fetch も例外も投げない）。
 * - 通知はノートのWebhook通知と同じく `platform.context.waitUntil` に載せ、
 *   失敗しても保存を絶対に失敗させない（console.error のみ）。
 */
import { env as privateEnv } from '$env/dynamic/private';

import { isAllowedWebhookUrl } from '$lib/server/notify-webhook';

/** 本文の最大文字数。 */
export const FEEDBACK_BODY_MAX_LENGTH = 4000;

/** page_url の最大文字数。 */
export const FEEDBACK_PAGE_URL_MAX_LENGTH = 200;

/** 同一ユーザーの連続送信を拒否する間隔（10分）。 */
export const FEEDBACK_RATE_LIMIT_MS = 10 * 60 * 1000;

/** Discord 通知に載せる本文の最大文字数。 */
export const FEEDBACK_NOTIFICATION_BODY_MAX_LENGTH = 800;

/** 通知先の環境変数名。 */
export const FEEDBACK_WEBHOOK_URL_ENV = 'FEEDBACK_WEBHOOK_URL';

/** 通知に必要なフィードバックの最小情報。 */
export interface FeedbackNotificationInput {
	body: string;
	pageUrl: string | null;
	userId: string;
	userName?: string | null;
}

export type FeedbackBodyValidation = { ok: true; body: string } | { ok: false; message: string };

/** 本文の検証（trim 後 1〜4000字）。 */
export function validateFeedbackBody(raw: unknown): FeedbackBodyValidation {
	const body = typeof raw === 'string' ? raw.trim() : '';
	if (body.length === 0) {
		return { ok: false, message: 'フィードバックの内容を入力してください' };
	}
	if (body.length > FEEDBACK_BODY_MAX_LENGTH) {
		return {
			ok: false,
			message: `フィードバックは${FEEDBACK_BODY_MAX_LENGTH}文字以内で入力してください`
		};
	}
	return { ok: true, body };
}

/**
 * page_url を path のみに正規化する（外部URLのホスト・クエリ・ハッシュは保存しない）。
 * 文字列以外・空・解釈できない値は null。
 */
export function normalizeFeedbackPagePath(raw: unknown): string | null {
	if (typeof raw !== 'string') return null;
	const trimmed = raw.trim();
	if (!trimmed) return null;
	let pathname: string;
	try {
		// 絶対URLでも相対パスでも同じように pathname だけ取り出す
		pathname = new URL(trimmed, 'http://sazanami.local').pathname;
	} catch {
		return null;
	}
	if (!pathname.startsWith('/')) return null;
	return pathname.slice(0, FEEDBACK_PAGE_URL_MAX_LENGTH);
}

/** 本文・ページパス・ユーザー名/IDを短く載せた Discord ペイロード（純粋関数）。 */
export function buildFeedbackDiscordPayload(input: FeedbackNotificationInput): {
	embeds: {
		title: string;
		description: string;
		color: number;
		fields: { name: string; value: string; inline: boolean }[];
		footer: { text: string };
	}[];
} {
	const body = input.body.trim();
	const description = body.slice(0, FEEDBACK_NOTIFICATION_BODY_MAX_LENGTH) || '（本文なし）';
	const pageValue = (input.pageUrl ?? '（ページなし）').slice(0, FEEDBACK_PAGE_URL_MAX_LENGTH);
	const userName = (input.userName ?? '').trim();
	const userValue = (userName ? `${userName} (${input.userId})` : input.userId).slice(0, 200);

	return {
		embeds: [
			{
				title: 'Sazanami フィードバック',
				description,
				color: 0x81d5ce,
				fields: [
					{ name: 'ページ', value: pageValue, inline: false },
					{ name: 'ユーザー', value: userValue, inline: false }
				],
				footer: { text: 'アプリ内フィードバック' }
			}
		]
	};
}

/** 通知先 URL を解決する（platform.env 優先 → $env/dynamic/private）。未設定・空白は null。 */
export function resolveFeedbackWebhookUrl(
	platformEnv?: Record<string, unknown> | null
): string | null {
	const raw = platformEnv?.[FEEDBACK_WEBHOOK_URL_ENV] ?? privateEnv[FEEDBACK_WEBHOOK_URL_ENV];
	if (typeof raw !== 'string') return null;
	const trimmed = raw.trim();
	return trimmed ? trimmed : null;
}

/**
 * Discord Webhook へフィードバックを送る。失敗しても例外は投げない。
 * URL が許可された Discord ホストでなければ送らない（SSRF 対策）。
 */
export async function sendFeedbackNotification(
	webhookUrl: string,
	input: FeedbackNotificationInput
): Promise<void> {
	if (!isAllowedWebhookUrl(webhookUrl)) {
		console.error('Refusing to send feedback webhook: URL is not an allowed Discord host');
		return;
	}
	try {
		const response = await fetch(webhookUrl, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(buildFeedbackDiscordPayload(input)),
			signal: AbortSignal.timeout(3000)
		});
		if (!response.ok) {
			console.error('Feedback webhook responded with status:', response.status);
		}
	} catch (error) {
		console.error('Failed to send feedback webhook:', error);
	}
}

/** waitUntil が使えればそこに載せる（無ければ投げっぱなし） */
function runInBackground(platform: App.Platform | undefined, task: Promise<unknown>): void {
	const ctx = platform as
		| {
				context?: { waitUntil?: (p: Promise<unknown>) => void };
				ctx?: { waitUntil?: (p: Promise<unknown>) => void };
		  }
		| undefined;
	if (ctx?.context?.waitUntil) {
		ctx.context.waitUntil(task);
	} else if (ctx?.ctx?.waitUntil) {
		ctx.ctx.waitUntil(task);
	} else {
		void task;
	}
}

/**
 * 保存後に Discord 通知をスケジュールする。
 * FEEDBACK_WEBHOOK_URL 未設定なら何もしない（no-op）。失敗は握りつぶす。
 */
export function scheduleFeedbackNotification(
	platform: App.Platform | undefined,
	input: FeedbackNotificationInput
): void {
	const platformEnv = (platform as { env?: Record<string, unknown> } | undefined)?.env;
	const url = resolveFeedbackWebhookUrl(platformEnv);
	if (!url) return;
	if (!isAllowedWebhookUrl(url)) {
		console.error(
			'Refusing to send feedback webhook: FEEDBACK_WEBHOOK_URL is not an allowed Discord host'
		);
		return;
	}
	const task = sendFeedbackNotification(url, input).catch((error) => {
		console.error('Failed to send feedback webhook:', error);
	});
	runInBackground(platform, task);
}
