<script lang="ts">
	import { sendVerificationEmail } from '$lib/auth-client';
	import { t } from '$lib/i18n/t.svelte';

	let {
		email,
		error = $bindable(null),
		message = $bindable(null)
	}: {
		email: string;
		error?: string | null;
		message?: string | null;
	} = $props();

	let isSending = $state(false);

	async function resend() {
		if (isSending || !email) return;
		isSending = true;
		error = null;

		try {
			const { error: resendError } = await sendVerificationEmail({
				email,
				callbackURL: '/home'
			});

			if (resendError) {
				console.error('Resend verification error:', resendError);
				error = resendError.message || t('auth.loginForm.resendFailed');
			} else {
				message = t('auth.loginForm.verificationResent');
			}
		} catch (e) {
			console.error('Resend verification unexpected error:', e);
			error = t('auth.loginForm.resendFailed');
		} finally {
			isSending = false;
		}
	}
</script>

<button type="button" class="btn btn-sm btn-outline mt-2" onclick={resend} disabled={isSending}>
	{#if isSending}<span class="loading loading-spinner loading-xs"></span>{/if}
	{t('auth.loginForm.resendVerification')}
</button>
