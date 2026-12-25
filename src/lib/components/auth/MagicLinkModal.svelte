<script lang="ts">
	import { authClient } from '$lib/auth-client';
	import { t } from '$lib/i18n/t.svelte';
	import { redeemInviteCode } from '$lib/utils/invite-client';
	import { verifyTurnstileTokenClient } from '$lib/utils/turnstile-client';
	import TurnstileWidget from './TurnstileWidget.svelte';

	let {
		mode = 'login',
		name = $bindable(''),
		email = $bindable(''),
		inviteCode = $bindable(''),
		inviteRequired = false,
		error = $bindable(null),
		message = $bindable(null),
		isLoading = $bindable(false),
		turnstileSiteKey = null,
		onclose
	}: {
		mode?: 'login' | 'register';
		name?: string;
		email?: string;
		inviteCode?: string;
		inviteRequired?: boolean;
		error?: string | null;
		message?: string | null;
		isLoading?: boolean;
		/** Turnstile 有効時のみ site key が入る（null = 無効・ウィジェット非表示） */
		turnstileSiteKey?: string | null;
		onclose?: () => void;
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
		turnstileToken = '';
		turnstileWidgetKey += 1;
		if (!passed) {
			error = t('auth.turnstile.failed');
			return false;
		}
		return true;
	}

	const signInWithMagicLink = async () => {
		if (isLoading) return;

		if (email === '') {
			error = t('auth.common.emailRequired');
			return;
		}

		if (mode === 'register' && name === '') {
			error = t('auth.magicLink.nameRequired');
			return;
		}

		if (mode === 'register' && inviteRequired && inviteCode.trim() === '') {
			error = t('auth.invite.codeRequired');
			return;
		}

		isLoading = true;
		error = null;
		message = null;

		try {
			if (mode === 'register' && inviteRequired) {
				const redeemed = await redeemInviteCode(inviteCode.trim());
				if (redeemed !== 'ok') {
					error = redeemed === 'invalid' ? t('auth.invite.invalid') : t('auth.invite.redeemFailed');
					return;
				}
			}
			if (!(await verifyHuman())) return;
			const { error: signInError } = await authClient.signIn.magicLink({
				email,
				name,
				callbackURL: '/home',
				errorCallbackURL: '/home'
			});

			if (signInError) {
				console.error('Signin error:', signInError);
				if ((signInError as { code?: string }).code === 'HUMAN_VERIFICATION_REQUIRED') {
					// ログインタブで未登録のメールに送ろうとした: 新規登録タブで認証してから
					error = t('auth.login.signupRequired');
				} else {
					error = signInError.message || t('auth.login.signInFailed');
				}
			} else {
				message = t('auth.magicLink.sent');
				onclose?.();
			}
		} catch (e) {
			console.error('Signin error', e);
			error = t('auth.common.unexpectedError');
		} finally {
			isLoading = false;
		}
	};
</script>

<dialog class="modal modal-open">
	<div class="modal-box">
		<form method="dialog">
			<button class="btn btn-sm btn-circle btn-ghost absolute top-2 right-2" onclick={onclose}
				>✕</button
			>
		</form>
		<h3 class="mb-4 text-lg font-bold">
			{mode === 'login' ? t('auth.login.magicLinkLogin') : t('auth.login.magicLinkRegister')}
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
		<form
			onsubmit={(e) => {
				e.preventDefault();
				signInWithMagicLink();
			}}
		>
			{#if mode === 'register'}
				<div class="form-control mb-4">
					<label class="label" for="name_ml"
						><span class="label-text">{t('auth.magicLink.nameLabel')}</span></label
					>
					<input
						id="name_ml"
						name="name"
						type="text"
						class="input input-bordered w-full"
						bind:value={name}
						required
						disabled={isLoading}
					/>
				</div>
				{#if inviteRequired}
					<div class="form-control mb-4">
						<label class="label" for="invite_code_ml"
							><span class="label-text">{t('auth.invite.codeLabel')}</span></label
						>
						<input
							id="invite_code_ml"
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
			<div class="form-control mb-6">
				<label class="label" for="email_ml"
					><span class="label-text">{t('auth.magicLink.emailLabel')}</span></label
				>
				<input
					id="email_ml"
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
					{mode === 'login' ? t('auth.magicLink.submitLogin') : t('auth.magicLink.submitRegister')}
				</button>
			</div>
		</form>
	</div>
	<form method="dialog" class="modal-backdrop">
		<button onclick={onclose}>close</button>
	</form>
</dialog>
