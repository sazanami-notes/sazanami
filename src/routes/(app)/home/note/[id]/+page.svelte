<script lang="ts">
	import type { PageData } from './$types';
	import { afterNavigate, goto } from '$app/navigation';
	import LinkExplorer from '$lib/components/LinkExplorer.svelte';
	import RelatedNotes from '$lib/components/RelatedNotes.svelte';
	import ContextSection from '$lib/components/ContextSection.svelte';
	import { onDestroy, onMount, tick } from 'svelte';
	import TiptapEditor from '$lib/components/TiptapEditor.svelte';
	import TagInput from '$lib/components/TagInput.svelte';
	import AutoResizeTitleTextarea from '$lib/components/AutoResizeTitleTextarea.svelte';
	import { offlineFetch } from '$lib/offline-queue';
	import { BOX_LIST_PATH, getBoxListReturnUrl } from '$lib/utils/box-list-return';
	import {
		encounterReturnUrl,
		resolveNoteBackUrl,
		searchReturnUrl
	} from '$lib/utils/search-return';
	import { format } from 'date-fns';
	import { dateFnsLocale, datePattern } from '$lib/i18n/date';
	import { currentLocale, t } from '$lib/i18n/t.svelte';

	let { data }: { data: PageData } = $props();

	let content = $state('');
	let contentDoc = $state<string | null>(null);
	let title = $state('');
	let saveTimeout: ReturnType<typeof setTimeout>;
	let isSaving = $state(false);
	let isOfflineQueued = $state(false);
	let copySuccess = $state(false);
	let titleError = $state('');
	let lastSavedTitle = '';
	let lastSavedContent = '';
	let lastSavedContentDoc: string | null = null;
	let currentNoteId = $state('');
	let editorKey = $state(0);

	let isCopying = $state(false);
	let publicLinkCopied = $state(false);
	let publicLinkCopyTimer: ReturnType<typeof setTimeout> | undefined;
	let isPublic = $state(false);
	let isUpdatingPublic = $state(false);
	let isPinned = $state(false);
	let isUpdatingPin = $state(false);

	let tagList = $state<string[]>([]);
	let isSavingTags = $state(false);
	let tagError = $state('');

	// 一覧に戻る時は、開く前の並び替え・絞り込み（URLクエリ）を復元する。
	// 検索結果・出会いから開いた時は、その画面（クエリ付き）へ戻す。
	let listReturnUrl = $state(BOX_LIST_PATH);
	let backToSearch = $state(false);
	let backToEncounter = $state(false);
	onMount(() => {
		listReturnUrl = getBoxListReturnUrl();
	});

	afterNavigate((navigation) => {
		// 別ページへ遷移する時にも呼ばれるので、このノートへの遷移の時だけ更新する
		if (navigation.to?.url.pathname !== `/home/note/${data.note.id}`) return;
		listReturnUrl = resolveNoteBackUrl({
			from: navigation.from?.url ?? null,
			referrer: typeof document === 'undefined' ? null : document.referrer,
			boxReturnUrl: getBoxListReturnUrl()
		});
		backToSearch = searchReturnUrl(listReturnUrl) !== null;
		backToEncounter = encounterReturnUrl(listReturnUrl) !== null;
	});

	$effect(() => {
		const nextNoteId = data.note.id;

		// noteIdが変わったときだけ初期化する（content/titleを監視しない）
		if (nextNoteId !== currentNoteId) {
			clearTimeout(saveTimeout);
			currentNoteId = nextNoteId;
			editorKey += 1;
			content = data.note.content ?? '';
			contentDoc = data.note.contentDoc ?? null;
			title = data.note.title ?? '';
			titleError = '';
			isMenuOpen = false;
			copySuccess = false;
			isSaving = false;
			isCopying = false;
			isPublic = Boolean(data.note.isPublic);
			isUpdatingPublic = false;
			isPinned = Boolean(data.note.isPinned);
			isUpdatingPin = false;
			tagList = [...((data.note.tags as string[] | undefined) ?? [])];
			tagError = '';
			isSavingTags = false;

			lastSavedTitle = data.note.title ?? '';
			lastSavedContent = data.note.content ?? '';
			lastSavedContentDoc = data.note.contentDoc ?? null;

			// 長いノートを開いたときに前のページのスクロール位置を引き継がない
			scrollPageToTop();
		}
	});

	/**
	 * アプリのスクロールはレイアウトの <main>（overflow-y-auto）が担っていて、
	 * SvelteKit がリセットするのはウィンドウのスクロールだけ。長いノートを開くと
	 * 前のページのスクロール位置が残り、本文の途中から表示されてしまうため先頭へ戻す。
	 */
	function scrollPageToTop() {
		if (typeof document === 'undefined') return;
		const scroller = document.querySelector('main');
		scroller?.scrollTo({ top: 0 });
		// エディタの再マウントで高さが変わってからも先頭に合わせる
		void tick().then(() => scroller?.scrollTo({ top: 0 }));
	}

	function normalizeMarkdownForClipboard(markdown: string) {
		return (
			markdown
				// Convert non-breaking spaces to normal spaces first.
				.replace(/\u00a0/g, ' ')
				// Remove standalone "&nbsp;" lines often produced by pasted rich text.
				.replace(/^[ \t]*&nbsp;[ \t]*$/gm, '')
				// Replace remaining HTML entity spaces with regular spaces.
				.replace(/&nbsp;/g, ' ')
		);
	}

	async function expandEmbedsInMarkdown(markdown: string) {
		const regex = /!\[\[(.*?)\]\]/g;
		const matches = [...markdown.matchAll(regex)];
		let expandedMarkdown = markdown;

		for (const match of matches) {
			const embedTitle = match[1];
			try {
				const res = await fetch(`/api/notes/embed?title=${encodeURIComponent(embedTitle)}`);
				if (res.ok) {
					const data = (await res.json()) as { content?: string };
					const text = (data.content || '').trim();
					expandedMarkdown = expandedMarkdown.replace(match[0], text);
				}
			} catch (err) {
				console.error(`Failed to fetch embed: ${embedTitle}`, err);
			}
		}

		return expandedMarkdown;
	}

	async function copyPublicLink() {
		const url = `${window.location.origin}/p/${data.note.id}`;
		try {
			await navigator.clipboard.writeText(url);
			publicLinkCopied = true;
			clearTimeout(publicLinkCopyTimer);
			publicLinkCopyTimer = setTimeout(() => {
				publicLinkCopied = false;
			}, 2000);
		} catch (err) {
			console.error('Failed to copy public link: ', err);
		}
	}

	async function copyAsMarkdown(options?: { expandEmbeds?: boolean }) {
		isCopying = true;
		try {
			let markdownContent = `# ${title}\n\n---\n\n${content || ''}`;

			if (options?.expandEmbeds) {
				markdownContent = await expandEmbedsInMarkdown(markdownContent);
			}

			markdownContent = normalizeMarkdownForClipboard(markdownContent);

			await navigator.clipboard.writeText(markdownContent);

			copySuccess = true;
			setTimeout(() => {
				copySuccess = false;
			}, 2000);
		} catch (err) {
			console.error('Failed to copy text: ', err);
		} finally {
			isCopying = false;
		}
	}

	function triggerAutoSave() {
		clearTimeout(saveTimeout);
		const targetNoteId = data.note.id;
		saveTimeout = setTimeout(async () => {
			if (targetNoteId !== data.note.id) {
				return;
			}

			if (
				title === lastSavedTitle &&
				content === lastSavedContent &&
				contentDoc === lastSavedContentDoc
			) {
				return;
			}

			isSaving = true;
			try {
				const response = await offlineFetch(`/api/notes/${data.note.id}`, {
					method: 'PUT',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ title, content, contentDoc })
				});

				if ('queued' in response) {
					// オフライン: キューに保存された（オンライン復帰時に自動再送）
					isOfflineQueued = true;
				} else if (response.status === 409) {
					const err = (await response.json()) as { message?: string };
					titleError = err.message || t('note.error.duplicateTitle');
				} else if (response.ok) {
					titleError = '';
					isOfflineQueued = false;
					const updatedNote = (await response.json()) as {
						title?: string;
						content?: string;
						contentDoc?: string | null;
					};
					lastSavedTitle = updatedNote.title ?? title;
					lastSavedContent = updatedNote.content ?? content;
					if (updatedNote.contentDoc !== undefined) {
						lastSavedContentDoc = updatedNote.contentDoc;
						contentDoc = updatedNote.contentDoc;
					}
					// タイトル、更新日時だけでなく、resolvedLinksなども含めて更新する
					Object.assign(data.note, updatedNote);
					// 下のLinkExplorerなどを最新にするためにデータを再取得
					const { invalidateAll } = await import('$app/navigation');
					await invalidateAll();
				} else {
					console.error('Failed to auto-save note', await response.text());
				}
			} catch (error) {
				console.error('Error auto-saving note:', error);
			} finally {
				isSaving = false;
			}
		}, 1000);
	}

	onDestroy(() => {
		clearTimeout(saveTimeout);
	});

	// オフラインキューが同期完了したら「未同期」表示を解除
	$effect(() => {
		if (typeof window === 'undefined') return;
		const handler = () => {
			isOfflineQueued = false;
		};
		window.addEventListener('sazanami:sync-complete', handler);
		return () => {
			window.removeEventListener('sazanami:sync-complete', handler);
		};
	});

	const handleContentChange = (event: { markdown: string; doc?: string }) => {
		content = event.markdown;
		if (event.doc) contentDoc = event.doc;
		triggerAutoSave();
	};

	const handleTitleInput = () => {
		triggerAutoSave();
	};

	const formattedUpdatedAt = $derived(
		data.note.updatedAt
			? format(new Date(data.note.updatedAt), datePattern(currentLocale(), 'dateTime'), {
					locale: dateFnsLocale(currentLocale())
				})
			: ''
	);

	let isMenuOpen: boolean = $state(false);
	let isUpdatingStatus: boolean = $state(false);

	async function updateNoteStatus(newStatus: string) {
		isUpdatingStatus = true;
		try {
			const response = await fetch(`/api/notes/${data.note.id}/status`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({ status: newStatus })
			});

			if (!response.ok) {
				const error = (await response.json()) as { message?: string };
				console.error('Failed to update note status:', error);
				throw new Error(error.message || 'Failed to update note status');
			}

			isMenuOpen = false;
			// 削除・アーカイブ後も、検索結果や出会いページから開いた場合はその画面へ戻す
			await goto(listReturnUrl);
		} catch (error) {
			console.error('Error updating note status:', error);
			alert(t('note.error.statusUpdate'));
		} finally {
			isUpdatingStatus = false;
		}
	}

	// 公開/非公開の切り替え（公開はBoxのノートのみプロフィールに載る）
	async function togglePublic() {
		if (isUpdatingPublic) return;
		const next = !isPublic;
		isUpdatingPublic = true;
		try {
			const response = await fetch(`/api/notes/${data.note.id}`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ isPublic: next })
			});
			if (!response.ok) {
				const err = (await response.json().catch(() => ({}))) as { message?: string };
				throw new Error(err.message || 'Failed to update visibility');
			}
			isPublic = next;
		} catch (error) {
			console.error('Error updating note visibility:', error);
			alert(t('note.error.visibilityUpdate'));
		} finally {
			isUpdatingPublic = false;
		}
	}

	// ピン留めの付け外し（楽観更新。失敗したら元に戻す）
	async function togglePin() {
		if (isUpdatingPin) return;
		const next = !isPinned;
		isUpdatingPin = true;
		isPinned = next;
		try {
			const response = await fetch(`/api/notes/${data.note.id}/pin`, { method: 'POST' });
			if (!response.ok) throw new Error(`status ${response.status}`);
			const result = (await response.json()) as { isPinned?: boolean };
			if (typeof result.isPinned === 'boolean') isPinned = result.isPinned;
		} catch (error) {
			console.error('Error toggling pin:', error);
			isPinned = !next;
		} finally {
			isUpdatingPin = false;
		}
	}

	// タグの追加・削除（楽観更新。失敗したら元に戻す）
	async function saveTags(next: string[]) {
		const previous = tagList;
		tagList = next;
		isSavingTags = true;
		tagError = '';
		try {
			const response = await fetch(`/api/notes/${data.note.id}`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ tags: next })
			});
			if (!response.ok) {
				const err = (await response.json().catch(() => ({}))) as { message?: string };
				throw new Error(err.message || t('note.error.tagSave'));
			}
			const updated = (await response.json()) as { tags?: string[] };
			tagList = updated.tags ?? next;
			(data.note as { tags?: string[] }).tags = tagList;
		} catch (error) {
			console.error('Error saving tags:', error);
			tagList = previous;
			tagError = error instanceof Error ? error.message : t('note.error.tagSave');
		} finally {
			isSavingTags = false;
		}
	}
