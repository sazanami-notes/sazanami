/**
 * Discord Webhook 通知（ノートの公開・公開ノートの更新）。
 *
 * - 送信先はユーザーごとの `user_webhooks`（有効なものすべて）。
 *   ユーザーに有効なWebhookが1つも無ければ完全な no-op（fetch も例外も投げない）。
 * - 送信はノート保存のレスポンスを遅らせない: Cloudflare では
 *   `platform.context.waitUntil`（または `platform.ctx.waitUntil`）に載せる。
 *   waitUntil が無い環境（ローカル dev）では await せず投げっぱなしにするが、
 *   fetch 自体に3秒のタイムアウトを付けてあるので宙に浮き続けない。
 * - 失敗は console.error のみ。ノート保存を絶対に失敗させない。
 * - SSRF 対策: https のみ・ホストは Discord のWebhookホストに限定。
 *
 * 公開ノートの URL は既存の公開ページ `src/routes/p/[id]/+page.server.ts` と同じ
 * `/p/<note.id>`（slug ではなく note.id を params.id として照合している）。
 */

import { and, eq, inArray, isNull } from 'drizzle-orm';

import { db } from '$lib/server/db';
import { noteNotificationQueue, notes, userWebhooks } from '$lib/server/db/schema';
import { markdownToPlainText } from '$lib/utils/ogp';

/** 通知の種類。footer の文言になる。 */
export type NotificationKind = 'published' | 'updated';

/** 通知に必要なノートの最小情報。 */
export interface NotifiableNote {
	id: string;
	title: string;
	content?: string | null;
}

export interface DiscordEmbed {
	title: string;
	url?: string;
	description: string;
	color: number;
	footer: { text: string };
}

export interface DiscordPayload {
	embeds: DiscordEmbed[];
}

export interface NotificationTarget {
	origin: string;
	note: NotifiableNote;
	kind: NotificationKind;
	/** ノートの所有者。通知先（user_webhooks）の解決に使う。 */
	userId: string;
}

/** Webhook の送信を許可するホスト（https のみ）。 */
export const ALLOWED_WEBHOOK_HOSTS = new Set([
	'discord.com',
	'discordapp.com',
	'ptb.discord.com',
	'canary.discord.com'
]);

/** description に載せる本文の文字数。 */
export const DESCRIPTION_MAX_LENGTH = 200;

/** Webhook の名前（任意ラベル）の最大文字数。 */
export const WEBHOOK_NAME_MAX_LENGTH = 60;

/** まとめ配信で1通に載せるノートの最大件数（残りは件数だけ知らせる）。 */
export const DIGEST_MAX_EMBEDS = 10;

/** テスト通知の embed title。 */
export const TEST_NOTIFICATION_TITLE = 'Sazanami テスト通知';

/** Discord の embed title 上限。 */
const TITLE_MAX_LENGTH = 256;

/** 送信のタイムアウト（ミリ秒）。レスポンスを待たせないための上限。 */
const FETCH_TIMEOUT_MS = 3000;

const FOOTER_TEXT: Record<NotificationKind, string> = {
	published: '公開',
	updated: '更新'
};

const EMBED_COLOR: Record<NotificationKind, number> = {
	published: 0x81d5ce,
	updated: 0x304962
};

/**
 * 公開ノートの URL。`/p/[id]` は note.id で引くので slug は使わない。
 */
export function buildPublicNoteUrl(origin: string, noteId: string): string {
	const base = origin.replace(/\/+$/, '');
	return `${base}/p/${noteId}`;
}

/**
 * Webhook URL として送信してよいか（SSRF 対策）。
 * https かつホストが Discord のWebhookホストのみ許可する。
 */
export function isAllowedWebhookUrl(raw: string | null | undefined): boolean {
	if (!raw) return false;
	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		return false;
	}
	if (url.protocol !== 'https:') return false;
	return ALLOWED_WEBHOOK_HOSTS.has(url.hostname);
}

/** 設定ページの create アクション用の入力検証（純粋関数・テスト対象）。 */
export type WebhookRegistrationValidation =
	{ ok: true; name: string | null; url: string } | { ok: false; message: string };

