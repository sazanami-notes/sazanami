import { env } from '$env/dynamic/private';
import { getTurnstileSiteKey } from '$lib/server/turnstile';
import type { PageServerLoad } from './$types';

/**
 * ログイン画面に出すソーシャルログインのボタンは、
 * 認証情報が設定されているプロバイダだけを表示する。
 * （未設定のままボタンを出すと、押しても失敗して混乱するため）
 * あわせて、招待制ベータ（INVITE_REQUIRED=true）かどうか・Turnstile のサイトキー
 * （SITE_KEY と SECRET_KEY が両方ある時だけ）を画面に渡す。
 */
export const load: PageServerLoad = async ({ platform }) => {
	const platformEnv = (platform?.env ?? {}) as Record<string, string | undefined>;
	const privateEnv = env as Record<string, string | undefined>;

	const has = (key: 'GOOGLE' | 'DISCORD') => {
		const id = platformEnv[`${key}_CLIENT_ID`] || env[`${key}_CLIENT_ID` as 'GOOGLE_CLIENT_ID'];
		const secret =
			platformEnv[`${key}_CLIENT_SECRET`] || env[`${key}_CLIENT_SECRET` as 'GOOGLE_CLIENT_SECRET'];
		return Boolean(id && secret);
	};

	const turnstileEnv = {
		TURNSTILE_SITE_KEY: platformEnv.TURNSTILE_SITE_KEY || env.TURNSTILE_SITE_KEY,
		TURNSTILE_SECRET_KEY: platformEnv.TURNSTILE_SECRET_KEY || env.TURNSTILE_SECRET_KEY
	};

	return {
		social: {
			google: has('GOOGLE'),
			discord: has('DISCORD')
		},
		inviteRequired: (platformEnv.INVITE_REQUIRED ?? privateEnv.INVITE_REQUIRED) === 'true',
		turnstileSiteKey: getTurnstileSiteKey(turnstileEnv)
	};
};
