/**
 * メディア容量（画像ストレージ）の使用量・上限判定
 *
 * 上限は環境変数 MEDIA_QUOTA_BYTES（バイト）で指定する。
 *   - platform.env を優先し、無ければ $env/dynamic/private を参照する
 *   - 未設定 / 0 以下 / 数値でない場合は「無制限」（従来と同じ挙動）
 *
 * DB スキーマは変更せず、attachments.file_size の合計で使用量を出す。
 */
import { env as privateEnv } from '$env/dynamic/private';
import { db } from '$lib/server/db';
import { attachments } from '$lib/server/db/schema';
import { eq, sum, count } from 'drizzle-orm';

export interface MediaUsage {
	usedBytes: number;
	count: number;
}

/**
 * 上限値を解析する。無制限なら null を返す。
 */
export function parseQuotaBytes(raw: unknown): number | null {
	if (raw === null || raw === undefined) return null;
	if (typeof raw === 'string' && raw.trim() === '') return null;
	const value = typeof raw === 'number' ? raw : Number(raw);
	if (!Number.isFinite(value) || value <= 0) return null;
	return Math.floor(value);
}

/**
 * 環境変数から上限値を解決する（platform.env 優先 → $env/dynamic/private）。
 */
export function resolveMediaQuotaBytes(platformEnv?: Record<string, unknown>): number | null {
	return parseQuotaBytes(platformEnv?.MEDIA_QUOTA_BYTES ?? privateEnv.MEDIA_QUOTA_BYTES);
}

/** 負値・NaN は 0 として扱う（合計が壊れていても上限判定を誤らせない） */
function safeBytes(value: number): number {
	return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * 保存後の合計が上限を超えるか。
 * limit が null / 0 以下なら無制限なので常に false。
 */
export function isOverQuota(
	usedBytes: number,
	incomingBytes: number,
	limitBytes: number | null
): boolean {
	if (limitBytes === null || limitBytes === undefined) return false;
	if (!Number.isFinite(limitBytes) || limitBytes <= 0) return false;
	return safeBytes(usedBytes) + safeBytes(incomingBytes) > limitBytes;
}

/**
 * ユーザーの使用量を1クエリで集計する（全件SELECTはしない）。
 */
export async function getMediaUsage(userId: string): Promise<MediaUsage> {
	const rows = await db
		.select({
			total: sum(attachments.fileSize),
			count: count()
		})
		.from(attachments)
		.where(eq(attachments.userId, userId));

	const row = rows[0];
	return {
		usedBytes: safeBytes(Number(row?.total ?? 0)),
		count: Number(row?.count ?? 0)
	};
}
