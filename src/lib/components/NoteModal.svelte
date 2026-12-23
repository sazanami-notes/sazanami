<script lang="ts">
	import TiptapEditor from './TiptapEditor.svelte';
	import AutoResizeTitleTextarea from './AutoResizeTitleTextarea.svelte';
	import { offlineFetch } from '$lib/offline-queue';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/stores';
	import { t } from '$lib/i18n/t.svelte';

	let {
		noteId = null,
		open = false,
		onclose
	}: {
		noteId?: string | null;
		open?: boolean;
		onclose?: () => void;
	} = $props();

	let dialog: HTMLDialogElement | undefined = $state();
	let title = $state('');
	let content = $state('');
	let contentDoc = $state<string | null>(null);
	let showTitleInput = $state(false);
	let autoSaveStatus: 'idle' | 'saving' | 'saved' | 'error' | 'offline' = $state('idle');
	let autoSaveTimer: ReturnType<typeof setTimeout> | null = null;
	let lastNoteId: string | null = $state(null);
	let initialized = $state(false);
	let processingClose = false;

	// noteIdが変更されたら既存ノートの内容を読み込む
	$effect(() => {
		if (noteId && noteId !== lastNoteId) {
			lastNoteId = noteId;
			initialized = false;
			autoSaveStatus = 'idle';
			loadNote(noteId);
		} else if (!noteId) {
			lastNoteId = null;
			initialized = false;
		}
	});

	// ダイアログの開閉制御
	$effect(() => {
		const isOpen = open || !!noteId;
		if (isOpen) {
			if (dialog && !dialog.open) {
				dialog.showModal();
			}
		} else {
			if (dialog && dialog.open) {
				dialog.close();
				resetState();
			}
		}
	});

	// contentまたはtitleが変更されたら自動保存をトリガー
	$effect(() => {
		// titleとcontentの変更を検知するためにアクセスする（_接頭辞はeslint設定で許容）
		const _t = title;
		const _c = content;

		if (!noteId || !initialized) return;

		triggerAutoSave();
	});

	function handleEditorChange(e: { markdown: string; html?: string; doc?: string }) {
		content = e.markdown;
		if (e.doc) contentDoc = e.doc;
	}

	async function loadNote(id: string) {
		try {
			const res = await fetch(`/api/notes/${id}`);
			if (res.ok) {
				const note = (await res.json()) as {
					title?: string;
					content?: string;
					contentDoc?: string | null;
				};
				title = note.title || '';
				content = note.content || '';
				contentDoc = note.contentDoc ?? null;
				showTitleInput = !!note.title;
				// 読み込み完了後にinitializedをセット（読み込み自体の変更で保存が走らないように）
				setTimeout(() => {
					initialized = true;
				}, 100);
			}
		} catch (e) {
			console.error('Failed to load note:', e);
		}
	}

	async function saveNote() {
		if (!noteId) return;

		autoSaveStatus = 'saving';
		const currentTitle = title;
		const currentContent = content;
		const currentContentDoc = contentDoc;

		try {
			const response = await offlineFetch(`/api/notes/${noteId}`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					title: currentTitle,
					content: currentContent,
					contentDoc: currentContentDoc
				})
			});

			if ('queued' in response) {
				// オフライン: キューに保存（オンライン復帰時に自動再送）
				autoSaveStatus = 'offline';
				return true;
			}

			if (response.ok) {
				autoSaveStatus = 'saved';
				setTimeout(() => {
					if (autoSaveStatus === 'saved') {
						autoSaveStatus = 'idle';
					}
				}, 3000);
				return true;
			} else {
				autoSaveStatus = 'error';
				console.error('Save failed', await response.text());
				return false;
			}
		} catch (error) {
			autoSaveStatus = 'error';
			console.error('Save error', error);
			return false;
		}
	}

	function triggerAutoSave() {
		if (!noteId) return;

		if (autoSaveTimer) {
			clearTimeout(autoSaveTimer);
		}

		autoSaveStatus = 'saving';
		autoSaveTimer = setTimeout(async () => {
			await saveNote();
			autoSaveTimer = null;
		}, 800);
	}

	function resetState() {
		title = '';
		content = '';
		showTitleInput = false;
		autoSaveStatus = 'idle';
		initialized = false;
		lastNoteId = null; // Important! Allow re-loading the same note
		if (autoSaveTimer) {
			clearTimeout(autoSaveTimer);
			autoSaveTimer = null;
		}
	}

	async function handleClose() {
		if (processingClose || !noteId) return;
		processingClose = true;

		try {
			// ALWAYS attempt a final save if anything has changed and we were initialized
			// Or just always try to save to be 100% safe
			if (initialized) {
				await saveNote();
			}

			// Now check if it's truly empty after the final save
			if (noteId && !content?.trim() && !title?.trim()) {
				try {
					await fetch(`/api/notes/${noteId}`, { method: 'DELETE' });
				} catch (e) {
					console.error('Error cleaning up empty note:', e);
				}
			}
		} finally {
			resetState();
			processingClose = false;
			await invalidateAll();
			onclose?.();
		}
	}
