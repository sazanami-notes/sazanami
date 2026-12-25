<script lang="ts">
	import { signIn, signUp } from '$lib/auth-client';
	import { goto, invalidateAll } from '$app/navigation';

	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { ulid } from 'ulid';

	import LoginForm from '$lib/components/auth/LoginForm.svelte';
	import MagicLinkModal from '$lib/components/auth/MagicLinkModal.svelte';
	import OtpLoginModal from '$lib/components/auth/OtpLoginModal.svelte';
	import ForgotPasswordModal from '$lib/components/auth/ForgotPasswordModal.svelte';
	import ResendVerificationButton from '$lib/components/auth/ResendVerificationButton.svelte';
	import TurnstileWidget from '$lib/components/auth/TurnstileWidget.svelte';
	import LocaleSwitcher from '$lib/components/LocaleSwitcher.svelte';
	import { t } from '$lib/i18n/t.svelte';
	import { verifyTurnstileTokenClient } from '$lib/utils/turnstile-client';
	import type { PageData } from './$types';

	// ソーシャルログインは、サーバー側に認証情報が設定されているプロバイダだけ表示する
	let { data }: { data: PageData } = $props();

	const queryParams = page.url.searchParams;

	let mode: 'login' | 'register' = $state(
		queryParams.get('mode') === 'register' ? 'register' : 'login'
	);
	let name = $state('');
	let email = $state('');
	let password = $state('');
	let inviteCode = $state('');
	let error: string | null = $state(null);
	let message: string | null = $state(null);
	let verificationEmail: string | null = $state(null);
	let isLoading = $state(false);
	let showPasswordModal = $state(false);
	let showMagicLinkModal = $state(false);
	let showOtpLoginModal = $state(false);
	let showForgotPasswordModal = $state(false);
	let turnstileToken = $state('');
	let turnstileWidgetKey = $state(0);

	// ゲスト登録・ソーシャル初回登録はサーバー側でユーザー作成を伴うため、
	// Turnstile 有効時は「新規登録」タブでのみウィジェットで人間確認を通してから進む。
	// ログイン（既存ユーザー）ではチャレンジを出さない。
	async function verifyHuman(): Promise<boolean> {
		const siteKey = data.turnstileSiteKey;
		if (!siteKey || mode !== 'register') return true;
		if (!turnstileToken) {
			error = t('auth.turnstile.required');
			return false;
		}
		const passed = await verifyTurnstileTokenClient(turnstileToken);
		turnstileToken = '';
		turnstileWidgetKey += 1;
		if (!passed) {
			error = t('auth.turnstile.failed');
			return false;
		}
		return true;
	}

	onMount(() => {
		const err = queryParams.get('error');
		if (err === 'invalid_token' || err === 'INVALID_TOKEN') {
			error = t('auth.login.invalidLink');
		} else if (err === 'HUMAN_VERIFICATION_REQUIRED') {
			// ログインタブから初回（未登録）のソーシャルログインを試した場合:
			// 新規登録タブならチャレンジを出せるので、タブを切り替えて案内する。
			mode = 'register';
			error = t('auth.login.signupRequired');
		}
	});

	function changeMode(newMode: 'login' | 'register') {
		mode = newMode;
		// モードをまたぐとウィジェットは再マウントされるので、古いトークンは捨てて
		// 再チャレンジ中はボタンを無効のままにする
		turnstileToken = '';
		turnstileWidgetKey += 1;
		error = null;
		message = null;
		verificationEmail = null;
		showPasswordModal = false;
		showMagicLinkModal = false;
		showForgotPasswordModal = false;
	}

	const signInWithGoogle = async () => {
		if (isLoading) return;
		isLoading = true;
		error = null;
		message = null;

		try {
			if (!(await verifyHuman())) return;
			const { data, error: signInError } = await signIn.social({
				provider: 'google',
				callbackURL: '/home',
				errorCallbackURL: '/login'
			});

			if (signInError) {
				console.error('Signin error:', signInError);
				error = signInError.message || t('auth.login.signInFailed');
			} else if ((data as { twoFactorRedirect?: boolean }).twoFactorRedirect) {
				await goto(
					'/login/two-factor' + (queryParams.toString() ? '?' + queryParams.toString() : '')
				);
			}
		} catch (e) {
			console.error('Signin error', e);
			error = t('auth.common.unexpectedError');
		} finally {
			isLoading = false;
		}
	};

	const signInWithDiscord = async () => {
		if (isLoading) return;
		isLoading = true;
		error = null;
		message = null;

		try {
			if (!(await verifyHuman())) return;
			const { data, error: signInError } = await signIn.social({
				provider: 'discord',
				callbackURL: '/home',
				errorCallbackURL: '/login'
			});

			if (signInError) {
				console.error('Signin error:', signInError);
				error = signInError.message || t('auth.login.signInFailed');
			} else if ((data as { twoFactorRedirect?: boolean }).twoFactorRedirect) {
				await goto(
					'/login/two-factor' + (queryParams.toString() ? '?' + queryParams.toString() : '')
				);
			}
		} catch (e) {
			console.error('Signin error', e);
			error = t('auth.common.unexpectedError');
		} finally {
			isLoading = false;
		}
	};

	const signInWithPasskey = async () => {
		if (isLoading) return;
		isLoading = true;
		error = null;
		message = null;

		try {
			const { data, error: signInError } = (await signIn.passkey()) as {
				data?: { twoFactorRedirect?: boolean } | null;
				error?: { message?: string } | null;
			};
			if (signInError) {
				error =
					typeof signInError === 'string'
						? signInError
						: signInError?.message || t('auth.login.passkeyFailed');
			} else if (data?.twoFactorRedirect) {
				await goto(
					'/login/two-factor' + (queryParams.toString() ? '?' + queryParams.toString() : '')
				);
			} else {
				await invalidateAll();
				await goto('/home');
			}
		} catch (e: unknown) {
			console.error('Passkey login error:', e);
			error = t('auth.common.unexpectedError');
		} finally {
			isLoading = false;
		}
	};

	const startAsGuest = async () => {
		if (isLoading) return;
		isLoading = true;
		error = null;
		message = null;
		verificationEmail = null;

		try {
			if (!(await verifyHuman())) return;
			const guestId = 'guest_' + ulid().toLowerCase();
			const guestPassword = ulid() + ulid(); // 十分に長くユニークなパスワード
			const guestEmail = `${guestId}@sazanami.local`;

			console.log('Registering guest user:', guestId);
			const { error: signUpError } = await signUp.email({
				name: t('auth.login.guestName', { id: guestId.slice(6, 12) }),
				email: guestEmail,
				password: guestPassword,
				callbackURL: '/home'
			});

			if (signUpError) {
				console.error('Guest registration error:', signUpError);
				error = signUpError.message || t('auth.login.guestFailed');
			} else {
				console.log('Guest registration successful, signing in...');
				const { error: signInError } = await signIn.email({
					email: guestEmail,
					password: guestPassword,
					callbackURL: '/home'
				});

				if (signInError) {
					console.error('Guest login error:', signInError);
					error = signInError.message || t('auth.login.guestFailed');
				} else {
					await invalidateAll();
					await goto('/home');
				}
			}
		} catch (e: unknown) {
			console.error('Guest login unexpected error:', e);
			if (e instanceof Error) {
				error = e.message;
			} else {
				error = t('auth.common.unexpectedError');
			}
		} finally {
			isLoading = false;
		}
	};
