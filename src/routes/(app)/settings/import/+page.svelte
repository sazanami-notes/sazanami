<script lang="ts">
	import JSZip from 'jszip';
	import { t } from '$lib/i18n/t.svelte';

	// --- エクスポート / Sazanami形式インポート（復元・移行） ---
	let restoring = $state(false);
	let exportError = $state('');
	type RestoreResult = {
		imported: number;
		updated: number;
		skipped: number;
		failed: number;
		message?: string;
	};
	let restoreResult = $state<RestoreResult | null>(null);
	let backupFileInput = $state<HTMLInputElement | undefined>();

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
		const file = backupFileInput?.files?.[0];
		if (!file) return;
		restoring = true;
		restoreResult = null;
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
				restoreResult = {
					imported: 0,
					updated: 0,
					skipped: 0,
					failed: 0,
					message: data.message ?? t('settingsTools.export.defaultFail')
				};
			} else {
				restoreResult = {
					imported: data.imported ?? 0,
					updated: data.updated ?? 0,
					skipped: data.skipped ?? 0,
					failed: data.failed ?? 0
				};
				if (backupFileInput) backupFileInput.value = '';
			}
		} catch {
			restoreResult = {
				imported: 0,
				updated: 0,
				skipped: 0,
				failed: 0,
				message: t('settingsTools.export.errImportNetwork')
			};
		} finally {
			restoring = false;
		}
	}

	// --- Obsidian インポート（.zip / .md） ---
	let selectedFiles = $state<File[]>([]);
	let isDragging = $state(false);
	let isLoading = $state(false);
	let result = $state<{
		importedCount: number;
		skippedCount: number;
		errors: string[];
	} | null>(null);
	let errorMessage = $state('');
	let progress = $state({ current: 0, total: 0 });

	let fileInputEl: HTMLInputElement;

	const hasAnyFiles = $derived(selectedFiles.length > 0);

	// 1リクエストあたりの処理数（Cloudflare Workersの制限対策）
	const BATCH_SIZE = 25;

	function addFiles(newFiles: FileList | File[]) {
		const arr = Array.from(newFiles);
		// 重複チェック（name + size で判定）
		const existing = new Set(selectedFiles.map((f) => `${f.name}:${f.size}`));
		const unique = arr.filter((f) => !existing.has(`${f.name}:${f.size}`));
		selectedFiles = [...selectedFiles, ...unique];
	}

	function onFileInputChange(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		if (input.files && input.files.length > 0) {
			addFiles(input.files);
		}
	}

	function onDragOver(e: DragEvent) {
		e.preventDefault();
		isDragging = true;
	}

	function onDragLeave(e: DragEvent) {
		const related = e.relatedTarget as Node | null;
		if (related && (e.currentTarget as HTMLElement).contains(related)) return;
		isDragging = false;
	}

	function onDrop(e: DragEvent) {
		e.preventDefault();
		isDragging = false;
		if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
			addFiles(e.dataTransfer.files);
		}
	}

	function removeFile(index: number) {
		selectedFiles = selectedFiles.filter((_, i) => i !== index);
	}

	function clearAll() {
		selectedFiles = [];
		result = null;
		errorMessage = '';
		progress = { current: 0, total: 0 };
		if (fileInputEl) fileInputEl.value = '';
	}

	/** 選択されたファイル（ZIP / md）からMarkdownファイルを集める（ZIPはブラウザ内で展開） */
	async function collectMarkdownFiles(files: File[]): Promise<{ name: string; content: string }[]> {
		const collected: { name: string; content: string }[] = [];

		for (const file of files) {
			const lower = file.name.toLowerCase();
			if (lower.endsWith('.zip')) {
				const zip = await JSZip.loadAsync(await file.arrayBuffer());
				const promises: Promise<void>[] = [];
				zip.forEach((path, entry) => {
					if (
						entry.dir ||
						path.startsWith('__MACOSX/') ||
						(path.split('/').pop() ?? '').startsWith('.') ||
						!path.toLowerCase().endsWith('.md')
					) {
						return;
					}
					const base = path.split('/').pop() ?? path;
					promises.push(
						entry.async('string').then((content) => {
							collected.push({ name: base, content });
						})
					);
				});
				await Promise.all(promises);
			} else if (lower.endsWith('.md')) {
				collected.push({ name: file.name, content: await file.text() });
			}
		}
		return collected;
	}

	async function handleImport() {
		if (!hasAnyFiles) {
			errorMessage = t('settingsTools.import.errSelectFiles');
			return;
		}

		isLoading = true;
		result = null;
		errorMessage = '';
		progress = { current: 0, total: 0 };

		try {
			// 1. ブラウザ内でZIPを展開してMarkdownを集める
			const mdFiles = await collectMarkdownFiles(selectedFiles);
			if (mdFiles.length === 0) {
				errorMessage = t('settingsTools.import.errNoMarkdown');
				return;
			}

			// 2. バッチに分けて順次送信（進捗表示つき）
			progress = { current: 0, total: mdFiles.length };
			let totalImported = 0;
			let totalSkipped = 0;
			const allErrors: string[] = [];

			for (let i = 0; i < mdFiles.length; i += BATCH_SIZE) {
				const batch = mdFiles.slice(i, i + BATCH_SIZE);
				const formData = new FormData();
				for (const f of batch) {
					formData.append('files', new File([f.content], f.name, { type: 'text/markdown' }));
				}

				const response = await fetch('/api/notes/import', {
					method: 'POST',
					body: formData
				});
				const data = (await response.json()) as {
					importedCount?: number;
					skippedCount?: number;
					errors?: string[];
					message?: string;
				};

				if (response.ok) {
					totalImported += data.importedCount ?? 0;
					totalSkipped += data.skippedCount ?? 0;
					allErrors.push(...(data.errors ?? []));
				} else {
					allErrors.push(
						t('settingsTools.import.batchFailed', {
							batch: Math.floor(i / BATCH_SIZE) + 1,
							message: data.message || t('settingsTools.import.unknownError')
						})
					);
				}

				progress = { current: Math.min(i + BATCH_SIZE, mdFiles.length), total: mdFiles.length };
			}

			result = {
				importedCount: totalImported,
				skippedCount: totalSkipped,
				errors: allErrors
			};
			selectedFiles = [];
			if (fileInputEl) fileInputEl.value = '';
		} catch (e) {
			errorMessage = t('settingsTools.import.errImportFailed');
			console.error('Import error:', e);
		} finally {
			isLoading = false;
		}
	}

	function formatFileSize(bytes: number): string {
		if (bytes < 1024) return `${bytes} B`;
		if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
		return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
	}

	function getFileIcon(file: File): string {
		if (file.name.toLowerCase().endsWith('.zip')) return '🗜️';
		if (file.name.toLowerCase().endsWith('.md')) return '📝';
		return '📄';
	}

	// --- Cosense インポート（プロジェクトエクスポートJSON） ---
	type ExternalImportResult = {
		imported: number;
		skipped: number;
		failed: number;
		csvCount?: number;
		errors?: string[];
		message?: string;
	};

	let cosenseFileInput = $state<HTMLInputElement | undefined>();
	let cosenseFile = $state<File | null>(null);
	let cosenseText = $state('');
	let cosenseLoading = $state(false);
	let cosenseResult = $state<ExternalImportResult | null>(null);

	function onCosenseFileChange(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		cosenseFile = input.files?.[0] ?? null;
	}

	async function importCosense() {
		const file = cosenseFile ?? cosenseFileInput?.files?.[0] ?? null;
		if (!file && !cosenseText.trim()) {
			cosenseResult = {
				imported: 0,
				skipped: 0,
				failed: 0,
				message: t('settingsTools.importCosense.errEmpty')
			};
			return;
		}
		cosenseLoading = true;
		cosenseResult = null;
		try {
			let text: string;
			if (file) {
				try {
					text = await file.text();
				} catch {
					cosenseResult = {
						imported: 0,
						skipped: 0,
						failed: 0,
						message: t('settingsTools.importCosense.errReadFailed')
					};
					return;
				}
			} else {
				text = cosenseText;
			}
			const res = await fetch('/api/import/cosense', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: text
			});
			const data = (await res.json().catch(() => ({}))) as {
				message?: string;
				imported?: number;
				skipped?: number;
				failed?: number;
				errors?: string[];
			};
			if (!res.ok) {
				cosenseResult = {
					imported: 0,
					skipped: 0,
					failed: 0,
					message: data.message ?? t('settingsTools.import.unknownError')
				};
			} else {
				cosenseResult = {
					imported: data.imported ?? 0,
					skipped: data.skipped ?? 0,
					failed: data.failed ?? 0,
					errors: data.errors ?? []
				};
				cosenseFile = null;
				cosenseText = '';
				if (cosenseFileInput) cosenseFileInput.value = '';
			}
		} catch {
			cosenseResult = {
				imported: 0,
				skipped: 0,
				failed: 0,
				message: t('settingsTools.import.errImportFailed')
			};
		} finally {
			cosenseLoading = false;
		}
	}

	// --- Notion インポート（Markdown & CSV ZIP） ---
	let notionFileInput = $state<HTMLInputElement | undefined>();
	let notionLoading = $state(false);
	let notionResult = $state<ExternalImportResult | null>(null);

	async function importNotion() {
		const file = notionFileInput?.files?.[0];
		if (!file) {
			notionResult = {
				imported: 0,
				skipped: 0,
				failed: 0,
				message: t('settingsTools.importNotion.errEmpty')
			};
			return;
		}
		notionLoading = true;
		notionResult = null;
		try {
			const formData = new FormData();
			formData.append('file', file);
			const res = await fetch('/api/import/notion', { method: 'POST', body: formData });
			const data = (await res.json().catch(() => ({}))) as {
				message?: string;
				imported?: number;
				skipped?: number;
				failed?: number;
				csvCount?: number;
				errors?: string[];
			};
			if (!res.ok) {
				notionResult = {
					imported: 0,
					skipped: 0,
					failed: 0,
					message: data.message ?? t('settingsTools.import.unknownError')
				};
			} else {
				notionResult = {
					imported: data.imported ?? 0,
					skipped: data.skipped ?? 0,
					failed: data.failed ?? 0,
					csvCount: data.csvCount ?? 0,
					errors: data.errors ?? []
				};
				if (notionFileInput) notionFileInput.value = '';
			}
		} catch {
			notionResult = {
				imported: 0,
				skipped: 0,
				failed: 0,
				message: t('settingsTools.import.errImportFailed')
			};
		} finally {
			notionLoading = false;
		}
	}
