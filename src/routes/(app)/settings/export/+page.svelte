<script lang="ts">
	import { t } from '$lib/i18n/t.svelte';

	// エクスポート（Sazanami形式 / Obsidian形式）と Sazanami形式のインポート（復元）
	let importing = false;
	let exportError = '';
	type ImportResult = {
		imported: number;
		updated: number;
		skipped: number;
		failed: number;
		message?: string;
	};
	let result: ImportResult | null = null;
	let fileInput: HTMLInputElement | undefined;

	async function download(format: 'sazanami' | 'obsidian') {
		exportError = '';
		try {
			const res = await fetch(`/api/export?format=${format}`);
			if (!res.ok) {
				exportError = t('settingsTools.export.errStatus', { status: res.status });
				return;
			}
			const blob = await res.blob();
			const disposition = res.headers.get('content-disposition') ?? '';
			const match = /filename="([^"]+)"/.exec(disposition);
			const name = match?.[1] ?? `sazanami-${format}.${format === 'obsidian' ? 'zip' : 'json'}`;
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = name;
			document.body.appendChild(a);
			a.click();
			a.remove();
			URL.revokeObjectURL(url);
		} catch {
			exportError = t('settingsTools.export.errNetwork');
		}
	}

	async function importBackup() {
		const file = fileInput?.files?.[0];
		if (!file) return;
		importing = true;
		result = null;
		try {
			const text = await file.text();
			const res = await fetch('/api/import/sazanami', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: text
			});
			const data = (await res.json()) as {
				message?: string;
				imported?: number;
				updated?: number;
				skipped?: number;
				failed?: number;
			};
			if (!res.ok) {
				result = {
					imported: 0,
					updated: 0,
					skipped: 0,
					failed: 0,
					message: data.message ?? t('settingsTools.export.defaultFail')
				};
			} else {
				result = {
					imported: data.imported ?? 0,
					updated: data.updated ?? 0,
					skipped: data.skipped ?? 0,
					failed: data.failed ?? 0
				};
				if (fileInput) fileInput.value = '';
			}
		} catch {
			result = {
				imported: 0,
				updated: 0,
				skipped: 0,
				failed: 0,
				message: t('settingsTools.export.errImportNetwork')
			};
		} finally {
			importing = false;
		}
	}
</script>

<h1 class="mb-6 text-2xl font-bold">{t('settingsTools.export.title')}</h1>

<div class="space-y-10">
	<section class="bg-base-200 space-y-4 rounded-lg p-6">
		<h2 class="text-xl font-semibold">{t('settingsTools.export.sectionTitle')}</h2>

		<div class="space-y-3">
			<div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<div class="font-medium">{t('settingsTools.export.sazanamiFormat')}</div>
					<div class="text-base-content/70 text-sm">
						{t('settingsTools.export.sazanamiDesc')}
					</div>
				</div>
				<button
					type="button"
					class="btn btn-primary btn-sm shrink-0"
					on:click={() => download('sazanami')}
				>
					{t('settingsTools.export.download')}
				</button>
			</div>

			<div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<div class="font-medium">{t('settingsTools.export.obsidianFormat')}</div>
					<div class="text-base-content/70 text-sm">
						{t('settingsTools.export.obsidianDescPrefix')}
						<code>_attachments/</code>
						{t('settingsTools.export.obsidianDescSuffix')}
					</div>
				</div>
				<button
					type="button"
					class="btn btn-primary btn-sm shrink-0"
					on:click={() => download('obsidian')}
				>
					{t('settingsTools.export.download')}
				</button>
			</div>
		</div>

		{#if exportError}
			<div class="alert alert-error">
				<span>{exportError}</span>
			</div>
		{/if}
	</section>

	<section class="bg-base-200 space-y-4 rounded-lg p-6">
		<h2 class="text-xl font-semibold">{t('settingsTools.export.importTitle')}</h2>
		<p class="text-base-content/70 text-sm">
			{t('settingsTools.export.importDescLine1')}<br />
			{t('settingsTools.export.importDescLine2')}
		</p>

		<div class="flex flex-col gap-2 sm:flex-row sm:items-center">
			<input
				bind:this={fileInput}
				type="file"
				accept="application/json,.json"
				class="file-input file-input-bordered w-full sm:max-w-sm"
			/>
			<button
				type="button"
				class="btn btn-secondary btn-sm shrink-0"
				disabled={importing}
				on:click={importBackup}
			>
				{#if importing}
					<span class="loading loading-spinner loading-xs"></span>
				{/if}
				{t('settingsTools.export.importButton')}
			</button>
		</div>

		{#if result}
			<div class="alert {result.message ? 'alert-error' : 'alert-success'}">
				<span>
					{#if result.message}
						{result.message}
					{:else}
						{t('settingsTools.export.resultCounts', {
							imported: result.imported,
							updated: result.updated,
							skipped: result.skipped,
							failed: result.failed
						})}
					{/if}
				</span>
			</div>
		{/if}
	</section>
</div>
