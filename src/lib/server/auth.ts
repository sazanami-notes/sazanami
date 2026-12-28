// src/lib/server/auth.ts

import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { magicLink, twoFactor, username, emailOTP } from 'better-auth/plugins';
import { passkey } from '@better-auth/passkey';
import {
	sendVerificationEmail,
	sendMagicLink,
	sendResetPasswordEmail,
	sendOtpEmail
} from './email';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { eq } from 'drizzle-orm';
import { env } from '$env/dynamic/private';
import { db } from './db/connection';
import * as schema from './db/auth-schema';
import { getRequestEvent } from '$app/server';
import { building } from '$app/environment';
import {
	consumeInviteCode,
	isInviteRequired,
	readInviteCookie,
	recordInviteUsedBy,
	verifyInviteToken
} from './invite';
import { recordLoginDay } from './login-days';

/**
 * 実メールアドレスを持たない仮想アカウント（ユーザーID登録・旧ゲスト登録）のドメイン
 *
 * 新規のゲスト登録（guest_*@sazanami.local の自動作成）は廃止済み。
 * 過去に作成された既存ゲストアカウントが壊れないよう、判定と確認済み扱いは互換のため残す。
 */
const VIRTUAL_EMAIL_DOMAIN = '@sazanami.local';

function isVirtualEmail(email: string | undefined | null): boolean {
	return Boolean(email && email.toLowerCase().endsWith(VIRTUAL_EMAIL_DOMAIN));
}
import { humanCookieSecretFrom, isTurnstileConfigured, verifyTurnstileGate } from './turnstile';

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
	const turnstileEnv = {
		TURNSTILE_SITE_KEY: platformEnv?.TURNSTILE_SITE_KEY || env.TURNSTILE_SITE_KEY,
		TURNSTILE_SECRET_KEY: platformEnv?.TURNSTILE_SECRET_KEY || env.TURNSTILE_SECRET_KEY
	};
	const turnstileConfigured = isTurnstileConfigured(turnstileEnv);

	/**
	 * Turnstile が設定されている時だけ、人間確認Cookie（sznm_human）を検証する。
	 * 未設定なら即 return（no-op）。設定時に無効・期限切れなら 403 を投げる。
	 */
	const requireHumanVerification = async (headers: Headers | null | undefined) => {
		if (!turnstileConfigured) return;
		const passed = await verifyTurnstileGate({
			env: turnstileEnv,
			headers,
			secret: humanCookieSecretFrom(authSecret)
		});
		if (!passed) {
			throw new APIError('BAD_REQUEST', {
				message: 'Human verification required',
				code: 'HUMAN_VERIFICATION_REQUIRED'
			});
		}
	};

	return betterAuth({
		appName: 'Sazanami',
		basePath: '/api/auth',
		baseURL: authUrl,
		secret: authSecret,
		// セッションは4週間（既定は7日）。ブラウザを閉じてもログインが残るよう、
		// cookie の Max-Age もこの expiresIn に追従する（better-auth の既定挙動）。
		// updateAge は expiresIn と同じにして「期限直前まで更新しない」＝トークン再発行を
		// 起こさない。updateAge を24時間にすると毎日トークンが再発行され、その Set-Cookie を
		// 取りこぼした端末（PWA・SW経由のアクセス等）が約1日でログアウトする事象が出る。
		session: {
			expiresIn: 60 * 60 * 24 * 28,
			updateAge: 60 * 60 * 24 * 28,
			// Worker→Turso(東京)のセッション照会だけで実測 0.8秒かかっていた（2026-12-12）。
			// セッションを暗号化Cookieに載せ、その間はDBを引かない。
			// 5分だと期限切れ直後の1リクエストが毎回 +1秒になる（実測 auth 963ms）ため30分に。
			// 失効・ログアウトの反映は最大30分遅れる（シングルユーザーなので許容）。
			cookieCache: {
				enabled: true,
				maxAge: 60 * 30,
				strategy: 'jwe' as const
			}
		},
		emailAndPassword: {
			enabled: true,
			// 自動登録を開放する代わりに、メール/パスワード登録はメールアドレス確認を必須にする。
			// 仮想アドレス（@sazanami.local）は databaseHooks で確認済み扱いにして救済する
			// （ユーザーID登録と、廃止済みゲスト登録の既存アカウント互換）。
			requireEmailVerification: true,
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
				// 仮想アドレス（@sazanami.local）には実際のメールが届かないため送信しない
				// （作成時に emailVerified=true として扱う）。新規ゲスト登録は廃止済みで、
				// 既存ゲストアカウント互換のための分岐。
				if (isVirtualEmail(user.email)) return;
				try {
					await sendVerificationEmail(user, url);
				} catch (e) {
					console.error('Failed to send verification email:', e);
				}
			},
			sendOnSignUp: true,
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
		// 悪用対策のレート制限（better-auth標準のメモリストレージ）。
		// ⚠️ メモリは Worker isolate ごとに独立しているため、上限は「1 isolate あたり」。
		//    複数 isolate・別リージョン・コールドスタートを跨いだ厳密な共有制限ではなく、
		//    ベストエフォートの抑止。実効上限は isolate 数に比例して緩くなる。
		//    詳細と限界は docs/abuse-protection.md を参照。
		rateLimit: {
			enabled: true,
			window: 60,
			max: 100,
			storage: 'memory',
			// path は basePath（/api/auth）を除いた正規化パスで照合される。
			// magic-link は `/sign-in/magic-link` なので、ワイルドカードより先に書く。
			customRules: {
				'/sign-up/*': { window: 60, max: 5 },
				'/sign-in/magic-link': { window: 60, max: 5 },
				'/email-otp/send-verification-otp': { window: 60, max: 5 },
				'/sign-in/email-otp': { window: 60, max: 10 },
				'/sign-in/*': { window: 60, max: 10 }
			}
		},
		advanced: {
			// Cloudflare Workers は cf-connecting-ip を必ず付与する（クライアント偽装不可）。
			// ローカル開発などヘッダーが無い場合は x-forwarded-for にフォールバックする。
			ipAddress: {
				ipAddressHeaders: ['cf-connecting-ip', 'x-forwarded-for']
			}
		},
		// 複数オリジン対応: Sazanami はカスタムドメイン（sznm.f5.si）と workers.dev の
		// 両方のURLでアクセスされる。hooks.server.ts で /api/auth/* をオリジンに依らず
		// better-auth に委譲するため、許可するオリジンをここで明示する。
		trustedOrigins: [
			'https://sazanami-note.app',
			'https://beta.sazanami-note.app',
			'https://dev.sazanami-note.app',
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
				sendMagicLink: async ({ email, url }, ctx) => {
					// 人間確認（Turnstile 設定時のみ・未設定なら no-op）は「新規登録」にだけ要求する。
					// 既存ユーザーのログイン（ログイン画面からのマジックリンク）ではチャレンジを出さないため、
					// メールアドレスが未登録の時だけ検証する。
					// ここでの例外は catch せず 400 としてクライアントへ返す。
					const existing = await db
						.select({ id: schema.user.id })
						.from(schema.user)
						.where(eq(schema.user.email, email))
						.limit(1);
					if (existing.length === 0) {
						await requireHumanVerification(ctx?.headers ?? ctx?.request?.headers ?? null);
					}
					try {
						await sendMagicLink({ email, url });
					} catch (e) {
						console.error('Failed to send magic link email:', e);
					}
				}
			}),
			// メールのワンタイムコード（6桁・5分）でログイン。
			// 既存アカウント専用（disableSignUp: true）: 新規登録は従来の招待制・Turnstileゲートを通る経路だけ。
			emailOTP({
				otpLength: 6,
				expiresIn: 300,
				allowedAttempts: 3,
				disableSignUp: true,
				storeOTP: 'hashed',
				sendVerificationOTP: async ({ email, otp, type }, ctx) => {
					// 送信前に人間確認（Turnstile 設定時のみ・未設定なら no-op）
					await requireHumanVerification(ctx?.headers ?? ctx?.request?.headers ?? null);
					try {
						await sendOtpEmail({ email, otp, type });
					} catch (e) {
						console.error('Failed to send OTP email:', e);
					}
				}
			}),
			username(),
			// better-auth 1.6+ の警告対応: cookie統合プラグインは必ず最後に置く
			sveltekitCookies(getRequestEvent)
		],
		// ユーザー作成フック（Turnstile・招待コード・仮想メールアドレスを1つに統合）:
		// ⚠️ 拒否は 403 ではなく 400 で投げる: requireEmailVerification=true の時、better-auth は
		//    user.create.before の 403 を「重複登録の generic 応答（200）」に握り潰す（sign-up.mjs の
		//    shouldReturnGenericDuplicateResponse 経路）ため、403 にすると拒否が成功に見える。
		// - Turnstile が設定されている時だけ人間確認Cookie（sznm_human）を要求（未設定なら no-op）
		// - INVITE_REQUIRED === 'true' の時だけ /api/invite/redeem の署名Cookie（sznm_invite）を検証・消費
		// - ユーザーID登録（ID@sazanami.local）と既存の旧ゲスト（guest_*@sazanami.local・新規登録は廃止済み）は
		//   メールを持たないため確認済み扱い（互換のため維持）
		databaseHooks: {
			user: {
				create: {
					before: async (userData, context) => {
						await requireHumanVerification(context?.headers ?? context?.request?.headers ?? null);
						if (isInviteRequired(platformEnv)) {
							if (!authSecret) {
								throw new APIError('BAD_REQUEST', {
									code: 'INVITE_NOT_CONFIGURED',
									message: 'Invite verification is not configured.'
								});
							}
							const token = readInviteCookie(context);
							if (!token) {
								throw new APIError('BAD_REQUEST', {
									code: 'INVITE_REQUIRED',
									message: 'An invite code is required to sign up.'
								});
							}
							const payload = await verifyInviteToken(token, authSecret);
							if (!payload) {
								throw new APIError('BAD_REQUEST', {
									code: 'INVITE_INVALID',
									message: 'The invite code is invalid or has expired.'
								});
							}
							const consumed = await consumeInviteCode(payload.code);
							if (!consumed) {
								throw new APIError('BAD_REQUEST', {
									code: 'INVITE_EXHAUSTED',
									message: 'The invite code is invalid or has reached its usage limit.'
								});
							}
						}
						if (isVirtualEmail(userData.email)) {
							return { data: { emailVerified: true } };
						}
					},
					after: async (createdUser, context) => {
						if (!isInviteRequired(platformEnv) || !authSecret) return;
						const token = readInviteCookie(context);
						if (!token) return;
						const payload = await verifyInviteToken(token, authSecret);
						if (!payload) return;
						await recordInviteUsedBy(payload.code, createdUser.id);
					}
				}
			},
			// ログイン日（JSTの日付）を専用テーブルへ記録する。
			// パスワード・マジックリンク・Discord/Google・新規登録の自動ログイン、
			// いずれもセッション作成時にここを通る。失敗してもログイン自体は止めない。
			session: {
				create: {
					after: async (createdSession) => {
						try {
							await recordLoginDay(createdSession.userId);
						} catch (error) {
							console.error('Failed to record login day:', error);
						}
					}
				}
			}
		},
		database: drizzleAdapter(db, {
			provider: 'sqlite',
			schema: schema
		})
	});
}
