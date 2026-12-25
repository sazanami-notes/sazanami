<script lang="ts">
	import { signIn, signUp } from '$lib/auth-client';
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { t } from '$lib/i18n/t.svelte';
	import { redeemInviteCode } from '$lib/utils/invite-client';
	import ResendVerificationButton from '$lib/components/auth/ResendVerificationButton.svelte';
	import { verifyTurnstileTokenClient } from '$lib/utils/turnstile-client';
	import TurnstileWidget from './TurnstileWidget.svelte';

	const queryParams = page.url.searchParams;

	let {
		mode = $bindable('login'),
		name = $bindable(''),
		email = $bindable(''),
		password = $bindable(''),
		inviteCode = $bindable(''),
		inviteRequired = false,
		error = $bindable(null),
		message = $bindable(null),
		isLoading = $bindable(false),
		verificationEmail = $bindable(null),
		showPasswordModal = false,
		turnstileSiteKey = null,
		onModeChange,
		onclose,
		onForgotPassword
	}: {
		mode?: 'login' | 'register';
		name?: string;
		email?: string;
		password?: string;
		inviteCode?: string;
		inviteRequired?: boolean;
		error?: string | null;
		message?: string | null;
		isLoading?: boolean;
		verificationEmail?: string | null;
		showPasswordModal?: boolean;
		/** Turnstile 有効時のみ site key が入る（null = 無効・ウィジェット非表示） */
		turnstileSiteKey?: string | null;
		onModeChange?: (mode: 'login' | 'register') => void;
		onclose?: () => void;
		onForgotPassword?: () => void;
	} = $props();

	let turnstileToken = $state('');
	let turnstileWidgetKey = $state(0);

	async function verifyHuman(): Promise<boolean> {
		if (!turnstileSiteKey) return true;
		if (!turnstileToken) {
			error = t('auth.turnstile.required');
			return false;
		}
		const passed = await verifyTurnstileTokenClient(turnstileToken);
		// トークンは単回使用なので、検証の成否にかかわらず次の試行用に再描画する
		turnstileToken = '';
		turnstileWidgetKey += 1;
		if (!passed) {
			error = t('auth.turnstile.failed');
			return false;
		}
		return true;
	}

	function getFormattedEmail(input: string) {
		const trimmed = input.trim();
		if (trimmed.includes('@')) {
			return trimmed;
		}
		// IDの場合はダミードメインを付与してメールアドレス化
		return `${trimmed.toLowerCase()}@sazanami.local`;
	}

	async function handleSubmit(event: Event) {
		event.preventDefault();
		if (isLoading) return;
		isLoading = true;
		error = null;
		message = null;
		verificationEmail = null;

		const targetEmail = getFormattedEmail(email);

		try {
			if (mode === 'register') {
				if (!(await verifyHuman())) return;
			}
			if (mode === 'login') {
				console.log('Attempting login with target email:', targetEmail);
				const { data, error: apiError } = await signIn.email({
					email: targetEmail,
					password,
					callbackURL: '/home'
				});

				if (apiError) {
					console.error('Login error:', apiError);
					if ((apiError as { code?: string }).code === 'EMAIL_NOT_VERIFIED') {
						// requireEmailVerification 有効化後: 確認メール未クリックのままログインしようとした
						error = null;
						verificationEmail = targetEmail;
						message = t('auth.loginForm.emailNotVerified');
					} else {
						error = apiError.message || t('auth.loginForm.loginFailed');
					}
				} else if ((data as { twoFactorRedirect?: boolean }).twoFactorRedirect) {
					console.log('2FA required, redirecting to two-factor page');
					await goto(
						'/login/two-factor' + (queryParams.toString() ? '?' + queryParams.toString() : '')
					);
				} else {
					console.log('Login successful:', data);
					console.log('Redirecting to home page');
					verificationEmail = null;
					await invalidateAll();
					await goto('/home');
				}
			} else {
				console.log('Attempting registration with target email:', targetEmail);
				// 招待制ベータでは、signUp の前に招待コードを確認して署名Cookieを受け取る
				if (inviteRequired) {
					const code = inviteCode.trim();
					if (!code) {
						error = t('auth.invite.codeRequired');
						return;
					}
					const redeemed = await redeemInviteCode(code);
					if (redeemed !== 'ok') {
						error =
							redeemed === 'invalid' ? t('auth.invite.invalid') : t('auth.invite.redeemFailed');
						return;
					}
				}
				const { data: signUpdata, error: signUpError } = await signUp.email({
					name: name.trim() || email.trim(),
					email: targetEmail,
					password,
					callbackURL: '/home'
				});

				if (signUpError) {
					console.error('Registration error:', signUpError);
					error =
						(signUpError as { code?: string }).code === 'HUMAN_VERIFICATION_REQUIRED'
							? t('auth.login.signupRequired')
							: signUpError.message || t('auth.loginForm.registerFailed');
				} else {
					console.log('Registration successful:', signUpdata);
					// ダミードメインの場合はメールが届かないため、自動でログインを試みる
					if (targetEmail.endsWith('@sazanami.local')) {
						console.log('Virtual domain registration, attempting auto login...');
						const { error: signInError } = await signIn.email({
							email: targetEmail,
							password,
							callbackURL: '/home'
						});

						if (signInError) {
							console.error('Auto signin error:', signInError);
							// 自動ログインに失敗した場合はログイン画面に戻す
							message = t('auth.loginForm.registeredLoginPrompt');
							mode = 'login';
						} else {
							await invalidateAll();
							await goto('/home');
						}
					} else {
						// 登録直後はログイン状態にならない（requireEmailVerification）。
						// 確認メールの案内を出し、未着時の再送ボタンを出す。
						verificationEmail = targetEmail;
						message = t('auth.loginForm.confirmEmailSent');
						mode = 'login';
					}
				}
			}
		} catch (e: unknown) {
			console.error('Unexpected error:', e);
			if (e instanceof Error) {
				error = e.message;
			} else {
				error = t('auth.common.unexpectedError');
			}
		} finally {
			isLoading = false;
		}
	}
