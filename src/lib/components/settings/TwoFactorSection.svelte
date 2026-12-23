<script lang="ts">
	import { twoFactor } from '$lib/auth-client';
	import QrCode from '$lib/components/QrCode.svelte';
	import { t } from '$lib/i18n/t.svelte';

	let {
		twoFactorEnabled,
		invalidateAll
	}: {
		twoFactorEnabled: boolean | undefined;
		invalidateAll: () => Promise<void>;
	} = $props();

	let isEnabling2FA = $state(false);
	let totpURI: string | null = $state(null);
	let verificationCode = $state('');
	let backupCodes: string[] = $state([]);
	let passwordFor2FA = $state('');
	let isVerifying2FA = $state(false);
	let twoFactorError: string | null = $state(null);
	let twoFactorMessage: string | null = $state(null);

	async function startEnable2FA() {
		isEnabling2FA = true;
		twoFactorError = null;
		totpURI = null;
		backupCodes = [];
		passwordFor2FA = '';
	}

	async function getTotpUri() {
		if (!passwordFor2FA) {
			twoFactorError = t('settings.twoFactor.errPasswordRequired');
			return;
		}
		twoFactorError = null;
		try {
			const res = await twoFactor.enable({
				password: passwordFor2FA
			});
			if (res.data) {
				if (res.data.method === 'totp') {
					totpURI = res.data.totpURI;
					backupCodes = res.data.backupCodes || [];
				} else {
					twoFactorError = t('settings.twoFactor.errTotpUnavailable');
				}
			} else if (res.error) {
				twoFactorError = res.error.message ?? null;
			}
		} catch (e) {
			console.error('Failed to enable 2FA:', e);
			twoFactorError = t('settings.twoFactor.errStartFailed');
		}
	}

	async function verifyAndEnable() {
		if (!verificationCode) return;
		isVerifying2FA = true;
		twoFactorError = null;
		try {
			const res = await twoFactor.verifyTotp({
				code: verificationCode
			});
			if (res.data) {
				twoFactorMessage = t('settings.twoFactor.enabled');
				isEnabling2FA = false;
				passwordFor2FA = '';
				verificationCode = '';
				totpURI = null;
				await invalidateAll();
			} else if (res.error) {
				twoFactorError = res.error.message || t('settings.twoFactor.errInvalidCode');
			}
		} catch (e) {
			console.error('Verification failed:', e);
			twoFactorError = t('settings.twoFactor.errVerifyFailed');
		} finally {
			isVerifying2FA = false;
		}
	}

	async function disable2FA() {
		if (!confirm(t('settings.twoFactor.disableConfirm'))) return;
		const password = prompt(t('settings.twoFactor.disablePrompt'));
		if (!password) return;

		try {
			const res = await twoFactor.disable({ password });
			if (res.data) {
				twoFactorMessage = t('settings.twoFactor.disabled');
				await invalidateAll();
			} else {
				twoFactorError = res.error?.message || t('settings.twoFactor.errDisableFailed');
			}
		} catch (e) {
			console.error('Error disabling 2FA:', e);
			twoFactorError = t('settings.twoFactor.errGeneric');
		}
	}
</script>

<div class="mt-8">
	<h2 class="text-xl font-semibold">{t('settings.twoFactor.title')}</h2>
	<p class="mt-2 text-sm text-gray-600">
		{t('settings.twoFactor.description')}
	</p>

	{#if twoFactorMessage}
		<div class="alert alert-success mt-4">
			<p>{twoFactorMessage}</p>
		</div>
	{/if}

	{#if twoFactorError}
		<div class="alert alert-error mt-4">
			<p>{twoFactorError}</p>
		</div>
	{/if}

	<div class="mt-4">
		{#if twoFactorEnabled}
			<div class="flex items-center gap-4">
				<span class="badge badge-success p-3">{t('settings.twoFactor.statusEnabled')}</span>
				<button class="btn btn-error btn-outline btn-sm" onclick={disable2FA}
					>{t('settings.twoFactor.disable')}</button
				>
			</div>
		{:else if !isEnabling2FA}
			<button class="btn btn-primary" onclick={startEnable2FA}
				>{t('settings.twoFactor.setup')}</button
			>
		{:else}
			<div class="card bg-base-100 border p-4 shadow-sm">
				<h3 class="text-lg font-bold">{t('settings.twoFactor.setupTitle')}</h3>

				{#if !totpURI}
					<div class="mt-4">
						<p class="mb-2">{t('settings.twoFactor.enterPassword')}</p>
						<div class="flex gap-2">
							<input
								type="password"
								placeholder={t('settings.twoFactor.passwordPlaceholder')}
								class="input input-bordered w-full max-w-xs"
								bind:value={passwordFor2FA}
							/>
							<button class="btn btn-primary" onclick={getTotpUri}
								>{t('settings.twoFactor.next')}</button
							>
							<button class="btn btn-ghost" onclick={() => (isEnabling2FA = false)}
								>{t('settings.twoFactor.cancel')}</button
							>
						</div>
					</div>
				{:else}
					<div class="mt-4 space-y-4">
						<div class="flex flex-col items-center gap-4">
							<p>{t('settings.twoFactor.scanQr')}</p>
							<div class="rounded bg-white p-2">
								<QrCode value={totpURI} />
							</div>
						</div>

						<div class="divider"></div>

						<div>
							<p class="mb-2 font-bold">{t('settings.twoFactor.verifyTitle')}</p>
							<p class="mb-2 text-sm">{t('settings.twoFactor.verifyHint')}</p>
							<div class="flex gap-2">
								<input
									type="text"
									placeholder="123456"
									class="input input-bordered w-32"
									bind:value={verificationCode}
								/>
								<button class="btn btn-success" onclick={verifyAndEnable} disabled={isVerifying2FA}>
									{isVerifying2FA
										? t('settings.twoFactor.verifying')
										: t('settings.twoFactor.enable')}
								</button>
							</div>
						</div>

						{#if backupCodes.length > 0}
							<div class="collapse-arrow border-base-300 bg-base-100 rounded-box collapse border">
								<input type="checkbox" />
								<div class="collapse-title text-sm font-medium">
									{t('settings.twoFactor.backupCodesToggle')}
								</div>
								<div class="collapse-content">
									<pre class="bg-base-200 overflow-x-auto rounded p-2 text-xs">{backupCodes.join(
											'\n'
										)}</pre>
									<p class="text-error mt-2 text-xs">
										{t('settings.twoFactor.backupCodesWarning')}
									</p>
								</div>
							</div>
						{/if}

						<div class="text-right">
							<button class="btn btn-sm btn-ghost" onclick={() => (isEnabling2FA = false)}
								>{t('settings.twoFactor.cancel')}</button
							>
						</div>
					</div>
				{/if}
			</div>
		{/if}
	</div>
</div>
