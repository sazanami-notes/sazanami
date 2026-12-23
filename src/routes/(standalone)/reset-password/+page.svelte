<script lang="ts">
	import { emailPassword } from '$lib/auth-client';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { t } from '$lib/i18n/t.svelte';

	let password = $state('');
	let confirmPassword = $state('');
	let error: string | null = $state(null);
	let message: string | null = $state(null);
	let isLoading = $state(false);

	const token = page.url.searchParams.get('token');

	async function handleSubmit(event: Event) {
		event.preventDefault();
		if (isLoading) return;

		if (password !== confirmPassword) {
			error = t('auth.reset.passwordMismatch');
			return;
		}

		if (!token) {
			error = t('auth.reset.invalidToken');
			return;
		}

		isLoading = true;
		error = null;
		message = null;

		try {
			const { error: resetError } = await emailPassword.resetPassword({
				newPassword: password,
				token
			});

			if (resetError) {
				error = resetError.message || t('auth.reset.failed');
			} else {
				message = t('auth.reset.success');
				setTimeout(() => {
					goto('/login');
				}, 5000);
			}
		} catch (e) {
			console.error('Reset password error:', e);
			error = t('auth.common.unexpectedError');
		} finally {
			isLoading = false;
		}
	}
</script>

<svelte:head>
	<title>{t('auth.reset.title')}</title>
</svelte:head>

<div class="container" style="max-width: 400px; margin: 2rem auto;">
	<div class="card bg-base-100 shadow-xl">
		<div class="card-body">
			<h2 class="card-title">{t('auth.reset.heading')}</h2>

			{#if error}
				<div role="alert" class="alert alert-error mt-4 mb-4">
					<span>{error}</span>
				</div>
			{/if}

			{#if message}
				<div role="alert" class="alert alert-success mt-4 mb-4">
					<span>{message}</span>
				</div>
			{:else if !token}
				<div role="alert" class="alert alert-error mt-4 mb-4">
					<span>{t('auth.reset.invalidAccess')}</span>
				</div>
			{:else}
				<form onsubmit={handleSubmit} class="mt-4 space-y-4">
					<div class="form-control">
						<label class="label" for="password">
							<span class="label-text">{t('auth.reset.newPassword')}</span>
						</label>
						<input
							id="password"
							type="password"
							class="input input-bordered"
							bind:value={password}
							required
							disabled={isLoading}
						/>
					</div>

					<div class="form-control">
						<label class="label" for="confirmPassword">
							<span class="label-text">{t('auth.reset.confirmPassword')}</span>
						</label>
						<input
							id="confirmPassword"
							type="password"
							class="input input-bordered"
							bind:value={confirmPassword}
							required
							disabled={isLoading}
						/>
					</div>

					<div class="card-actions mt-6">
						<button type="submit" class="btn btn-primary w-full" disabled={isLoading}>
							{#if isLoading}<span class="loading loading-spinner"></span>{/if}
							{t('auth.reset.submit')}
						</button>
					</div>
				</form>
			{/if}
		</div>
	</div>
</div>
