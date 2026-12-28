import { createAuthClient } from 'better-auth/svelte';
import { magicLinkClient, twoFactorClient, emailOTPClient } from 'better-auth/client/plugins';
import { passkeyClient } from '@better-auth/passkey/client';

export const authClient = createAuthClient({
	//baseURL: "http://localhost:8788"
	plugins: [passkeyClient(), magicLinkClient(), twoFactorClient(), emailOTPClient()]
});

export const {
	signIn,
	signUp,
	useSession,
	passkey,
	twoFactor,
	sendVerificationEmail,
	updateUser,
	linkSocial,
	listAccounts,
	unlinkAccount,
	// better-auth のコアエンドポイント（POST /api/auth/request-password-reset・/reset-password）。
	// emailPassword のような存在しないプロパティ経由だと 404 のURLへ飛ぶため直接公開する。
	requestPasswordReset,
	resetPassword
} = authClient;
