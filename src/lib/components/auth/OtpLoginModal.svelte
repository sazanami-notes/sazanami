<script lang="ts">
	import { authClient } from '$lib/auth-client';
	import { goto, invalidateAll } from '$app/navigation';
	import { t } from '$lib/i18n/t.svelte';
	import { verifyTurnstileTokenClient } from '$lib/utils/turnstile-client';
	import TurnstileWidget from './TurnstileWidget.svelte';

	let {
		email = $bindable(''),
		error = $bindable(null),
		message = $bindable(null),
		isLoading = $bindable(false),
		turnstileSiteKey = null,
		onclose
	}: {
		email?: string;
		error?: string | null;
		message?: string | null;
		isLoading?: boolean;
		/** Turnstile 有効時のみ site key が入る（null = 無効・ウィジェット非表示） */
		turnstileSiteKey?: string | null;
		onclose?: () => void;
	} = $props();

	let step = $state<'email' | 'code'>('email');
	let code = $state('');
	let turnstileToken = $state('');
	let turnstileWidgetKey = $state(0);

	// email-otp クライアントプラグインのメソッドは型推論が効かないので明示的に型付けする
	const emailOtpClient = authClient as unknown as {
		emailOtp: {
			sendVerificationOtp: (p: {
				email: string;
				type: 'sign-in';
			}) => Promise<{ error: { message?: string } | null }>;
		};
		signIn: {
			emailOtp: (p: {
				email: string;
				otp: string;
				callbackURL?: string;
			}) => Promise<{ data?: unknown; error: { message?: string; code?: string } | null }>;
		};
	};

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

	async function sendCode() {
		if (isLoading) return;
		const target = email.trim();
		if (!target) {
			error = t('auth.otp.emailRequired');
			return;
		}
		error = null;
		message = null;
		isLoading = true;
		try {
			if (!(await verifyHuman())) return;
			const { error: apiError } = await emailOtpClient.emailOtp.sendVerificationOtp({
				email: target,
				type: 'sign-in'
			});
			if (apiError) {
				error = apiError.message || t('auth.otp.sendFailed');
				return;
			}
			code = '';
			step = 'code';
			message = t('auth.otp.sent');
		} catch (e) {
			console.error('Send OTP error', e);
			error = t('auth.common.unexpectedError');
		} finally {
			isLoading = false;
		}
	}

	async function submitCode() {
		if (isLoading) return;
		if (!/^\d{6}$/.test(code.trim())) {
			error = t('auth.otp.codeRequired');
			return;
		}
		error = null;
		isLoading = true;
		try {
			const { error: apiError } = await emailOtpClient.signIn.emailOtp({
				email: email.trim(),
				otp: code.trim(),
				callbackURL: '/home'
			});
			if (apiError) {
				error = apiError.message || t('auth.otp.invalid');
				return;
			}
			await invalidateAll();
			await goto('/home');
		} catch (e) {
			console.error('Verify OTP error', e);
			error = t('auth.common.unexpectedError');
		} finally {
			isLoading = false;
		}
	}

	function backToEmail() {
		step = 'email';
		code = '';
		error = null;
		message = null;
	}
</script>

<dialog class="modal modal-open">
	<div class="modal-box">
		<form method="dialog">
			<button class="btn btn-sm btn-circle btn-ghost absolute top-2 right-2" onclick={onclose}
				>✕</button
			>
		</form>
		<h3 class="mb-2 text-lg font-bold">{t('auth.otp.title')}</h3>
		<p class="mb-4 text-sm opacity-80">{t('auth.otp.description')}</p>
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
		{#if step === 'email'}
			<form
				onsubmit={(e) => {
					e.preventDefault();
					sendCode();
				}}
			>
				<div class="form-control mb-4">
					<label class="label" for="email_otp">
						<span class="label-text">{t('auth.otp.emailLabel')}</span>
					</label>
					<input
						id="email_otp"
						name="email"
						type="email"
						class="input input-bordered w-full"
						bind:value={email}
						required
						disabled={isLoading}
					/>
				</div>
				{#if turnstileSiteKey}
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
				<div class="modal-action">
					<button
						type="submit"
						class="btn btn-primary w-full"
						disabled={isLoading || (!!turnstileSiteKey && !turnstileToken)}
					>
						{#if isLoading}<span class="loading loading-spinner"></span>{/if}
						{t('auth.otp.sendCode')}
					</button>
				</div>
			</form>
		{:else}
			<form
				onsubmit={(e) => {
					e.preventDefault();
					submitCode();
				}}
			>
				<div class="form-control mb-4">
					<label class="label" for="otp_code">
						<span class="label-text">{t('auth.otp.codeLabel')}</span>
					</label>
					<input
						id="otp_code"
						name="otp"
						type="text"
						inputmode="numeric"
						autocomplete="one-time-code"
						maxlength="6"
						class="input input-bordered w-full text-center text-2xl tracking-[0.4em]"
						bind:value={code}
						required
						disabled={isLoading}
					/>
				</div>
				{#if turnstileSiteKey}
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
				<div class="modal-action flex-col gap-2">
					<button type="submit" class="btn btn-primary w-full" disabled={isLoading}>
						{#if isLoading}<span class="loading loading-spinner"></span>{/if}
						{t('auth.otp.submit')}
					</button>
					<div class="flex w-full justify-between text-xs">
						<button type="button" class="link" onclick={backToEmail}>
							{t('auth.otp.back')}
						</button>
						<button
							type="button"
							class="link"
							disabled={isLoading || (!!turnstileSiteKey && !turnstileToken)}
							onclick={sendCode}
						>
							{t('auth.otp.resend')}
						</button>
					</div>
				</div>
			</form>
		{/if}
	</div>
	<form method="dialog" class="modal-backdrop">
		<button onclick={onclose}>close</button>
	</form>
</dialog>
