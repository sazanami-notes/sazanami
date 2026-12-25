<script lang="ts">
	import { emailPassword } from '$lib/auth-client';
	import { t } from '$lib/i18n/t.svelte';

	let {
		email = $bindable(''),
		error = $bindable(null),
		message = $bindable(null),
		isLoading = $bindable(false),
		onclose
	}: {
		email?: string;
		error?: string | null;
		message?: string | null;
		isLoading?: boolean;
		onclose?: () => void;
	} = $props();

	const forgotPassword = async () => {
		if (isLoading) return;
		if (!email) {
			error = t('auth.common.emailRequired');
			return;
		}

		isLoading = true;
		error = null;
		message = null;

		try {
			const { error: forgotError } = await emailPassword.requestPasswordReset({
				email,
				redirectTo: '/reset-password'
			});

			if (forgotError) {
				error = forgotError.message || t('auth.forgot.failed');
			} else {
				message = t('auth.forgot.sent');
				onclose?.();
			}
		} catch (e) {
			console.error('Forgot password error:', e);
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
		<h3 class="mb-4 text-lg font-bold">{t('auth.forgot.title')}</h3>
		{#if error}
			<div role="alert" class="alert alert-error mb-4">
				<span class="text-sm">{error}</span>
			</div>
		{/if}
		<form
			onsubmit={(e) => {
				e.preventDefault();
				forgotPassword();
			}}
		>
			<div class="form-control mb-6">
				<label class="label" for="email_forgot"
					><span class="label-text">{t('auth.forgot.emailLabel')}</span></label
				>
				<input
					id="email_forgot"
					name="email"
					type="email"
					class="input input-bordered w-full"
					bind:value={email}
					required
					disabled={isLoading}
				/>
			</div>
			<div class="modal-action">
				<button type="submit" class="btn btn-primary w-full" disabled={isLoading}>
					{#if isLoading}<span class="loading loading-spinner"></span>{/if}
					{t('auth.forgot.submit')}
				</button>
			</div>
		</form>
	</div>
	<form method="dialog" class="modal-backdrop">
		<button onclick={onclose}>close</button>
	</form>
</dialog>