export function validateWebhookRegistration(
	nameRaw: unknown,
	urlRaw: unknown
): WebhookRegistrationValidation {
	const name = typeof nameRaw === 'string' ? nameRaw.trim() : '';
	if (name.length > WEBHOOK_NAME_MAX_LENGTH) {
		return { ok: false, message: `名前は${WEBHOOK_NAME_MAX_LENGTH}文字以内で入力してください。` };
	}
	const url = typeof urlRaw === 'string' ? urlRaw.trim() : '';
	if (!url) {
		return { ok: false, message: 'Webhook URLを入力してください。' };
	}
	if (!isAllowedWebhookUrl(url)) {
		return {
			ok: false,
			message: 'DiscordのWebhook URL（https://discord.com/api/webhooks/...）を入力してください。'
		};
	}
	return { ok: true, name: name === '' ? null : name, url };
}

/** 公開ページが出る条件（`src/routes/p/[id]/+page.server.ts` と同じ）。 */
export interface NoteVisibility {
	isPublic: boolean;
	status: string;
}

/**
 * 公開ページに実際に出る状態か。`is_public` だけでは足りず status='box' が要る
 * （box 以外を公開にしても `/p/<id>` は404になるので通知しない）。
 */
export function isPubliclyVisible(state: NoteVisibility): boolean {
	return state.isPublic && state.status === 'box';
}

/**
 * 保存前後の公開状態から通知種別を決める（純粋関数）。
 * - 保存後に公開ページに出ない（非公開 / box以外）→ null
 * - 保存前は出ていなかった → 'published'
 * - 保存前から出ていた → 'updated'
 */
export function resolveNotificationKind(
	before: NoteVisibility,
	after: NoteVisibility
): NotificationKind | null {
	if (!isPubliclyVisible(after)) return null;
	return isPubliclyVisible(before) ? 'updated' : 'published';
}

/**
 * Discord Webhook の JSON ペイロードを組み立てる（純粋関数・テスト対象）。
 * embeds 1件: title=ノートタイトル / url=公開ノートのURL /
 * description=本文先頭200字のプレーンテキスト / footer=「公開」or「更新」。
 */
export function buildDiscordPayload(
	note: NotifiableNote,
	kind: NotificationKind,
	publicUrl: string
): DiscordPayload {
	const plainTitle = (note.title ?? '').trim();
	const title = (plainTitle || '（無題）').slice(0, TITLE_MAX_LENGTH);
	const description =
		markdownToPlainText(note.content ?? '').slice(0, DESCRIPTION_MAX_LENGTH) || '（本文なし）';

	return {
		embeds: [
			{
				title,
				url: publicUrl,
				description,
				color: EMBED_COLOR[kind],
				footer: { text: FOOTER_TEXT[kind] }
			}
		]
	};
}

/** 設定ページの「テスト送信」用の embed 1件（純粋関数・テスト対象）。 */
export function buildTestNotificationPayload(): DiscordPayload {
	return {
		embeds: [
			{
				title: TEST_NOTIFICATION_TITLE,
				description: 'このWebhookにSazanamiの通知が届くことを確認するテストメッセージです。',
				color: EMBED_COLOR.published,
				footer: { text: 'テスト通知' }
			}
		]
	};
}

/** まとめ配信の1ノート分（同じノートの複数イベントを畳んだもの）。 */
export interface DigestNote {
	noteId: string;
	kind: NotificationKind;
	title: string;
	content: string;
	/** 畳んだ元のキュー行ID（送信成功時に既読にする） */
	ids: number[];
}

/** キュー行（ノートの所有者つき）。 */
export interface DigestQueueRow {
	id: number;
	noteId: string;
	kind: NotificationKind;
	title: string;
	content: string;
	userId: string;
	isPublic: boolean;
	status: string;
}

/** 所有者ごとにまとめた配信単位。 */
export interface OwnerDigestGroup {
	userId: string;
	notes: DigestNote[];
	/** 公開ページに出ない等で捨てるキュー行ID */
	droppedIds: number[];
	eventCount: number;
}

/**
 * まとめ配信用のキュー行を所有者（notes.user_id）ごとに分ける（純粋関数）。
 * - 同じノートの複数イベントは1件に畳み、公開が含まれていれば「公開」扱い
 * - 公開ページに出ない状態（非公開 / box以外）の行は droppedIds に入れる
 */