</script>

<div role="tablist" class="tabs tabs-bordered">
	<button
		role="tab"
		class="tab"
		class:tab-active={mode === 'login'}
		onclick={() => onModeChange?.('login')}>{t('auth.common.login')}</button
	>
	<button
		role="tab"
		class="tab"
		class:tab-active={mode === 'register'}
		onclick={() => onModeChange?.('register')}>{t('auth.common.register')}</button
	>
</div>

{#if showPasswordModal}
	<dialog class="modal modal-open">
		<div class="modal-box">
			<form method="dialog">
				<button class="btn btn-sm btn-circle btn-ghost absolute top-2 right-2" onclick={onclose}
					>✕</button
				>
			</form>
			<h3 class="mb-4 text-lg font-bold">
				{mode === 'login' ? t('auth.login.passwordLogin') : t('auth.login.passwordRegister')}
			</h3>
			{#if error}
				<div role="alert" class="alert alert-error mb-4">
					<svg
						xmlns="http://www.w3.org/2000/svg"
						class="h-4 w-4 shrink-0 stroke-current"
						fill="none"
						viewBox="0 0 24 24"
						><path
							stroke-linecap="round"
							stroke-linejoin="round"
							stroke-width="2"
							d="M10 14l2-2m0 0l2-2m-2 2l-2 2m2-2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z"
						/></svg
					>
					<span class="text-sm">{error}</span>
				</div>
			{/if}
			{#if message}
				<div role="alert" class="alert alert-success mt-4 mb-4">
					<svg
						xmlns="http://www.w3.org/2000/svg"
						class="h-4 w-4 shrink-0 stroke-current"
						fill="none"
						viewBox="0 0 24 24"
						><path
							stroke-linecap="round"
							stroke-linejoin="round"
							stroke-width="2"
							d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
						/></svg
					>
					<span class="text-sm">{message}</span>
				</div>
			{/if}
			{#if verificationEmail}
				<div class="mb-4">
					<ResendVerificationButton email={verificationEmail} bind:error bind:message />
				</div>
			{/if}
			<form onsubmit={handleSubmit}>
				{#if mode === 'register'}
					<div class="form-control mb-4">
						<label class="label" for="name"
							><span class="label-text">{t('auth.loginForm.displayNameLabel')}</span></label
						>
						<input
							id="name"
							name="name"
							type="text"
							class="input input-bordered w-full"
							placeholder={t('auth.loginForm.displayNamePlaceholder')}
							bind:value={name}
							disabled={isLoading}
						/>
					</div>
					{#if inviteRequired}
						<div class="form-control mb-4">
							<label class="label" for="invite_code"
								><span class="label-text">{t('auth.invite.codeLabel')}</span></label
							>
							<input
								id="invite_code"
								name="invite_code"
								type="text"
								class="input input-bordered w-full"
								placeholder={t('auth.invite.codePlaceholder')}
								bind:value={inviteCode}
								autocomplete="off"
								required
								disabled={isLoading}
							/>
							<p class="mt-1 text-xs opacity-70">{t('auth.invite.hint')}</p>
						</div>
					{/if}
				{/if}
				<div class="form-control mb-4">
					<label class="label" for="email"
						><span class="label-text">{t('auth.loginForm.emailOrIdLabel')}</span></label
					>
					<input
						id="email"
						name="email"
						type="text"
						class="input input-bordered w-full"
						placeholder={t('auth.loginForm.emailOrIdPlaceholder')}
						bind:value={email}
						required
						disabled={isLoading}
					/>
				</div>
				<div class="form-control mb-2">
					<label class="label" for="password"
						><span class="label-text">{t('auth.loginForm.passwordLabel')}</span></label
					>
					<input
						id="password"
						name="password"
						type="password"
						class="input input-bordered w-full"
						bind:value={password}
						required
						disabled={isLoading}
					/>
				</div>
				{#if mode === 'register' && turnstileSiteKey}
					<div class="mb-4">
						{#key turnstileWidgetKey}
							<TurnstileWidget
								siteKey={turnstileSiteKey}
								onToken={(token) => (turnstileToken = token)}
								onExpire={() => (turnstileToken = '')}
								onError={() => (turnstileToken = '')}
							/>
						{/key}
					</div>
				{/if}
				{#if mode === 'login'}
					<div class="mb-6 flex justify-end">
						<button type="button" class="link link-primary text-xs" onclick={onForgotPassword}>
							{t('auth.forgot.title')}
						</button>
					</div>
				{:else}
					<div class="mb-6"></div>
				{/if}
				<div class="modal-action">
					<button
						type="submit"
						class="btn btn-primary w-full"
						disabled={isLoading || (mode === 'register' && !!turnstileSiteKey && !turnstileToken)}
					>
						{#if isLoading}<span class="loading loading-spinner"></span>{/if}
						{mode === 'login' ? t('auth.common.login') : t('auth.loginForm.submitRegister')}
					</button>
				</div>
			</form>
		</div>
		<form method="dialog" class="modal-backdrop">
			<button onclick={onclose}>close</button>
		</form>
	</dialog>
{/if}
