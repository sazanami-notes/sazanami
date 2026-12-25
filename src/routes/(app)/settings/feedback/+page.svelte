<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/stores';
	import type { PageData } from './$types';
	import { intlLocale } from '$lib/i18n';
	import { t, currentLocale } from '$lib/i18n/t.svelte';

	let { data }: { data: PageData } = $props();

	const MAX_LENGTH = 4000;

	let bodyText = $state('');
	let submitting = $state(false);
	let errorMessage = $state<string | null>(null);
	let successMessage = $state<string | null>(null);

	const counterClass = $derived(
		bodyText.length > MAX_LENGTH ? 'text-error' : 'text-base-content/50'
	);
	const canSubmit = $derived(
		bodyText.trim().length > 0 && bodyText.length <= MAX_LENGTH && !submitting
	);

	const dateFormatter = $derived(
		new Intl.DateTimeFormat(intlLocale(currentLocale()), {
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			timeZone: 'Asia/Tokyo'
		})
	);

	function formatDateTime(value: Date | string): string {
		const date = value instanceof Date ? value : new Date(value);
		if (Number.isNaN(date.getTime())) return '—';
		return dateFormatter.format(date);
	}

	async function submitFeedback() {
		if (!canSubmit) return;
		submitting = true;
		errorMessage = null;
		successMessage = null;
		try {
			const response = await fetch('/api/feedback', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					body: bodyText,
					pageUrl: $page.url.pathname
				})
			});
			if (!response.ok) {
				if (response.status === 401) {
					errorMessage = t('settingsTools.feedback.errUnauthorized');
				} else if (response.status === 429) {
					errorMessage = t('settingsTools.feedback.errRateLimited');
				} else if (response.status === 400) {
					errorMessage = t('settingsTools.feedback.errInvalid');
				} else {
					errorMessage = t('settingsTools.feedback.errSendFailed');
				}
				return;
			}
			bodyText = '';
			successMessage = t('settingsTools.feedback.sent');
			invalidateAll().catch(() => {});
		} catch {
			errorMessage = t('settingsTools.feedback.errSendFailed');
		} finally {
			submitting = false;
		}
	}
</script>

<h1 class="text-2xl font-bold">{t('settingsTools.feedback.title')}</h1>
<p class="text-base-content/60 mt-2 text-sm">
	{t('settingsTools.feedback.description')}
</p>

{#if errorMessage}
	<div class="alert alert-error mt-4" role="alert">
		<span>{errorMessage}</span>
	</div>
{:else if successMessage}
	<div class="alert alert-success mt-4" role="status">
		<span>{successMessage}</span>
	</div>
{/if}

<div class="card bg-base-100 border-base-200/70 rounded-box mt-6 border shadow">
	<div class="card-body">
		<h2 class="card-title text-lg">{t('settingsTools.feedback.formTitle')}</h2>

		<form
			class="mt-2 space-y-3"
			onsubmit={(e) => {
				e.preventDefault();
				submitFeedback();
			}}
		>
			<div class="form-control">
				<label class="label" for="feedback-body">
					<span class="label-text">{t('settingsTools.feedback.bodyLabel')}</span>
				</label>
				<textarea
					id="feedback-body"
					name="body"
					class="textarea textarea-bordered min-h-40 w-full text-base leading-relaxed"
					placeholder={t('settingsTools.feedback.bodyPlaceholder')}
					maxlength={MAX_LENGTH}
					rows="6"
					bind:value={bodyText}
					aria-describedby="feedback-counter"
				></textarea>
				<div class="mt-1 flex items-center justify-between gap-2">
					<span id="feedback-counter" class="text-xs {counterClass}">
						{t('settingsTools.feedback.counter', {
							count: bodyText.length,
							max: MAX_LENGTH
						})}
					</span>
				</div>
			</div>

			<div>
				<button type="submit" class="btn btn-primary w-full sm:w-auto" disabled={!canSubmit}>
					{submitting ? t('settingsTools.feedback.submitting') : t('settingsTools.feedback.submit')}
				</button>
			</div>
		</form>
	</div>
</div>

<div class="card bg-base-100 border-base-200/70 rounded-box mt-8 border shadow">
	<div class="card-body">
		<h2 class="card-title text-lg">{t('settingsTools.feedback.historyTitle')}</h2>

		{#if data.history.length === 0}
			<p class="text-base-content/60 text-sm">{t('settingsTools.feedback.historyEmpty')}</p>
		{:else}
			<ul class="mt-2 space-y-3">
				{#each data.history as item (item.id)}
					<li class="border-base-200 rounded-box border p-3">
						<p class="text-sm break-words whitespace-pre-wrap">{item.body}</p>
						<p class="text-base-content/50 mt-2 text-xs">
							{formatDateTime(item.createdAt)}{#if item.pageUrl}
								· {t('settingsTools.feedback.historyPage', { page: item.pageUrl })}{/if}
						</p>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</div>