export function groupDigestRowsByOwner(rows: readonly DigestQueueRow[]): OwnerDigestGroup[] {
	const owners = new Map<
		string,
		{ notes: Map<string, DigestNote>; droppedIds: number[]; eventCount: number }
	>();
	for (const row of rows) {
		let owner = owners.get(row.userId);
		if (!owner) {
			owner = { notes: new Map(), droppedIds: [], eventCount: 0 };
			owners.set(row.userId, owner);
		}
		owner.eventCount += 1;
		if (!isPubliclyVisible({ isPublic: row.isPublic, status: row.status })) {
			owner.droppedIds.push(row.id);
			continue;
		}
		const current = owner.notes.get(row.noteId);
		if (current) {
			current.ids.push(row.id);
			if (row.kind === 'published') current.kind = 'published';
		} else {
			owner.notes.set(row.noteId, {
				noteId: row.noteId,
				kind: row.kind === 'published' ? 'published' : 'updated',
				title: row.title ?? '',
				content: row.content ?? '',
				ids: [row.id]
			});
		}
	}
	return [...owners.entries()].map(([userId, owner]) => ({
		userId,
		notes: [...owner.notes.values()],
		droppedIds: owner.droppedIds,
		eventCount: owner.eventCount
	}));
}

/** まとめ配信の Discord ペイロードを組み立てる（純粋関数）。表示は最大10件。 */
export function buildDigestPayload(
	digestNotes: readonly DigestNote[],
	origin: string
): { content: string; embeds: DiscordEmbed[] } {
	const entries = digestNotes.slice(0, DIGEST_MAX_EMBEDS);
	return {
		content: `📝 Sazanami の更新まとめ（${digestNotes.length}件）`,
		embeds: entries.map((note) => {
			const built = buildDiscordPayload(
				{ id: note.noteId, title: note.title, content: note.content },
				note.kind,
				buildPublicNoteUrl(origin, note.noteId)
			);
			return built.embeds[0];
		})
	};
}

/** ユーザーWebhookの宛先解決に使う入力。 */
export interface WebhookDestinationInput {
	url: string;
	enabled: boolean;
}

/**
 * 1ユーザー分の通知先を決める（純粋関数）。
 * - 有効な user_webhooks のうち許可された URL をすべて返す（重複除去）
 * - 1つも無ければ空配列
 */
export function selectWebhookDestinations(webhooks: readonly WebhookDestinationInput[]): string[] {
	const destinations: string[] = [];
	const seen = new Set<string>();
	for (const webhook of webhooks) {
		if (!webhook.enabled) continue;
		const url = webhook.url.trim();
		if (!isAllowedWebhookUrl(url) || seen.has(url)) continue;
		seen.add(url);
		destinations.push(url);
	}
	return destinations;
}

export type WebhookPostResult =
	| { ok: true; status: number }
	| { ok: false; status?: number; error: 'invalid_url' | 'http_error' | 'network_error' };

/**
 * Discord Webhook へ JSON を POST する低レベル送信。
 * SSRF 検証を内包し、失敗しても例外を投げない（結果で返す）。
 */
async function postDiscordPayload(
	webhookUrl: string,
	payload: DiscordPayload | { content: string; embeds: DiscordEmbed[] }
): Promise<WebhookPostResult> {
	if (!isAllowedWebhookUrl(webhookUrl)) {
		console.error('Refusing to send Discord webhook: webhook URL is not an allowed Discord host');
		return { ok: false, error: 'invalid_url' };
	}
	try {
		const response = await fetch(webhookUrl, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(payload),
			signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
		});
		if (!response.ok) {
			console.error('Discord webhook responded with status:', response.status);
			return { ok: false, status: response.status, error: 'http_error' };
		}
		return { ok: true, status: response.status };
	} catch (error) {
		console.error('Failed to send Discord webhook:', error);
		return { ok: false, error: 'network_error' };
	}
}

/**
 * 実際に送る。失敗しても例外を投げない（ノート保存を壊さない）。
 */
export async function sendNoteNotification(
	webhookUrl: string,
	target: NotificationTarget
): Promise<void> {
	const publicUrl = buildPublicNoteUrl(target.origin, target.note.id);
	const payload = buildDiscordPayload(target.note, target.kind, publicUrl);
	await postDiscordPayload(webhookUrl, payload);
}

/**
 * 設定ページの「テスト送信」から呼ぶ。SSRF 検証は postDiscordPayload 内で行う。
 * 成功／失敗を結果で返す（例外は投げない）。
 */