</script>

<dialog bind:this={dialog} class="modal" onclose={handleClose}>
	<div class="modal-box max-h-[calc(100dvh-2rem)] w-11/12 max-w-4xl">
		{#if showTitleInput || title}
			<AutoResizeTitleTextarea
				bind:value={title}
				class="textarea textarea-bordered bg-base-200 mb-4 w-full text-lg font-bold"
				placeholder={t('core.noteModal.titlePlaceholder')}
			/>
		{:else}
			<button
				class="btn btn-ghost btn-sm mb-4 text-xs font-normal opacity-60 hover:opacity-100"
				onclick={() => {
					showTitleInput = true;
				}}
			>
				{t('core.noteModal.addTitle')}
			</button>
		{/if}

		<div class="max-h-[60vh] min-h-[300px] overflow-y-auto">
			<TiptapEditor
				{content}
				doc={contentDoc}
				onchange={handleEditorChange}
				showBlockHandle={$page.data.settings?.blockHandleEnabled ?? true}
			/>
		</div>

		<div class="modal-action mt-6 flex items-center justify-between">
			<div class="text-sm">
				{#if autoSaveStatus === 'saving'}
					<span class="text-base-content/60 flex items-center gap-1">
						<span class="loading loading-spinner loading-xs"></span>
						{t('core.noteModal.saving')}
					</span>
				{:else if autoSaveStatus === 'saved'}
					<span class="text-success flex items-center gap-1">
						<svg
							xmlns="http://www.w3.org/2000/svg"
							class="h-4 w-4"
							viewBox="0 0 20 20"
							fill="currentColor"
						>
							<path
								fill-rule="evenodd"
								d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
								clip-rule="evenodd"
							/>
						</svg>
						{t('core.noteModal.saved')}
					</span>
				{:else if autoSaveStatus === 'offline'}
					<span class="text-warning flex items-center gap-1">
						<svg
							xmlns="http://www.w3.org/2000/svg"
							class="h-4 w-4"
							viewBox="0 0 20 20"
							fill="currentColor"
						>
							<path
								fill-rule="evenodd"
								d="M2 5a1 1 0 011-1h14a1 1 0 011 1v10a1 1 0 01-1 1H3a1 1 0 01-1-1V5zm3.293 2.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
								clip-rule="evenodd"
							/>
						</svg>
						{t('core.noteModal.offline')}
					</span>
				{:else if autoSaveStatus === 'error'}
					<span class="text-error flex items-center gap-1">
						<svg
							xmlns="http://www.w3.org/2000/svg"
							class="h-4 w-4"
							viewBox="0 0 20 20"
							fill="currentColor"
						>
							<path
								fill-rule="evenodd"
								d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
								clip-rule="evenodd"
							/>
						</svg>
						{t('core.noteModal.saveError')}
					</span>
				{/if}
			</div>
			<form method="dialog">
				<button class="btn" onclick={handleClose}>{t('core.noteModal.close')}</button>
			</form>
		</div>
	</div>
	<form method="dialog" class="modal-backdrop">
		<button>{t('core.noteModal.backdropClose')}</button>
	</form>
</dialog>
