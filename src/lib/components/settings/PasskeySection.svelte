<script lang="ts">
	import type { Passkey } from '@better-auth/passkey';
	import { passkey } from '$lib/auth-client';
	import { t, currentLocale } from '$lib/i18n/t.svelte';
	import { onMount } from 'svelte';

	let isRegisteringPasskey = $state(false);
	let passkeyError: string | null = $state(null);
	let passkeyMessage: string | null = $state(null);
	let passkeys: Passkey[] = $state([]);
	let isLoadingPasskeys = $state(false);
	let deletingPasskeys: string[] = $state([]);

	async function loadPasskeys() {
		isLoadingPasskeys = true;
		passkeyError = null;
		try {
			const result = await passkey.listUserPasskeys();

			if (result && result.error) {
				passkeyError = result.error.message || t('settings.passkey.errLoadFailed');
				passkeys = [];
			} else if (result && result.data) {
				passkeys = result.data as Passkey[];
			}
		} catch (e: unknown) {
			console.error('Error loading passkeys:', e);
			passkeyError = t('settings.passkey.errLoadFailed');
		} finally {
			isLoadingPasskeys = false;
		}
	}

	async function registerPasskey() {
		if (isRegisteringPasskey) return;
		isRegisteringPasskey = true;
		passkeyError = null;
		passkeyMessage = null;

		try {
			const result = await passkey.addPasskey();

			if (result && result.error) {
				passkeyError = result.error.message || t('settings.passkey.errRegisterFailed');
			} else {
				passkeyMessage = t('settings.passkey.registered');
				await loadPasskeys();
			}
		} catch (e: unknown) {
			console.error('Passkey registration error:', e);
			passkeyError = t('settings.passkey.errRegisterUnexpected');
		} finally {
			isRegisteringPasskey = false;
		}
	}

	async function deletePasskey(id: string) {
		if (!confirm(t('settings.passkey.deleteConfirm'))) return;
		deletingPasskeys = [...deletingPasskeys, id];
		passkeyError = null;
		try {
			let result = await passkey.deletePasskey({ id });

			if (result && result.error) {
				passkeyError = result.error.message || t('settings.passkey.errDeleteFailed');
			} else {
				await loadPasskeys();
			}
		} catch (e: unknown) {
			console.error('Error deleting passkey:', e);
			passkeyError = t('settings.passkey.errDeleteUnexpected');
		} finally {
			deletingPasskeys = deletingPasskeys.filter((x) => x !== id);
		}
	}

	onMount(() => {
		loadPasskeys();
	});
</script>

<div class="mt-8">
	<h2 class="text-xl font-semibold">{t('settings.passkey.title')}</h2>
	<p class="mt-2 text-sm text-gray-600">
		{t('settings.passkey.description')}
	</p>

	{#if passkeyError}
		<div class="alert alert-error mt-4">
			<p>{passkeyError}</p>
		</div>
	{/if}

	{#if passkeyMessage}
		<div class="alert alert-success mt-4">
			<p>{passkeyMessage}</p>
		</div>
	{/if}

	<div class="mt-4">
		<button class="btn btn-primary" onclick={registerPasskey} disabled={isRegisteringPasskey}>
			{#if isRegisteringPasskey}
				{t('settings.passkey.registering')}
			{:else}
				{t('settings.passkey.register')}
			{/if}
		</button>
	</div>

	<div class="mt-4">
		{#if isLoadingPasskeys}
			<p class="text-muted text-sm">{t('settings.passkey.loading')}</p>
		{:else if passkeys.length === 0}
			<p class="text-muted text-sm">{t('settings.passkey.empty')}</p>
		{:else}
			<ul class="mt-2 space-y-2">
				{#each passkeys as pk (pk.id)}
					<li class="rounded border p-3">
						<div class="flex items-start justify-between">
							<div>
								<div><strong>{pk.name || pk.id}</strong></div>
								<div class="text-muted text-sm">{pk.deviceType}</div>
								<div class="text-muted text-sm">
									{t('settings.passkey.createdAt')}
									{pk.createdAt
										? new Date(Number(pk.createdAt)).toLocaleString(
												currentLocale() === 'en' ? 'en-US' : 'ja-JP'
											)
										: '—'}
								</div>
							</div>
							<div class="ml-4 flex items-center gap-2">
								<button
									class="btn btn-sm btn-ghost text-red-600"
									onclick={() => deletePasskey(pk.id)}
									disabled={deletingPasskeys.includes(pk.id)}
								>
									{#if deletingPasskeys.includes(pk.id)}
										{t('settings.passkey.deleting')}
									{:else}
										{t('settings.passkey.delete')}
									{/if}
								</button>
							</div>
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</div>
