<script lang="ts">
	import type { PageData, ActionData } from './$types';
	import { updateUser, linkSocial } from '$lib/auth-client';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { t } from '$lib/i18n/t.svelte';
	import PasskeySection from '$lib/components/settings/PasskeySection.svelte';
	import TwoFactorSection from '$lib/components/settings/TwoFactorSection.svelte';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	type AccountForm = { message?: string; emailChangeSuccess?: string; emailChangeError?: string };
	const accountForm = $derived(form as AccountForm | null);

	// User Name Update Logic
	let isEditingName = $state(false);
	let newName = $state((() => data.user.name)());
	let isUpdatingName = $state(false);

	async function updateName() {
		if (!newName || newName === data.user.name) {
			isEditingName = false;
			return;
		}

		isUpdatingName = true;
		try {
			await updateUser({ name: newName });
			await invalidateAll(); // Refresh data to show new name
			isEditingName = false;
		} catch (e) {
			console.error('Failed to update name:', e);
			alert(t('settings.account.nameUpdateFailed'));
		} finally {
			isUpdatingName = false;
		}
	}

	// Social Link Logic
	let isLinkingGoogle = $state(false);
	let googleLinked = $derived(data.accounts?.some((a) => a.providerId === 'google'));

	async function linkGoogle() {
		isLinkingGoogle = true;
		try {
			await linkSocial({ provider: 'google', callbackURL: '/settings/account' });
		} catch (e) {
			console.error('Failed to link Google:', e);
			alert(t('settings.account.googleLinkFailed'));
			isLinkingGoogle = false;
		}
	}

	// Delete All Notes Logic
	let deleteAllModalOpen = $state(false);
	let deleteAllConfirmChecked = $state(false);
	let deleteAllConfirmInput = $state('');
	let isDeletingAllNotes = $state(false);
	let deleteAllError = $state('');
	let deleteAllSuccess = $state('');
	// 削除成功後は再読込を待たずに件数を 0 にする（null の間はサーバーの件数を使う）
	let deletedAllCount = $state<number | null>(null);
	const noteCount = $derived(deletedAllCount ?? data.noteCount);
	const DELETE_ALL_CONFIRM_TEXT = 'DELETE';

	function openDeleteAllModal() {
		deleteAllConfirmChecked = false;
		deleteAllConfirmInput = '';
		deleteAllError = '';
		deleteAllModalOpen = true;
	}

	async function deleteAllNotes() {
		if (
			!deleteAllConfirmChecked ||
			deleteAllConfirmInput.trim() !== DELETE_ALL_CONFIRM_TEXT ||
			isDeletingAllNotes
		) {
			return;
		}
		isDeletingAllNotes = true;
		deleteAllError = '';
		deleteAllSuccess = '';
		try {
			const res = await fetch('/api/notes/delete-all', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ confirm: true, confirmText: DELETE_ALL_CONFIRM_TEXT })
			});
			const result = (await res.json().catch(() => null)) as {
				ok?: boolean;
				deletedNotes?: number;
			} | null;
			if (!res.ok || !result?.ok) {
				throw new Error(`Delete all notes failed: ${res.status}`);
			}
			const deleted = result.deletedNotes ?? noteCount;
			deletedAllCount = 0;
			deleteAllModalOpen = false;
			deleteAllSuccess = t('settings.account.deleteAllNotesSuccess', { count: deleted });
			isDeletingAllNotes = false;
			invalidateAll().catch(() => {});
		} catch (e) {
			console.error('Failed to delete all notes:', e);
			deleteAllError = t('settings.account.deleteAllNotesFailed');
			isDeletingAllNotes = false;
		}
	}

	// Account Deletion Logic
	let deleteModalOpen = $state(false);
	let deleteConfirmChecked = $state(false);
	let isDeletingAccount = $state(false);
	let deleteError = $state('');

	function openDeleteModal() {
		deleteConfirmChecked = false;
		deleteError = '';
		deleteModalOpen = true;
	}

	async function deleteAccount() {
		if (!deleteConfirmChecked || isDeletingAccount) return;
		isDeletingAccount = true;
		deleteError = '';
		try {
			const res = await fetch('/api/account', {
				method: 'DELETE',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ confirm: true })
			});
			if (!res.ok) {
				throw new Error(`Account deletion failed: ${res.status}`);
			}
			// セッションCookieはサーバー側で消去済み。状態を完全に破棄するためハード遷移する
			window.location.assign('/');
		} catch (e) {
			console.error('Failed to delete account:', e);
			deleteError = t('settings.account.deleteAccountFailed');
			isDeletingAccount = false;
		}
	}
</script>

