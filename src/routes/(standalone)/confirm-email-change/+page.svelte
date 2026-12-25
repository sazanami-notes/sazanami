<script lang="ts">
	import type { PageData, ActionData } from './$types';
	import { t } from '$lib/i18n/t.svelte';

	let { data }: { data: PageData & { form?: ActionData } } = $props();

	type ConfirmForm = { success?: string; error?: string; newEmail?: string };
	const form = $derived(data.form as ConfirmForm | null);
	const backHref = $derived(data.loggedIn ? '/settings/account' : '/login');
</script>

<svelte:head>
	<title>{t('settings.account.confirmEmailTitle')}</title>
</svelte:head>

<div class="container" style="max-width: 400px; margin: 2rem auto;">
	<div class="card bg-base-100 shadow-xl">
		<div class="card-body">
			<h2 class="card-title">{t('settings.account.confirmEmailHeading')}</h2>

			{#if form?.success}
				<div role="alert" class="alert alert-success mt-4">
					<span>{form.success}</span>
				</div>
				{#if form.newEmail}
					<p class="mt-3 text-sm break-all">
						<span class="font-normal">{t('settings.account.confirmEmailNewLabel')}</span>
						{form.newEmail}
					</p>
				{/if}
				<a class="btn btn-primary mt-4 w-full" href={backHref}>
					{data.loggedIn
						? t('settings.account.confirmEmailBackToSettings')
						: t('settings.account.confirmEmailGoLogin')}
				</a>
			{:else if data.wrongUser}
				<div role="alert" class="alert alert-error mt-4">
					<span>{t('settings.account.confirmEmailWrongUser')}</span>
				</div>
				<a class="btn btn-ghost mt-4" href={backHref}>
					{t('settings.account.confirmEmailGoLogin')}
				</a>
			{:else if !data.valid}
				<div role="alert" class="alert alert-error mt-4">
					<span>{t('settings.account.confirmEmailInvalid')}</span>
				</div>
				<a class="btn btn-ghost mt-4" href={backHref}>
					{data.loggedIn
						? t('settings.account.confirmEmailBackToSettings')
						: t('settings.account.confirmEmailGoLogin')}
				</a>
			{:else}
				{#if form?.error}
					<div role="alert" class="alert alert-error mt-4">
						<span>{form.error}</span>
					</div>
				{/if}
				<p class="mt-2 text-sm">{t('settings.account.confirmEmailBody')}</p>
				<p class="mt-2 break-all">{data.newEmail}</p>
				<form method="POST" action="?/confirm" class="mt-4 space-y-3">
					<input type="hidden" name="token" value={data.token} />
					<button type="submit" class="btn btn-primary w-full">
						{t('settings.account.confirmEmailSubmit')}
					</button>
				</form>
				<p class="text-base-content/70 mt-2 text-xs">
					{t('settings.account.confirmEmailNote')}
				</p>
			{/if}
		</div>
	</div>
</div>