</script>

<svelte:head>
	<title>{t('auth.login.title')}</title>
	<meta name="description" content={t('auth.login.description')} />
</svelte:head>

<div class="container" style="max-width: 400px; margin: 2rem auto;">
	<div class="mb-2 flex justify-end">
		<LocaleSwitcher size="xs" />
	</div>

	<LoginForm
		bind:mode
		bind:name
		bind:email
		bind:password
		bind:inviteCode
		inviteRequired={data.inviteRequired}
		bind:error
		bind:message
		bind:isLoading
		bind:verificationEmail
		{showPasswordModal}
		turnstileSiteKey={data.turnstileSiteKey}
		onModeChange={changeMode}
		onclose={() => (showPasswordModal = false)}
		onForgotPassword={() => {
			showPasswordModal = false;
			showForgotPasswordModal = true;
		}}
	/>

	<div class="card bg-base-100 mt-4 shadow-xl">
		<div class="card-body">
			<h2 class="card-title">
				{mode === 'login' ? t('auth.common.login') : t('auth.common.register')}
			</h2>

			{#if error}
				<div role="alert" class="alert alert-error mt-4 mb-4">
					<svg
						xmlns="http://www.w3.org/2000/svg"
						class="h-6 w-6 shrink-0 stroke-current"
						fill="none"
						viewBox="0 0 24 24"
						><path
							stroke-linecap="round"
							stroke-linejoin="round"
							stroke-width="2"
							d="M10 14l2-2m0 0l2-2m-2 2l-2 2m2-2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z"
						/></svg
					>
					<span>{error}</span>
				</div>
			{/if}

			{#if message}
				<div role="alert" class="alert alert-success mt-4 mb-4">
					<svg
						xmlns="http://www.w3.org/2000/svg"
						class="h-6 w-6 shrink-0 stroke-current"
						fill="none"
						viewBox="0 0 24 24"
						><path
							stroke-linecap="round"
							stroke-linejoin="round"
							stroke-width="2"
							d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
						/></svg
					>
					<span>{message}</span>
				</div>
			{/if}

			{#if verificationEmail}
				<div class="mt-4">
					<ResendVerificationButton email={verificationEmail} bind:error bind:message />
				</div>
			{/if}

			{#if data.turnstileSiteKey && mode === 'register'}
				<div class="mt-4">
					{#key turnstileWidgetKey}
						<TurnstileWidget
							siteKey={data.turnstileSiteKey}
							onToken={(token) => (turnstileToken = token)}
							onExpire={() => (turnstileToken = '')}
							onError={() => (turnstileToken = '')}
						/>
					{/key}
				</div>
			{/if}

			{#if mode === 'login'}
				<div class="card-actions mt-4">
					<button
						type="button"
						class="btn btn-primary w-full font-bold"
						disabled={isLoading}
						onclick={signInWithPasskey}
					>
						{t('auth.login.passkeyLogin')}
					</button>
				</div>
			{:else if !data.inviteRequired}
				<div class="card-actions mt-4">
					<button
						type="button"
						class="btn btn-secondary btn-outline w-full font-bold"
						disabled={isLoading ||
							(mode === 'register' && !!data.turnstileSiteKey && !turnstileToken)}
						onclick={startAsGuest}
					>
						{t('auth.login.guestStart')}
					</button>
				</div>
			{/if}

			<div class="card-actions mt-4">
				<button
					type="button"
					class="btn w-full font-bold"
					disabled={isLoading ||
						(mode === 'register' && !!data.turnstileSiteKey && !turnstileToken)}
					onclick={() => (showMagicLinkModal = true)}
				>
					{mode === 'login' ? t('auth.login.magicLinkLogin') : t('auth.login.magicLinkRegister')}
				</button>
			</div>

			{#if mode === 'login'}
				<div class="card-actions mt-4">
					<button
						type="button"
						class="btn w-full font-bold"
						disabled={isLoading}
						onclick={() => (showOtpLoginModal = true)}
					>
						{t('auth.login.otpLogin')}
					</button>
				</div>
			{/if}

			{#if data.social.google}
				<div class="card-actions mt-4">
					<button
						type="button"
						class="btn w-full font-bold"
						disabled={isLoading ||
							(mode === 'register' && !!data.turnstileSiteKey && !turnstileToken)}
						onclick={signInWithGoogle}
					>
						{mode === 'login' ? t('auth.login.googleLogin') : t('auth.login.googleRegister')}
					</button>
				</div>
			{/if}

			{#if data.social.discord}
				<div class="card-actions mt-4">
					<button
						type="button"
						class="btn disabled:bg-base-content/10 disabled:text-base-content/20 w-full border-none bg-[#5865F2] font-bold text-white hover:bg-[#4752C4]"
						disabled={isLoading ||
							(mode === 'register' && !!data.turnstileSiteKey && !turnstileToken)}
						onclick={signInWithDiscord}
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							viewBox="0 0 127.14 96.36"
							class="h-5 w-5 fill-current"
							aria-hidden="true"
						>
							<path
								d="M107.7,8.07A105.15,105.15,0,0,0,81.47,0a72.06,72.06,0,0,0-3.36,6.83A97.68,97.68,0,0,0,49,6.83,72.37,72.37,0,0,0,45.64,0,105.89,105.89,0,0,0,19.39,8.09C2.79,32.65-1.71,56.6.54,80.21h0A105.73,105.73,0,0,0,32.71,96.36,77.7,77.7,0,0,0,39.6,85.25a68.42,68.42,0,0,1-10.85-5.18c.91-.66,1.8-1.34,2.66-2a75.57,75.57,0,0,0,64.32,0c.87.71,1.76,1.39,2.66,2a68.68,68.68,0,0,1-10.87,5.19,77,77,0,0,0,6.89,11.1A105.25,105.25,0,0,0,126.6,80.22h0C129.24,52.84,122.09,29.11,107.7,8.07ZM42.45,65.69C36.18,65.69,31,60,31,53s5-12.74,11.43-12.74S54,46,53.89,53,48.84,65.69,42.45,65.69Zm42.24,0C78.41,65.69,73.25,60,73.25,53s5-12.74,11.44-12.74S96.23,46,96.12,53,91.08,65.69,84.69,65.69Z"
							/>
						</svg>
						{mode === 'login' ? t('auth.login.discordLogin') : t('auth.login.discordRegister')}
					</button>
				</div>
			{/if}

			<div class="card-actions mt-4">
				<button
					type="button"
					class="btn btn-neutral w-full font-bold"
					disabled={isLoading ||
						(mode === 'register' && !!data.turnstileSiteKey && !turnstileToken)}
					onclick={() => (showPasswordModal = true)}
				>
					{mode === 'login' ? t('auth.login.passwordLogin') : t('auth.login.passwordRegister')}
				</button>
			</div>
		</div>
	</div>

	{#if showMagicLinkModal}
		<MagicLinkModal
			{mode}
			bind:name
			bind:email
			bind:inviteCode
			inviteRequired={data.inviteRequired}
			bind:error
			bind:message
			bind:isLoading
			turnstileSiteKey={mode === 'register' ? data.turnstileSiteKey : null}
			onclose={() => (showMagicLinkModal = false)}
		/>
	{/if}

	{#if showOtpLoginModal}
		<OtpLoginModal
			bind:email
			bind:error
			bind:message
			bind:isLoading
			turnstileSiteKey={data.turnstileSiteKey}
			onclose={() => (showOtpLoginModal = false)}
		/>
	{/if}

	{#if showForgotPasswordModal}
		<ForgotPasswordModal
			bind:email
			bind:error
			bind:message
			bind:isLoading
			onclose={() => (showForgotPasswordModal = false)}
		/>
	{/if}

	<footer class="text-base-content/60 mt-6 pb-6 text-center text-xs">
		<p class="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
			<a href="/explore" class="link link-hover">{t('core.nav.explore')}</a>
			<span aria-hidden="true">·</span>
			<a href="/about" class="link link-hover">{t('auth.landing.aboutLink')}</a>
			<span aria-hidden="true">·</span>
			<a href="/terms" class="link link-hover">{t('auth.terms.heading')}</a>
			<span aria-hidden="true">·</span>
			<a href="/privacy" class="link link-hover">{t('auth.privacy.heading')}</a>
		</p>
		<p class="mt-2">{t('auth.consent.notice')}</p>
	</footer>
</div>
