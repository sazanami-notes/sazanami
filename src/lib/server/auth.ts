// src/lib/server/auth.ts

import { betterAuth } from 'better-auth';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { magicLink, twoFactor, username } from 'better-auth/plugins';
import { passkey } from '@better-auth/passkey';
import { sendVerificationEmail, sendMagicLink, sendResetPasswordEmail } from './email';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { env } from '$env/dynamic/private';
import { db } from './db/connection';
import * as schema from './db/auth-schema';
import { getRequestEvent } from '$app/server';
import { building } from '$app/environment';

export function createAuth(platformEnv?: Record<string, string>) {
	// During build, env vars are unavailable - return a minimal placeholder.
	// The real auth instance is created at request time in hooks.server.ts.
	if (building) {
		return {} as ReturnType<typeof betterAuth>;
	}

	const authUrl = platformEnv?.BETTER_AUTH_URL || env.BETTER_AUTH_URL || 'http://localhost:5173';
	const authSecret = platformEnv?.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET;
	const googleClientId = platformEnv?.GOOGLE_CLIENT_ID || env.GOOGLE_CLIENT_ID;
	const googleClientSecret = platformEnv?.GOOGLE_CLIENT_SECRET || env.GOOGLE_CLIENT_SECRET;
	const discordClientId = platformEnv?.DISCORD_CLIENT_ID || env.DISCORD_CLIENT_ID;
	const discordClientSecret = platformEnv?.DISCORD_CLIENT_SECRET || env.DISCORD_CLIENT_SECRET;

	return betterAuth({
		appName: 'Sazanami',
		basePath: '/api/auth',
		baseURL: authUrl,
		secret: authSecret,
		// セッションは4週間（既定は7日）。ブラウザを閉じてもログインが残るよう、
		// cookie の Max-Age もこの expiresIn に追従する（better-auth の既定挙動）。
		// updateAge=1日: 1日以上あけて訪問すると有効期限が28日先へ延長される（スライディング）。
		session: {
			expiresIn: 60 * 60 * 24 * 28,
			updateAge: 60 * 60 * 24
		},
		emailAndPassword: {
			enabled: true,
			requireEmailVerification: false,
			sendResetPassword: async ({ user, url }) => {
				try {
					await sendResetPasswordEmail(user, url);
				} catch (e) {
					console.error('Failed to send reset password email:', e);
				}
			}
		},
		emailVerification: {
			sendVerificationEmail: async ({ user, url }) => {
				try {
					await sendVerificationEmail(user, url);
				} catch (e) {
					console.error('Failed to send verification email:', e);
				}
			},
			sendOnSignIn: true,
			autoSignInAfterVerification: true
		},
		socialProviders: {
			google: googleClientId
				? {
						clientId: googleClientId,
						clientSecret: googleClientSecret || ''
					}
				: undefined,
			discord:
				discordClientId && discordClientSecret
					? {
							clientId: discordClientId,
							clientSecret: discordClientSecret,
							// Discordはメールアドレスを返さない場合がある（emailスコープ未許可/未認証）
							// → 実メールがあればそれを、無ければDiscordのユーザーID由来のローカル用アドレスを使う
							mapProfileToUser: (profile) => ({
								name: profile.global_name || profile.username,
								email: profile.email || `${profile.id}@discord.local`,
								emailVerified: Boolean(profile.verified),
								image:
									profile.avatar && profile.id
										? `https://cdn.discordapp.com/avatars/${profile.id}/${profile.avatar}.png`
										: undefined
							})
						}
					: undefined
		},
		cookie: {
			path: '/'
		},
		// 複数オリジン対応: Sazanami はカスタムドメイン（sznm.f5.si）と workers.dev の
		// 両方のURLでアクセスされる。hooks.server.ts で /api/auth/* をオリジンに依らず
		// better-auth に委譲するため、許可するオリジンをここで明示する。
		trustedOrigins: [
			'https://app.sznm.f5.si',
			'https://dev.sznm.f5.si',
			'https://sazanami.214kaedesato.workers.dev',
			'https://sazanami-dev.214kaedesato.workers.dev',
			'https://sazanami-dev.kaedesato.work',
			'https://sazanami.kaedesato.work',
			'http://localhost:5173',
			'http://localhost:4173',
			'http://127.0.0.1:5173',
			'http://127.0.0.1:4173'
		],
		plugins: [
			passkey(),
			twoFactor({
				issuer: 'Sazanami'
			}),
			magicLink({
				sendMagicLink: async ({ email, url }) => {
					try {
						await sendMagicLink({ email, url });
					} catch (e) {
						console.error('Failed to send magic link email:', e);
					}
				}
			}),
			username(),
			// better-auth 1.6+ の警告対応: cookie統合プラグインは必ず最後に置く
			sveltekitCookies(getRequestEvent)
		],
		database: drizzleAdapter(db, {
			provider: 'sqlite',
			schema: schema
		})
	});
}