</script>

<div class="mx-auto max-w-2xl space-y-8">
	<h1 class="text-2xl font-bold">{t('settingsTools.importExport.title')}</h1>

	<!-- エクスポート -->
	<section class="space-y-4">
		<h2 class="text-xl font-bold">{t('settingsTools.export.sectionTitle')}</h2>

		<div class="bg-base-200 space-y-4 rounded-lg p-6">
			<div class="space-y-3">
				<div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
					<div>
						<div class="font-normal">{t('settingsTools.export.sazanamiFormat')}</div>
						<div class="text-base-content/70 text-sm">
							{t('settingsTools.export.sazanamiDesc')}
						</div>
					</div>
					<button
						type="button"
						class="btn btn-primary btn-sm shrink-0"
						onclick={() => download('sazanami')}
					>
						{t('settingsTools.export.download')}
					</button>
				</div>

				<div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
					<div>
						<div class="font-normal">{t('settingsTools.export.obsidianFormat')}</div>
						<div class="text-base-content/70 text-sm">
							{t('settingsTools.export.obsidianDescPrefix')}
							<code>_attachments/</code>
							{t('settingsTools.export.obsidianDescSuffix')}
						</div>
					</div>
					<button
						type="button"
						class="btn btn-primary btn-sm shrink-0"
						onclick={() => download('obsidian')}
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
		</div>
	</section>

	<!-- インポート -->
	<section class="space-y-4">
		<h2 class="text-xl font-bold">{t('settingsTools.importExport.importSection')}</h2>

		<!-- Sazanami形式インポート（復元・移行） -->
		<div class="bg-base-200 space-y-4 rounded-lg p-6">
			<h3 class="text-lg font-bold">{t('settingsTools.export.importTitle')}</h3>
			<p class="text-base-content/70 text-sm">
				{t('settingsTools.export.importDescLine1')}<br />
				{t('settingsTools.export.importDescLine2')}
			</p>

			<div class="flex flex-col gap-2 sm:flex-row sm:items-center">
				<input
					bind:this={backupFileInput}
					type="file"
					accept="application/json,.json"
					class="file-input file-input-bordered w-full sm:max-w-sm"
				/>
				<button
					type="button"
					class="btn btn-secondary btn-sm shrink-0"
					disabled={restoring}
					onclick={importBackup}
				>
					{#if restoring}
						<span class="loading loading-spinner loading-xs"></span>
					{/if}
					{t('settingsTools.export.importButton')}
				</button>
			</div>

			{#if restoreResult}
				<div class="alert {restoreResult.message ? 'alert-error' : 'alert-success'}">
					<span>
						{#if restoreResult.message}
							{restoreResult.message}
						{:else}
							{t('settingsTools.export.resultCounts', {
								imported: restoreResult.imported,
								updated: restoreResult.updated,
								skipped: restoreResult.skipped,
								failed: restoreResult.failed
							})}
						{/if}
					</span>
				</div>
			{/if}
		</div>

		<!-- Cosense形式インポート（プロジェクトエクスポートJSON） -->
		<div class="bg-base-200 space-y-4 rounded-lg p-6">
			<h3 class="text-lg font-bold">{t('settingsTools.importCosense.title')}</h3>
			<p class="text-base-content/70 text-sm">
				{t('settingsTools.importCosense.desc')}<br />
				{t('settingsTools.importCosense.detail')}
			</p>

			<div class="flex flex-col gap-2 sm:flex-row sm:items-center">
				<input
					bind:this={cosenseFileInput}
					type="file"
					accept="application/json,.json"
					class="file-input file-input-bordered w-full sm:max-w-sm"
					onchange={onCosenseFileChange}
					disabled={cosenseLoading}
				/>
				<button
					type="button"
					class="btn btn-secondary btn-sm shrink-0"
					disabled={cosenseLoading || (!cosenseFile && !cosenseText.trim())}
					onclick={importCosense}
				>
					{#if cosenseLoading}
						<span class="loading loading-spinner loading-xs"></span>
					{/if}
					{t('settingsTools.importCosense.button')}
				</button>
			</div>

			<label class="block space-y-1">
				<span class="text-base-content/70 text-xs"
					>{t('settingsTools.importCosense.pasteLabel')}</span
				>
				<textarea
					bind:value={cosenseText}
					class="textarea textarea-bordered w-full font-mono text-xs"
					rows="4"
					placeholder={t('settingsTools.importCosense.pastePlaceholder')}
					disabled={cosenseLoading}
					oninput={(e) => {
						if ((e.currentTarget as HTMLTextAreaElement).value.trim()) {
							cosenseFile = null;
							if (cosenseFileInput) cosenseFileInput.value = '';
						}
					}}
				></textarea>
			</label>

			{#if cosenseResult}
				<div class="alert {cosenseResult.message ? 'alert-error' : 'alert-success'}">
					<span>
						{#if cosenseResult.message}
							{cosenseResult.message}
						{:else}
							{t('settingsTools.importCosense.resultCounts', {
								imported: cosenseResult.imported,
								skipped: cosenseResult.skipped,
								failed: cosenseResult.failed
							})}
						{/if}
					</span>
				</div>
				{#if cosenseResult.errors && cosenseResult.errors.length > 0}
					<div class="alert alert-warning">
						<ul class="list-inside list-disc space-y-0.5 text-xs">
							{#each cosenseResult.errors.slice(0, 10) as err (err)}
								<li>{err}</li>
							{/each}
						</ul>
					</div>
				{/if}
			{/if}
		</div>

		<!-- Notion形式インポート（Markdown & CSV ZIP） -->
		<div class="bg-base-200 space-y-4 rounded-lg p-6">
			<h3 class="text-lg font-bold">{t('settingsTools.importNotion.title')}</h3>
			<p class="text-base-content/70 text-sm">
				{t('settingsTools.importNotion.desc')}<br />
				{t('settingsTools.importNotion.detail')}<br />
				{t('settingsTools.importNotion.csvNote')}
			</p>

			<div class="flex flex-col gap-2 sm:flex-row sm:items-center">
				<input
					bind:this={notionFileInput}
					type="file"
					accept=".zip,application/zip,application/x-zip-compressed"
					class="file-input file-input-bordered w-full sm:max-w-sm"
					disabled={notionLoading}
				/>
				<button
					type="button"
					class="btn btn-secondary btn-sm shrink-0"
					disabled={notionLoading}
					onclick={importNotion}
				>
					{#if notionLoading}
						<span class="loading loading-spinner loading-xs"></span>
					{/if}
					{t('settingsTools.importNotion.button')}
				</button>
			</div>

			{#if notionResult}
				<div class="alert {notionResult.message ? 'alert-error' : 'alert-success'}">
					<span>
						{#if notionResult.message}
							{notionResult.message}
						{:else}
							{t('settingsTools.importNotion.resultCounts', {
								imported: notionResult.imported,
								skipped: notionResult.skipped,
								failed: notionResult.failed
							})}
						{/if}
					</span>
				</div>
				{#if notionResult.csvCount && notionResult.csvCount > 0}
					<p class="text-base-content/60 text-xs">
						{t('settingsTools.importNotion.csvSkipped', { count: notionResult.csvCount })}
					</p>
				{/if}
				{#if notionResult.errors && notionResult.errors.length > 0}
					<div class="alert alert-warning">
						<ul class="list-inside list-disc space-y-0.5 text-xs">
							{#each notionResult.errors.slice(0, 10) as err (err)}
								<li>{err}</li>
							{/each}
						</ul>
					</div>
				{/if}
			{/if}
		</div>

		<!-- Obsidian形式インポート（.zip / .md） -->
		<div class="space-y-4">
			<div>
				<h3 class="text-lg font-bold">{t('settingsTools.import.title')}</h3>
				<p class="text-base-content/70 mt-1 text-sm">
					{t('settingsTools.import.descVault')}<br />
					{t('settingsTools.import.descFormats')}<br />
					{t('settingsTools.import.descFrontmatter')}<br />
					{t('settingsTools.import.intoBoxPrefix')}
					<span class="badge badge-sm badge-outline">BOX</span>{t(
						'settingsTools.import.intoBoxSuffix'
					)}
				</p>
			</div>

			<!-- インポート手順 -->
			<div class="collapse-arrow bg-base-200 rounded-box collapse">
				<input type="checkbox" />
				<div class="collapse-title">{t('settingsTools.import.howToTitle')}</div>
				<div class="collapse-content space-y-1 text-sm">
					<ol class="list-inside list-decimal space-y-1">
						<li>{t('settingsTools.import.step1')}</li>
						<li>{t('settingsTools.import.step2')}</li>
						<li>{t('settingsTools.import.step3')}</li>
					</ol>
					<p class="text-base-content/60 mt-2">
						{t('settingsTools.import.noteFolderStructure')}<br />
						{t('settingsTools.import.noteSameTitle')}<br />
						{t('settingsTools.import.noteLargeFiles')}
					</p>
				</div>
			</div>

			<!-- ドロップゾーン -->
			<div
				role="button"
				aria-label={t('settingsTools.import.dropzoneAria')}
				class="border-base-content/20 rounded-box flex min-h-40 cursor-pointer flex-col items-center justify-center gap-3 border-2 border-dashed p-8 transition-colors {isDragging
					? 'border-primary bg-primary/10'
					: 'hover:border-primary/50 hover:bg-base-200'}"
				ondragover={onDragOver}
				ondragleave={onDragLeave}
				ondrop={onDrop}
				onclick={() => fileInputEl?.click()}
				onkeydown={(e) => e.key === 'Enter' && fileInputEl?.click()}
				tabindex="0"
			>
				<div class="text-4xl">{isDragging ? '📂' : '📤'}</div>
				<div class="text-center">
					<p class="font-normal">{t('settingsTools.import.dropHere')}</p>
					<p class="text-base-content/60 text-sm">{t('settingsTools.import.orClick')}</p>
				</div>
				<div class="text-base-content/40 flex gap-2 text-xs">
					<span class="badge badge-xs badge-outline">.zip</span>
					<span class="badge badge-xs badge-outline">.md</span>
				</div>
			</div>

			<!-- 非表示のファイル入力 -->
			<input
				type="file"
				id="file-input"
				bind:this={fileInputEl}
				onchange={onFileInputChange}
				multiple
				accept=".zip,.md,text/markdown,application/zip,application/x-zip-compressed"
				class="hidden"
				disabled={isLoading}
			/>

			<!-- 選択済みファイル一覧 -->
			{#if hasAnyFiles}
				<div class="space-y-2">
					<div class="flex items-center justify-between">
						<h3 class="text-sm">
							{t('settingsTools.import.selectedFiles', { count: selectedFiles.length })}
						</h3>
						<button class="btn btn-ghost btn-xs" onclick={clearAll} disabled={isLoading}>
							{t('settingsTools.import.clear')}
						</button>
					</div>
					<ul class="bg-base-200 rounded-box divide-base-300 max-h-48 divide-y overflow-y-auto">
						{#each selectedFiles as file, i (file.name)}
							<li class="flex items-center gap-2 px-3 py-2 text-sm">
								<span>{getFileIcon(file)}</span>
								<span class="min-w-0 flex-1 truncate">{file.name}</span>
								<span class="text-base-content/50 shrink-0 text-xs"
									>{formatFileSize(file.size)}</span
								>
								<button
									class="btn btn-ghost btn-xs"
									onclick={() => removeFile(i)}
									disabled={isLoading}
									aria-label={t('settingsTools.import.removeAria')}
								>
									✕
								</button>
							</li>
						{/each}
					</ul>
				</div>
			{/if}

			<!-- インポートボタン -->
			<button
				class="btn btn-primary w-full"
				onclick={handleImport}
				disabled={isLoading || !hasAnyFiles}
			>
				{#if isLoading}
					<span class="loading loading-spinner loading-sm"></span>
					{t('settingsTools.import.importing')}
				{:else}
					{t('settingsTools.import.startButton')}
				{/if}
			</button>

			<!-- 進捗表示 -->
			{#if isLoading && progress.total > 0}
				<div class="space-y-1">
					<div class="text-base-content/60 flex justify-between text-xs">
						<span>{t('settingsTools.import.processing')}</span>
						<span
							>{t('settingsTools.import.progressCount', {
								current: progress.current,
								total: progress.total
							})}</span
						>
					</div>
					<progress
						class="progress progress-primary w-full"
						value={progress.current}
						max={progress.total}
					></progress>
				</div>
			{/if}

			<!-- エラーメッセージ -->
			{#if errorMessage}
				<div class="alert alert-error">
					<span>⚠️ {errorMessage}</span>
				</div>
			{/if}

			<!-- インポート結果 -->
			{#if result}
				<div class="rounded-box border-success space-y-3 border p-4">
					<h3 class="text-success flex items-center gap-2 font-bold">
						{t('settingsTools.import.resultTitle')}
					</h3>
					<div class="grid grid-cols-2 gap-3">
						<div class="bg-base-200 rounded-box p-3 text-center">
							<div class="text-2xl font-bold">{result.importedCount}</div>
							<div class="text-base-content/60 text-xs">
								{t('settingsTools.import.importedSuccess')}
							</div>
						</div>
						{#if result.skippedCount > 0}
							<div class="bg-base-200 rounded-box p-3 text-center">
								<div class="text-2xl font-bold">{result.skippedCount}</div>
								<div class="text-base-content/60 text-xs">{t('settingsTools.import.skipped')}</div>
							</div>
						{/if}
					</div>
					{#if result.errors.length > 0}
						<div class="alert alert-warning">
							<div class="w-full">
								<p class="text-sm">{t('settingsTools.import.someFailed')}</p>
								<ul class="mt-1 list-inside list-disc space-y-0.5 text-xs">
									{#each result.errors.slice(0, 10) as err (err)}
										<li>{err}</li>
									{/each}
									{#if result.errors.length > 10}
										<li>
											{t('settingsTools.import.moreErrors', { count: result.errors.length - 10 })}
										</li>
									{/if}
								</ul>
							</div>
						</div>
					{/if}
					<p class="text-base-content/60 text-sm">
						{t('settingsTools.import.resultBoxPrefix')}
						<a href="/home/box" class="link link-primary">BOX</a>{t(
							'settingsTools.import.resultBoxSuffix'
						)}
					</p>
				</div>
			{/if}
		</div>
	</section>
</div>