<h1 class="mb-6 text-2xl font-bold">{t('settings.account.title')}</h1>

<div class="mt-4">
	<h2 class="text-xl font-bold">{t('settings.account.userInfo')}</h2>
	<div class="mt-2 space-y-2">
		<p><strong>{t('settings.account.userId')}</strong> {data.user.id}</p>

		<div class="flex items-center gap-2">
			<strong>{t('settings.account.userName')}</strong>
			{#if isEditingName}
				<input
					type="text"
					bind:value={newName}
					class="input input-bordered input-sm"
					disabled={isUpdatingName}
				/>
				<button class="btn btn-sm btn-primary" onclick={updateName} disabled={isUpdatingName}>
					{isUpdatingName ? t('settings.account.saving') : t('settings.account.save')}
				</button>
				<button
					class="btn btn-sm btn-ghost"
					onclick={() => {
						isEditingName = false;
						newName = data.user.name;
					}}
					disabled={isUpdatingName}
				>
					{t('settings.account.cancel')}
				</button>
			{:else}
				<span>{data.user.name}</span>
				<button
					class="btn btn-sm btn-ghost"
					onclick={() => {
						isEditingName = true;
						newName = data.user.name;
					}}
				>
					{t('settings.account.change')}
				</button>
			{/if}
		</div>

		<p><strong>{t('settings.account.email')}</strong> {data.user.email}</p>
	</div>
</div>

<div class="mt-8">
	<h2 class="text-xl font-bold">{t('settings.account.emailChangeSection')}</h2>
	<div class="mt-4 rounded-lg border p-4">
		<p class="text-sm">
			<span class="font-normal">{t('settings.account.currentEmail')}</span>
			<span class="break-all">{data.user.email}</span>
		</p>
		<p class="text-base-content/70 mt-2 text-sm">
			{t('settings.account.emailChangeDescription')}
		</p>

		{#if accountForm?.emailChangeSuccess}
			<div role="alert" class="alert alert-success mt-4">
				<span>{accountForm.emailChangeSuccess}</span>
			</div>
		{/if}
		{#if accountForm?.emailChangeError}
			<div role="alert" class="alert alert-error mt-4">
				<span>{accountForm.emailChangeError}</span>
			</div>
		{/if}

		<form method="POST" action="?/changeEmail" class="mt-4 space-y-4">
			<div>
				<label for="newEmail" class="block text-sm">
					{t('settings.account.newEmail')}
				</label>
				<input
					type="email"
					id="newEmail"
					name="newEmail"
					autocomplete="email"
					class="input input-bordered mt-1 w-full"
					placeholder={t('settings.account.newEmailPlaceholder')}
					required
				/>
			</div>
			{#if data.hasPassword}
				<div>
					<label for="emailChangeCurrentPassword" class="block text-sm">
						{t('settings.account.currentPassword')}
					</label>
					<p class="text-base-content/70 mt-1 text-xs">
						{t('settings.account.emailChangePasswordHint')}
					</p>
					<input
						type="password"
						id="emailChangeCurrentPassword"
						name="currentPassword"
						autocomplete="current-password"
						class="input input-bordered mt-1 w-full"
						required
					/>
				</div>
			{:else}
				<p class="text-base-content/70 text-xs">
					{t('settings.account.emailChangeNoPasswordHint')}
				</p>
			{/if}
			<button type="submit" class="btn btn-primary btn-sm">
				{t('settings.account.emailChangeSubmit')}
			</button>
		</form>
	</div>
</div>

<div class="mt-8">
	<h2 class="text-xl font-bold">{t('settings.account.socialLinks')}</h2>
	<div class="mt-4">
		<div class="flex items-center justify-between rounded-lg border p-4">
			<div class="flex items-center gap-3">
				<span class="font-normal">Google</span>
				{#if googleLinked}
					<span class="badge badge-success">{t('settings.account.linked')}</span>
				{:else}
					<span class="badge badge-ghost">{t('settings.account.notLinked')}</span>
				{/if}
			</div>

			<div>
				{#if googleLinked}
					<form method="POST" action="?/unlinkAccount">
						<input type="hidden" name="providerId" value="google" />
						<button
							class="btn btn-sm btn-error btn-outline"
							onclick={(e) => {
								if (!confirm(t('settings.account.unlinkConfirm'))) {
									e.preventDefault();
								}
							}}>{t('settings.account.unlink')}</button
						>
					</form>
				{:else}
					<button class="btn btn-sm btn-primary" onclick={linkGoogle} disabled={isLinkingGoogle}>
						{isLinkingGoogle ? t('settings.account.linking') : t('settings.account.link')}
					</button>
				{/if}
			</div>
		</div>
	</div>
</div>

<TwoFactorSection
	twoFactorEnabled={(data.user as { twoFactorEnabled?: boolean }).twoFactorEnabled}
	{invalidateAll}
/>

<PasskeySection />

<div class="mt-8">
	<h2 class="text-xl font-bold">{t('settings.account.apiTokensTitle')}</h2>
	<div class="mt-4">
		<div class="flex items-center justify-between rounded-lg border p-4">
			<div>
				<span class="font-normal">{t('settings.account.apiTokensHeading')}</span>
				<p class="mt-1 text-sm text-gray-600">
					{t('settings.account.apiTokensDescription')}
				</p>
			</div>
			<a href="/settings/tokens" class="btn btn-sm btn-outline shrink-0"
				>{t('settings.account.manageTokens')}</a
			>
		</div>
	</div>
</div>

<div class="mt-8">
	<h2 class="text-xl font-bold">{t('settings.account.passwordSection')}</h2>

	{#if accountForm?.message}
		<div role="alert" class="alert alert-info mt-4">
			<p>{accountForm.message}</p>
		</div>
	{/if}

	<div class="mt-4">
		<div class="flex items-center gap-4">
			<span class="font-normal">{t('settings.account.status')}</span>
			{#if data.hasPassword}
				<span class="badge badge-success">{t('settings.account.passwordSet')}</span>
			{:else}
				<span class="badge badge-ghost">{t('settings.account.passwordNotSet')}</span>
			{/if}
		</div>

		<div class="mt-4">
			{#if data.hasPassword}
				<div class="collapse-arrow bg-base-200 collapse">
					<input type="checkbox" />
					<div class="collapse-title text-sm">
						{t('settings.account.changePasswordToggle')}
					</div>
					<div class="collapse-content">
						<form method="POST" action="?/changePassword" class="space-y-4">
							<div>
								<label for="currentPassword" class="block text-sm"
									>{t('settings.account.currentPassword')}</label
								>
								<input
									type="password"
									id="currentPassword"
									name="currentPassword"
									class="input input-bordered mt-1 w-full"
									required
								/>
							</div>
							<div>
								<label for="newPassword" class="block text-sm"
									>{t('settings.account.newPassword')}</label
								>
								<input
									type="password"
									id="newPassword"
									name="newPassword"
									class="input input-bordered mt-1 w-full"
									required
								/>
							</div>
							<div>
								<label for="confirmPassword" class="block text-sm"
									>{t('settings.account.confirmPassword')}</label
								>
								<input
									type="password"
									id="confirmPassword"
									name="confirmPassword"
									class="input input-bordered mt-1 w-full"
									required
								/>
							</div>
							<button type="submit" class="btn btn-primary"
								>{t('settings.account.changePasswordSubmit')}</button
							>
						</form>

						<div class="divider">{t('settings.account.or')}</div>

						<form method="POST" action="?/resetPasswordDirect" use:enhance>
							<p class="mb-2 text-sm">
								{t('settings.account.forgotPasswordHint')}
							</p>
							<button type="submit" class="btn btn-outline btn-sm"
								>{t('settings.account.resetPassword')}</button
							>
						</form>
					</div>
				</div>
			{:else}
				<form method="POST" action="?/resetPasswordDirect" use:enhance>
					<p class="mb-4 text-sm text-gray-600">
						{t('settings.account.noPasswordPrefix')}<br />
						{t('settings.account.noPasswordSuffix')}
					</p>
					<button type="submit" class="btn btn-primary">{t('settings.account.setPassword')}</button>
				</form>
			{/if}
		</div>
	</div>
</div>

<div class="mt-8">
	<h2 class="text-xl font-bold">{t('settings.account.deleteAllNotesSection')}</h2>
	<div class="border-error/40 mt-4 rounded-lg border p-4">
		<p class="text-sm">{t('settings.account.deleteAllNotesDescription')}</p>
		<p class="mt-2 text-sm font-bold">
			{t('settings.account.deleteAllNotesCount', { count: noteCount })}
		</p>
		{#if noteCount === 0}
			<p class="text-base-content/70 mt-1 text-sm">
				{t('settings.account.deleteAllNotesEmpty')}
			</p>
		{/if}
		{#if deleteAllSuccess}
			<div role="alert" class="alert alert-success mt-4">
				<span>{deleteAllSuccess}</span>
			</div>
		{/if}
		<button
			class="btn btn-error btn-outline btn-sm mt-4"
			onclick={openDeleteAllModal}
			disabled={noteCount === 0}
		>
			{t('settings.account.deleteAllNotesButton')}
		</button>
	</div>
</div>

{#if deleteAllModalOpen}
	<div class="modal modal-open z-50">
		<div class="modal-box">
			<h3 class="text-lg font-bold">{t('settings.account.deleteAllNotesModalTitle')}</h3>
			<p class="py-4 text-sm">{t('settings.account.deleteAllNotesDescription')}</p>
			<p class="text-sm font-bold">
				{t('settings.account.deleteAllNotesCount', { count: noteCount })}
			</p>
			<label class="mt-3 flex cursor-pointer items-start gap-2 text-sm">
				<input
					type="checkbox"
					class="checkbox checkbox-error checkbox-sm mt-0.5"
					bind:checked={deleteAllConfirmChecked}
					disabled={isDeletingAllNotes}
				/>
				<span>{t('settings.account.deleteAllNotesConfirmCheckbox')}</span>
			</label>
			<label for="deleteAllConfirmText" class="mt-3 block text-sm">
				{t('settings.account.deleteAllNotesTypePrompt')}
			</label>
			<input
				id="deleteAllConfirmText"
				type="text"
				class="input input-bordered input-sm mt-1 w-full"
				placeholder={DELETE_ALL_CONFIRM_TEXT}
				bind:value={deleteAllConfirmInput}
				disabled={isDeletingAllNotes}
				autocomplete="off"
			/>
			{#if deleteAllError}
				<p class="text-error mt-3 text-sm">{deleteAllError}</p>
			{/if}
			<div class="modal-action">
				<button
					class="btn btn-ghost btn-sm"
					onclick={() => (deleteAllModalOpen = false)}
					disabled={isDeletingAllNotes}
				>
					{t('settings.account.deleteAllNotesCancel')}
				</button>
				<button
					class="btn btn-error btn-sm"
					onclick={deleteAllNotes}
					disabled={!deleteAllConfirmChecked ||
						deleteAllConfirmInput.trim() !== DELETE_ALL_CONFIRM_TEXT ||
						isDeletingAllNotes}
				>
					{#if isDeletingAllNotes}
						<span class="loading loading-spinner loading-xs"></span>
					{/if}
					{isDeletingAllNotes
						? t('settings.account.deleteAllNotesDeleting')
						: t('settings.account.deleteAllNotesConfirm')}
				</button>
			</div>
		</div>
		<div
			class="modal-backdrop"
			role="none"
			onclick={() => {
				if (!isDeletingAllNotes) deleteAllModalOpen = false;
			}}
		></div>
	</div>
{/if}

<div class="mt-8">
	<h2 class="text-error text-xl font-bold">{t('settings.account.deleteAccountSection')}</h2>
	<div class="border-error/40 mt-4 rounded-lg border p-4">
		<p class="text-sm">{t('settings.account.deleteAccountDescription')}</p>
		<button class="btn btn-error btn-outline btn-sm mt-4" onclick={openDeleteModal}>
			{t('settings.account.deleteAccountButton')}
		</button>
	</div>
</div>

{#if deleteModalOpen}
	<div class="modal modal-open z-50">
		<div class="modal-box">
			<h3 class="text-lg font-bold">{t('settings.account.deleteAccountModalTitle')}</h3>
			<p class="py-4 text-sm">{t('settings.account.deleteAccountDescription')}</p>
			<label class="flex cursor-pointer items-start gap-2 text-sm">
				<input
					type="checkbox"
					class="checkbox checkbox-error checkbox-sm mt-0.5"
					bind:checked={deleteConfirmChecked}
					disabled={isDeletingAccount}
				/>
				<span>{t('settings.account.deleteAccountConfirmCheckbox')}</span>
			</label>
			{#if deleteError}
				<p class="text-error mt-3 text-sm">{deleteError}</p>
			{/if}
			<div class="modal-action">
				<button
					class="btn btn-ghost btn-sm"
					onclick={() => (deleteModalOpen = false)}
					disabled={isDeletingAccount}
				>
					{t('settings.account.deleteAccountCancel')}
				</button>
				<button
					class="btn btn-error btn-sm"
					onclick={deleteAccount}
					disabled={!deleteConfirmChecked || isDeletingAccount}
				>
					{#if isDeletingAccount}
						<span class="loading loading-spinner loading-xs"></span>
					{/if}
					{isDeletingAccount
						? t('settings.account.deleteAccountDeleting')
						: t('settings.account.deleteAccountConfirm')}
				</button>
			</div>
		</div>
		<div
			class="modal-backdrop"
			role="none"
			onclick={() => {
				if (!isDeletingAccount) deleteModalOpen = false;
			}}
		></div>
	</div>
{/if}
