/**
 * 埋め込み API の認証情報の解決。
 *
 * Workers では `platform.env`（wrangler secret）を優先し、
 * ローカル開発では `$env/dynamic/private`（.env / .dev.vars）にフォールバックする。
 * 既存の media-quota.ts と同じ流儀。
 */
import { env as privateEnv } from '$env/dynamic/private';

import { EMBEDDING_API_KEY_ENV } from '$lib/server/embedding-text';

export type PlatformEnv = Record<string, unknown> | undefined | null;

/** OpenRouter の API キーを解決する。未設定なら null。 */
export function resolveOpenRouterApiKey(platformEnv?: PlatformEnv): string | null {
	const raw = platformEnv?.[EMBEDDING_API_KEY_ENV] ?? privateEnv[EMBEDDING_API_KEY_ENV];
	if (typeof raw !== 'string') return null;
	const key = raw.trim();
	return key ? key : null;
}

/** 埋め込み（意味検索・再インデックス）が使える環境か */
export function isEmbeddingConfigured(platformEnv?: PlatformEnv): boolean {
	return resolveOpenRouterApiKey(platformEnv) !== null;
}