export async function sendTestNotification(webhookUrl: string): Promise<WebhookPostResult> {
	return postDiscordPayload(webhookUrl, buildTestNotificationPayload());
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
 * 通知を「その場で送る」のではなくキューに積む。
 * 実際の送信は2〜3時間おきのまとめ配信（sendNotificationDigest）が行う。
 * キューに積む条件は「そのユーザーに有効なWebhookがある」。無ければ積まない。
 */
export function scheduleNoteNotification(
	platform: App.Platform | undefined,
	target: NotificationTarget
): void {
	const task = (async () => {
		const rows = await db
			.select({ url: userWebhooks.url })
			.from(userWebhooks)
			.where(and(eq(userWebhooks.userId, target.userId), eq(userWebhooks.enabled, true)));
		const hasAllowedWebhook = rows.some((row) => isAllowedWebhookUrl(row.url));
		if (!hasAllowedWebhook) return;
		await db.insert(noteNotificationQueue).values({
			noteId: target.note.id,
			kind: target.kind,
			createdAt: new Date(),
			sentAt: null
		});
	})().catch((error) => {
		// 通知の失敗でノート保存を壊さない
		console.error('Failed to queue note notification:', error);
	});

	runInBackground(platform, task);
}

export type DigestResult = { notes: number; events: number; sent: boolean };

/**
 * 溜まった通知を所有者ごとにまとめて送る。
 * - 宛先は各キュー行のノート所有者の有効な user_webhooks（すべてに同じ文面を送る）
 * - 宛先ゼロの所有者のイベントは溜め続けないよう既読にして捨てる
 * - 複数宛先のうち1つでも失敗したら、その所有者のイベントは未送信のまま残す（次回再試行）
 */
export async function sendNotificationDigest(origin: string): Promise<DigestResult> {
	const rawRows = await db
		.select({
			id: noteNotificationQueue.id,
			noteId: noteNotificationQueue.noteId,
			kind: noteNotificationQueue.kind,
			title: notes.title,
			content: notes.content,
			isPublic: notes.isPublic,
			status: notes.status,
			userId: notes.userId
		})
		.from(noteNotificationQueue)
		.innerJoin(notes, eq(noteNotificationQueue.noteId, notes.id))
		.where(isNull(noteNotificationQueue.sentAt))
		.orderBy(noteNotificationQueue.id)
		.limit(200);

	if (rawRows.length === 0) return { notes: 0, events: 0, sent: false };

	const rows: DigestQueueRow[] = rawRows.map((row) => ({
		id: row.id,
		noteId: row.noteId,
		kind: row.kind === 'published' ? 'published' : 'updated',
		title: row.title ?? '',
		content: row.content ?? '',
		userId: row.userId,
		isPublic: Boolean(row.isPublic),
		status: row.status
	}));

	const userIds = [...new Set(rows.map((row) => row.userId))];
	const webhookRows = await db
		.select({ userId: userWebhooks.userId, url: userWebhooks.url, enabled: userWebhooks.enabled })
		.from(userWebhooks)
		.where(and(inArray(userWebhooks.userId, userIds), eq(userWebhooks.enabled, true)));
	const webhooksByUser = new Map<string, WebhookDestinationInput[]>();
	for (const row of webhookRows) {
		const list = webhooksByUser.get(row.userId) ?? [];
		list.push({ url: row.url, enabled: Boolean(row.enabled) });
		webhooksByUser.set(row.userId, list);
	}

	const groups = groupDigestRowsByOwner(rows);
	const sentIds: number[] = [];
	const droppedIds: number[] = [];
	let sentNotes = 0;
	let anySent = false;

	for (const group of groups) {
		droppedIds.push(...group.droppedIds);
		if (group.notes.length === 0) continue;

		const destinations = selectWebhookDestinations(webhooksByUser.get(group.userId) ?? []);
		if (destinations.length === 0) {
			// 宛先ゼロのイベントは再送しても届かないので、溜め続けないよう既読にして捨てる
			droppedIds.push(...group.notes.flatMap((note) => note.ids));
			continue;
		}

		const payload = buildDigestPayload(group.notes, origin);
		const results = await Promise.all(destinations.map((url) => postDiscordPayload(url, payload)));
		if (results.every((result) => result.ok)) {
			sentIds.push(...group.notes.flatMap((note) => note.ids));
			sentNotes += group.notes.length;
			anySent = true;
		}
	}

	const markIds = [...sentIds, ...droppedIds];
	if (markIds.length > 0) {
		await db
			.update(noteNotificationQueue)
			.set({ sentAt: new Date() })
			.where(inArray(noteNotificationQueue.id, markIds));
	}

	return { notes: sentNotes, events: rows.length, sent: anySent };
}