</script>

<div class="mb-4 flex items-center justify-between">
	<div class="flex items-center gap-2">
		<a
			href={listReturnUrl}
			onclick={(e) => {
				// 検索・出会いから開いた時はその画面へ。一覧から開いた時はクリック時点の
				// 保存値を使う（表示後にクエリが変わっていても追従する）
				e.preventDefault();
				goto(backToSearch || backToEncounter ? listReturnUrl : getBoxListReturnUrl());
			}}
			class="btn btn-ghost btn-sm btn-square"
			title={backToSearch
				? t('note.detail.backToSearch')
				: backToEncounter
					? t('note.detail.backToEncounter')
					: t('note.detail.backToList')}
			aria-label={backToSearch
				? t('note.detail.backToSearch')
				: backToEncounter
					? t('note.detail.backToEncounter')
					: t('note.detail.backToList')}
		>
			<svg
				xmlns="http://www.w3.org/2000/svg"
				fill="none"
				viewBox="0 0 24 24"
				stroke-width="1.5"
				stroke="currentColor"
				class="h-4 w-4"
			>
				<path
					stroke-linecap="round"
					stroke-linejoin="round"
					d="M9 15L3 9m0 0l6-6M3 9h12a6 6 0 010 12h-3"
				/>
			</svg>
		</a>
		<span class="text-base-content/50 text-xs">{formattedUpdatedAt}</span>
	</div>
	<div class="flex items-center gap-1">
		<!-- ピン留めトグル -->
		<button
			class="btn btn-ghost btn-sm btn-square {isPinned ? 'text-primary' : 'text-base-content/40'}"
			title={isPinned ? t('note.detail.unpinTitle') : t('note.detail.pinTitle')}
			aria-label={isPinned ? t('note.detail.unpinAria') : t('note.detail.pinAria')}
			aria-pressed={isPinned}
			disabled={isUpdatingPin}
			onclick={() => togglePin()}
			type="button"
		>
			<svg
				xmlns="http://www.w3.org/2000/svg"
				viewBox="0 0 24 24"
				class="h-4 w-4"
				fill="currentColor"
			>
				<path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
			</svg>
		</button>

		<!-- 公開/非公開トグル -->
		<button
			class="btn btn-ghost btn-sm btn-square {isPublic ? 'text-primary' : 'text-base-content/40'}"
			title={isPublic ? t('note.detail.publicTitle') : t('note.detail.privateTitle')}
			aria-label={isPublic ? t('note.detail.publicAria') : t('note.detail.privateAria')}
			aria-pressed={isPublic}
			disabled={isUpdatingPublic}
			onclick={() => togglePublic()}
			type="button"
		>
			{#if isUpdatingPublic}
				<span class="loading loading-spinner loading-xs"></span>
			{:else if isPublic}
				<svg
					xmlns="http://www.w3.org/2000/svg"
					fill="none"
					viewBox="0 0 24 24"
					stroke-width="1.5"
					stroke="currentColor"
					class="h-4 w-4"
				>
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z"
					/>
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
					/>
				</svg>
			{:else}
				<svg
					xmlns="http://www.w3.org/2000/svg"
					fill="none"
					viewBox="0 0 24 24"
					stroke-width="1.5"
					stroke="currentColor"
					class="h-4 w-4"
				>
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88"
					/>
				</svg>
			{/if}
		</button>

		<button
			class="btn btn-ghost btn-sm btn-square {copySuccess ? 'text-success' : ''}"
			title={copySuccess ? t('note.detail.copied') : t('note.detail.copyMarkdown')}
			aria-label={t('note.detail.copyMarkdown')}
			onclick={() => copyAsMarkdown()}
		>
			<svg
				xmlns="http://www.w3.org/2000/svg"
				fill="none"
				viewBox="0 0 24 24"
				stroke-width="1.5"
				stroke="currentColor"
				class="h-4 w-4"
			>
				<path
					stroke-linecap="round"
					stroke-linejoin="round"
					d="M15.666 3.888A2.25 2.25 0 0013.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 01-.75.75H9a.75.75 0 01-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 19.5V6.257c0-1.108.806-2.057 1.907-2.185a48.208 48.208 0 011.927-.184"
				/>
			</svg>
		</button>

		<!-- 三点リーダーメニュー -->
		<div class="dropdown dropdown-end">
			<button class="btn btn-ghost btn-sm" onclick={() => (isMenuOpen = !isMenuOpen)} type="button">
				⋮
			</button>
			{#if isMenuOpen}
				<ul class="dropdown-content menu bg-base-100 rounded-box z-[1] w-52 p-2 shadow">
					<li>
						<button
							onclick={async () => {
								await copyAsMarkdown({ expandEmbeds: true });
								isMenuOpen = false;
							}}
							disabled={isCopying}
							type="button"
						>
							{isCopying ? t('note.detail.copying') : t('note.detail.copyExpanded')}
						</button>
					</li>
					{#if data.note.status === 'box'}
						<li>
							<button
								onclick={() => updateNoteStatus('box-archived')}
								disabled={isUpdatingStatus}
								type="button"
							>
								📁 {t('note.detail.archive')}
							</button>
						</li>
						<li>
							<button
								onclick={() => updateNoteStatus('box-deleted')}
								disabled={isUpdatingStatus}
								type="button"
							>
								🗑️ {t('note.detail.delete')}
							</button>
						</li>
					{:else if data.note.status === 'box-archived'}
						<li>
							<button
								onclick={() => updateNoteStatus('box')}
								disabled={isUpdatingStatus}
								type="button"
							>
								↩️ {t('note.detail.restoreToBox')}
							</button>
						</li>
						<li>
							<button
								onclick={() => updateNoteStatus('box-deleted')}
								disabled={isUpdatingStatus}
								type="button"
							>
								🗑️ {t('note.detail.delete')}
							</button>
						</li>
					{:else if data.note.status === 'box-deleted'}
						<li>
							<button
								onclick={() => updateNoteStatus('box')}
								disabled={isUpdatingStatus}
								type="button"
							>
								↩️ {t('note.detail.restoreToBox')}
							</button>
						</li>
					{/if}
				</ul>
			{/if}
		</div>
	</div>
</div>

{#if isPublic && data.note.status === 'box'}
	<div class="mb-2 flex justify-end gap-1">
		<button
			type="button"
			class="btn btn-ghost btn-xs text-primary gap-1"
			title={t('note.detail.copyPublicLink')}
			aria-label={t('note.detail.copyPublicLink')}
			onclick={copyPublicLink}
		>
			<svg
				xmlns="http://www.w3.org/2000/svg"
				fill="none"
				viewBox="0 0 24 24"
				stroke-width="1.5"
				stroke="currentColor"
				class="h-3.5 w-3.5"
				aria-hidden="true"
			>
				<path
					stroke-linecap="round"
					stroke-linejoin="round"
					d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z"
				/>
			</svg>
			{publicLinkCopied ? t('note.detail.copied') : t('note.detail.copyLink')}
		</button>
		<a
			href={`/p/${data.note.id}`}
			target="_blank"
			rel="noopener noreferrer"
			class="btn btn-ghost btn-xs text-primary gap-1"
			title={t('note.detail.openPublicInNewTab')}
		>
			<svg
				xmlns="http://www.w3.org/2000/svg"
				fill="none"
				viewBox="0 0 24 24"
				stroke-width="1.5"
				stroke="currentColor"
				class="h-3.5 w-3.5"
				aria-hidden="true"
			>
				<path
					stroke-linecap="round"
					stroke-linejoin="round"
					d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
				/>
			</svg>
			{t('note.detail.viewPublicPage')}
		</a>
	</div>
{/if}

<div class="prose max-w-none">
	<div class="mb-4">
		<AutoResizeTitleTextarea
			id="title"
			name="title"
			bind:value={title}
			oninput={handleTitleInput}
			class="w-full bg-transparent px-1 py-1 text-2xl font-bold focus:outline-none"
			placeholder={t('note.detail.titlePlaceholder')}
		/>
		{#if titleError}
			<p class="text-error px-3 text-sm">{titleError}</p>
		{/if}
		<div class="mt-2 flex flex-wrap items-center gap-2 px-1">
			<TagInput
				tags={tagList}
				suggestions={((data.allTags ?? []) as { name: string; count: number }[]).map(
					(tag) => tag.name
				)}
				pinnedTags={(data.pinnedTags ?? []) as string[]}
				onchange={saveTags}
				disabled={isSavingTags}
			/>
			{#if tagError}
				<span class="text-error text-xs">{tagError}</span>
			{/if}
		</div>
	</div>

	<hr class="note-divider border-base-300" />

	<div class="mb-4">
		<div class="card bg-base-100 border-base-200/70 rounded-box border shadow">
			<div class="w-full">
				{#key editorKey}
					<TiptapEditor
						{content}
						doc={contentDoc}
						onchange={handleContentChange}
						showBlockHandle={data.settings?.blockHandleEnabled ?? true}
					/>
				{/key}
			</div>
		</div>
	</div>

	<hr class="note-divider border-base-300 border-t-2 border-dashed" />

	<!-- Layer 1: AIメモ（Markdown・読み取り専用。編集はAPI / MCPから） -->
	<ContextSection
		context={data.note.context ?? null}
		resolvedLinks={data.note.resolvedLinks ?? null}
	/>

	{#if isSaving || isOfflineQueued}
		<div class="flex items-center justify-end">
			{#if isSaving}
				<span class="text-base-content/60 text-sm">{t('note.detail.saving')}</span>
			{:else}
				<span class="text-warning text-sm">{t('note.detail.offlineQueued')}</span>
			{/if}
		</div>
	{/if}
</div>

{#if data.links}
	<div class="mt-8">
		<LinkExplorer
			oneHopLinks={data.links.oneHopLinks}
			backlinks={data.links.backlinks}
			twoHopLinks={data.links.twoHopLinks}
		/>
	</div>
{/if}

<!-- フローティングの新規作成ボタンに最後の行が隠れないよう下部に余白を取る -->
<div class="pb-24 lg:pb-8">
	<RelatedNotes noteId={data.note.id} />
</div>

<style>
	/*
	 * typography プラグインの `hr` は margin: 3em 0 を持ち、utilities レイヤーの
	 * margin ユーティリティ（my-4）より優先される。このページの区切り線だけ
	 * 意図した 1rem に固定して、タイトルと本文の間の余白を詰める。
	 */
	.note-divider {
		margin-block: 1rem;
	}
</style>
