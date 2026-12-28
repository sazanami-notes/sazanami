<script lang="ts">
	import type { PageData } from './$types';
	import { invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import {
		readImageQuality,
		saveImageQuality,
		toAvifOrOriginal,
		type ImageQuality
	} from '$lib/utils/image-convert';
	import { intlLocale } from '$lib/i18n';
	import { t, currentLocale } from '$lib/i18n/t.svelte';

	let { data }: { data: PageData } = $props();

	let attachments = $derived(data.attachments);
	let usage = $derived(data.usage);
	let copiedId = $state<string | null>(null);
	let deletingId = $state<string | null>(null);
	let confirmDeleteId = $state<string | null>(null);

	// 画像の圧縮設定（localStorage。SSRでは読まない）
	let imageQuality = $state<ImageQuality>('standard');
	onMount(() => {
		imageQuality = readImageQuality();
	});

	function handleQualityChange() {
		saveImageQuality(imageQuality);
	}

	// 使用量バー（上限未設定なら0%）
	let usagePercent = $derived(
		usage.limitBytes && usage.limitBytes > 0
			? Math.min(100, Math.round((usage.usedBytes / usage.limitBytes) * 100))
			: 0
	);
	let usageBarClass = $derived(
		usagePercent >= 90
			? 'progress-error'
			: usagePercent >= 70
				? 'progress-warning'
				: 'progress-primary'
	);

	// ファイルサイズを人間が読みやすい形式に変換
	function formatFileSize(bytes: number): string {
		if (bytes < 1024) return `${bytes} B`;
		if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
		return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
	}

	function formatDate(date: Date | string | number | null): string {
		if (!date) return '';
		const d = new Date(date);
		return d.toLocaleDateString(intlLocale(currentLocale()), {
			year: 'numeric',
			month: 'short',
			day: 'numeric',
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	// 添付の filePath は環境によって "/uploads/x" や "uploads/x" 形式になるため、
	// 先頭スラッシュを補って絶対パス/URLに揃える
	function publicAttachmentUrl(filePath: string): string {
		if (filePath.startsWith('http')) return filePath;
		return `/${filePath.replace(/^\/+/, '')}`;
	}
	// URLをクリップボードにコピー
	async function copyUrl(attachment: (typeof attachments)[number]) {
		const url = `${location.origin}${publicAttachmentUrl(attachment.filePath)}`;
		await navigator.clipboard.writeText(url);
		copiedId = attachment.id;
		setTimeout(() => {
			copiedId = null;
		}, 2000);
	}

	// Markdown 形式でURLをコピー
	async function copyMarkdown(attachment: (typeof attachments)[number]) {
		const url = `${location.origin}${publicAttachmentUrl(attachment.filePath)}`;
		const md = `![${attachment.fileName}](${url})`;
		await navigator.clipboard.writeText(md);
		copiedId = attachment.id + '_md';
		setTimeout(() => {
			copiedId = null;
		}, 2000);
	}

	// 削除
	async function deleteAttachment(id: string) {
		deletingId = id;
		try {
			const res = await fetch(`/api/attachments?id=${encodeURIComponent(id)}`, {
				method: 'DELETE'
			});
			if (res.ok) {
				confirmDeleteId = null;
				await invalidateAll();
			} else {
				alert(t('browse.media.deleteFailed'));
			}
		} finally {
			deletingId = null;
		}
	}

	// ドラッグ & ドロップ / ファイル選択でのアップロード
	let isDragging = $state(false);
	let isUploading = $state(false);
	let uploadProgress = $state(0);
	let fileInputEl: HTMLInputElement;

	async function uploadFiles(files: FileList | File[]) {
		const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
		if (imageFiles.length === 0) {
			alert(t('browse.media.imagesOnly'));
			return;
		}

		isUploading = true;
		let uploaded = 0;

		for (const file of imageFiles) {
			if (file.size > 10 * 1024 * 1024) {
				alert(t('browse.media.tooLarge', { name: file.name }));
				continue;
			}
			// 設定に応じてAVIF変換（失敗・増加時は元ファイルのまま）
			const uploadFile = await toAvifOrOriginal(file);
			if (uploadFile.size > 10 * 1024 * 1024) {
				alert(t('browse.media.tooLarge', { name: file.name }));
				continue;
			}
			const fd = new FormData();
			fd.append('file', uploadFile);

			await new Promise<void>((resolve) => {
				const xhr = new XMLHttpRequest();
				xhr.open('POST', '/api/attachments');
				xhr.upload.onprogress = (e) => {
					if (e.lengthComputable) {
						uploadProgress = Math.round((e.loaded / e.total) * 100);
					}
				};
				xhr.onload = () => {
					if (xhr.status === 201) {
						uploaded++;
					} else {
						// 容量上限超過(413)などはサーバーの message をそのまま見せる
						let message = t('browse.media.uploadFailed', { name: file.name });
						try {
							const body = JSON.parse(xhr.responseText) as { message?: string };
							if (body?.message) message = body.message;
						} catch {
							// JSONでないレスポンスは既定メッセージのまま
						}
						alert(message);
					}
					uploadProgress = Math.round((uploaded / imageFiles.length) * 100);
					resolve();
				};
				xhr.onerror = () => {
					alert(t('browse.media.uploadFailed', { name: file.name }));
					resolve();
				};
				xhr.send(fd);
			});
		}

		isUploading = false;
		uploadProgress = 0;
		await invalidateAll();
	}

	function handleDragOver(e: DragEvent) {
		e.preventDefault();
		isDragging = true;
	}

	function handleDragLeave() {
		isDragging = false;
	}

	async function handleDrop(e: DragEvent) {
		e.preventDefault();
		isDragging = false;
		if (e.dataTransfer?.files) {
			await uploadFiles(e.dataTransfer.files);
		}
	}

	async function handleFileChange(e: Event) {
		const input = e.target as HTMLInputElement;
		if (input.files) {
			await uploadFiles(input.files);
			input.value = '';
		}
	}
</script>

<svelte:head>
	<title>{t('browse.media.pageTitle')}</title>
	<meta name="description" content={t('browse.media.description')} />
</svelte:head>

<div class="flex h-full flex-col">
	<!-- ヘッダー -->
	<div class="border-base-300 flex items-center justify-between border-b px-4 py-3">
		<div>
			<h1 class="text-lg font-bold">{t('browse.media.title')}</h1>
			<p class="text-base-content/60 text-xs">
				{t('browse.media.fileCount', { count: usage.count })}
			</p>
		</div>
		<button
			class="btn btn-primary btn-sm gap-2"
			onclick={() => fileInputEl?.click()}
			disabled={isUploading}
		>
			{#if isUploading}
				<span class="loading loading-spinner loading-xs"></span>
				{uploadProgress}%
			{:else}
				<svg
					xmlns="http://www.w3.org/2000/svg"
					class="h-4 w-4"
					fill="none"
					viewBox="0 0 24 24"
					stroke="currentColor"
				>
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						stroke-width="2"
						d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
					/>
				</svg>
				{t('browse.media.upload')}
			{/if}
		</button>
		<input
			bind:this={fileInputEl}
			type="file"
			accept="image/*"
			multiple
			class="hidden"
			onchange={handleFileChange}
		/>
	</div>

	<!-- ドロップゾーン + コンテンツ -->
	<div
		class="flex-1 overflow-y-auto p-4 pb-24 lg:pb-8"
		ondragover={handleDragOver}
		ondragleave={handleDragLeave}
		ondrop={handleDrop}
		role="region"
		aria-label={t('browse.media.dropZone')}
	>
		<!-- ドラッグ中オーバーレイ -->
		{#if isDragging}
			<div
				class="border-primary bg-primary/10 pointer-events-none fixed inset-0 z-50 flex items-center justify-center border-4 border-dashed"
			>
				<div class="text-center">
					<svg
						xmlns="http://www.w3.org/2000/svg"
						class="text-primary mx-auto mb-2 h-12 w-12"
						fill="none"
						viewBox="0 0 24 24"
						stroke="currentColor"
					>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							stroke-width="2"
							d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
						/>
					</svg>
					<p class="text-primary text-xl font-bold">{t('browse.media.dropHere')}</p>
				</div>
			</div>
		{/if}

		<!-- 使用量サマリ + 画質設定 -->
		<div class="card bg-base-100 border-base-200/70 rounded-box mb-4 border p-4 shadow">
			<div class="flex flex-wrap items-start justify-between gap-4">
				<div class="min-w-0">
					<p class="text-base-content/50 text-xs">{t('browse.media.totalSize')}</p>
					<p class="mt-0.5 text-lg font-bold">
						{formatFileSize(usage.usedBytes)}
						{#if usage.limitBytes}
							<span class="text-base-content/50 text-sm font-normal">
								/ {formatFileSize(usage.limitBytes)}
							</span>
						{:else}
							<span class="text-base-content/50 text-sm font-normal"
								>{t('browse.media.unlimited')}</span
							>
						{/if}
					</p>
					<p class="text-base-content/50 text-xs">
						{t('browse.media.count', { count: usage.count })}
					</p>
					{#if usage.limitBytes}
						<progress
							class="progress {usageBarClass} mt-2 h-1.5 w-40"
							value={usagePercent}
							max="100"
						></progress>
					{/if}
				</div>

				<div class="flex flex-col items-start gap-1">
					<label class="text-base-content/50 text-xs" for="image-quality"
						>{t('browse.media.qualityLabel')}</label
					>
					<select
						id="image-quality"
						class="select select-bordered select-sm w-52"
						bind:value={imageQuality}
						onchange={handleQualityChange}
					>
						<option value="high">{t('browse.media.qualityHigh')}</option>
						<option value="standard">{t('browse.media.qualityStandard')}</option>
						<option value="light">{t('browse.media.qualityLight')}</option>
					</select>
					<p class="text-base-content/40 text-xs">
						{imageQuality === 'high'
							? t('browse.media.hintHigh')
							: imageQuality === 'light'
								? t('browse.media.hintLight')
								: t('browse.media.hintStandard')}
					</p>
				</div>
			</div>
		</div>

		{#if attachments.length === 0}
			<!-- 空の状態 -->
			<div
				class="border-base-300 flex h-64 flex-col items-center justify-center rounded-xl border-2 border-dashed"
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					class="text-base-content/30 mb-3 h-12 w-12"
					fill="none"
					viewBox="0 0 24 24"
					stroke="currentColor"
				>
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						stroke-width="1.5"
						d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
					/>
				</svg>
				<p class="text-base-content/50 text-sm">{t('browse.media.empty')}</p>
				<p class="text-base-content/40 mt-1 text-xs">
					{t('browse.media.emptyHint')}
				</p>
			</div>
		{:else}
			<!-- 画像グリッド -->
			<div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
				{#each attachments as item (item.id)}
					<div
						class="bg-base-200 group relative overflow-hidden rounded-xl transition-shadow hover:shadow-md"
					>
						<!-- サムネイル -->
						<div class="bg-base-300 relative aspect-square overflow-hidden">
							{#if item.mimeType.startsWith('image/')}
								<img
									src={publicAttachmentUrl(item.filePath)}
									alt={item.fileName}
									class="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
									loading="lazy"
								/>
							{:else}
								<div class="flex h-full items-center justify-center">
									<svg
										xmlns="http://www.w3.org/2000/svg"
										class="text-base-content/30 h-10 w-10"
										fill="none"
										viewBox="0 0 24 24"
										stroke="currentColor"
									>
										<path
											stroke-linecap="round"
											stroke-linejoin="round"
											stroke-width="2"
											d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
										/>
									</svg>
								</div>
							{/if}

							<!-- ホバー時オーバーレイ -->
							<div
								class="absolute inset-0 flex items-center justify-center gap-2 bg-black/50 opacity-0 transition-opacity group-hover:opacity-100"
							>
								<button
									class="btn btn-circle btn-sm btn-ghost tooltip tooltip-bottom text-white"
									data-tip={t('browse.media.copyUrl')}
									onclick={() => copyUrl(item)}
									title={t('browse.media.copyUrl')}
								>
									{#if copiedId === item.id}
										<svg
											xmlns="http://www.w3.org/2000/svg"
											class="h-4 w-4 text-green-400"
											viewBox="0 0 20 20"
											fill="currentColor"
										>
											<path
												fill-rule="evenodd"
												d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
												clip-rule="evenodd"
											/>
										</svg>
									{:else}
										<svg
											xmlns="http://www.w3.org/2000/svg"
											class="h-4 w-4"
											fill="none"
											viewBox="0 0 24 24"
											stroke="currentColor"
										>
											<path
												stroke-linecap="round"
												stroke-linejoin="round"
												stroke-width="2"
												d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3"
											/>
										</svg>
									{/if}
								</button>

								<button
									class="btn btn-circle btn-sm btn-ghost tooltip tooltip-bottom text-white"
									data-tip={t('browse.media.copyMarkdownTip')}
									onclick={() => copyMarkdown(item)}
									title={t('browse.media.copyMarkdownTitle')}
								>
									{#if copiedId === item.id + '_md'}
										<svg
											xmlns="http://www.w3.org/2000/svg"
											class="h-4 w-4 text-green-400"
											viewBox="0 0 20 20"
											fill="currentColor"
										>
											<path
												fill-rule="evenodd"
												d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
												clip-rule="evenodd"
											/>
										</svg>
									{:else}
										<span class="text-xs font-bold">MD</span>
									{/if}
								</button>

								<button
									class="btn btn-circle btn-sm btn-ghost tooltip tooltip-bottom text-white"
									data-tip={t('browse.media.delete')}
									onclick={() => (confirmDeleteId = item.id)}
									title={t('browse.media.delete')}
								>
									<svg
										xmlns="http://www.w3.org/2000/svg"
										class="h-4 w-4 text-red-400"
										fill="none"
										viewBox="0 0 24 24"
										stroke="currentColor"
									>
										<path
											stroke-linecap="round"
											stroke-linejoin="round"
											stroke-width="2"
											d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
										/>
									</svg>
								</button>
							</div>
						</div>

						<!-- ファイル情報 -->
						<div class="p-2">
							<p class="truncate text-xs" title={item.fileName}>{item.fileName}</p>
							<p class="text-base-content/50 mt-0.5 text-xs">
								{formatFileSize(item.fileSize)} · {formatDate(item.createdAt)}
							</p>
						</div>
					</div>
				{/each}
			</div>
		{/if}
	</div>
</div>

<!-- 削除確認モーダル -->
{#if confirmDeleteId}
	<div class="modal modal-open z-50">
		<div class="modal-box">
			<h3 class="text-lg font-bold">{t('browse.media.deleteTitle')}</h3>
			<p class="py-4 text-sm">
				{t('browse.media.deleteConfirm')}<br />
				<span class="text-warning text-xs">{t('browse.media.deleteNote')}</span>
			</p>
			<div class="modal-action">
				<button class="btn btn-ghost btn-sm" onclick={() => (confirmDeleteId = null)}>
					{t('browse.media.cancel')}
				</button>
				<button
					class="btn btn-error btn-sm"
					disabled={deletingId === confirmDeleteId}
					onclick={() => confirmDeleteId && deleteAttachment(confirmDeleteId)}
				>
					{#if deletingId === confirmDeleteId}
						<span class="loading loading-spinner loading-xs"></span>
					{/if}
					{t('browse.media.deleteAction')}
				</button>
			</div>
		</div>
		<div class="modal-backdrop" onclick={() => (confirmDeleteId = null)} role="none"></div>
	</div>
{/if}
