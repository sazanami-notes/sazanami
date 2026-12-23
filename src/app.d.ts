// See https://svelte.dev/docs/kit/types#app.d.ts

// for information about these interfaces
declare global {
	namespace App {
		interface Locals {
			user: import('better-auth').User | null;
			session: import('better-auth').Session | null;
		}
		interface Platform {
			env: {
				TURSO_DATABASE_URL: string;
				TURSO_AUTH_TOKEN: string;
				BETTER_AUTH_SECRET: string;
				BETTER_AUTH_URL?: string;
				/** 招待制ベータ: 'true' の時だけ新規登録に招待コードが必要。 */
				INVITE_REQUIRED?: string;
				GOOGLE_CLIENT_ID?: string;
				GOOGLE_CLIENT_SECRET?: string;
				DISCORD_CLIENT_ID?: string;
				DISCORD_CLIENT_SECRET?: string;
				SMTP_USER?: string;
				SMTP_PASS?: string;
				SMTP_FROM?: string;
				SMTP_HOST?: string;
				SMTP_PORT?: string;
				SMTP_SECURE?: string;
				STORAGE_DRIVER?: string;
				S3_REGION?: string;
				S3_BUCKET?: string;
				S3_ACCESS_KEY_ID?: string;
				S3_SECRET_ACCESS_KEY?: string;
				S3_ENDPOINT?: string;
				S3_PUBLIC_URL?: string;
				/** OpenRouter の API キー（埋め込み生成用）。未設定の環境ではベクトル検索は無効。 */
				OPENROUTER_API_KEY?: string;
				/** 想定外エラー（500）の Discord 通知先。未設定なら通知しない。 */
				ERROR_WEBHOOK_URL?: string;
				/** Cloudflare Turnstile（任意）。両方設定された時だけ人間確認を有効にする。 */
				TURNSTILE_SITE_KEY?: string;
				TURNSTILE_SECRET_KEY?: string;
			};
		}
	}
}

export {};
