<script lang="ts">
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import TiptapEditor from '$lib/components/TiptapEditor.svelte';
	import AutoResizeTitleTextarea from '$lib/components/AutoResizeTitleTextarea.svelte';
	import { t } from '$lib/i18n/t.svelte';

	let title = $state('');
	let content = $state('');
	let contentDoc = $state<string | null>(null);
	let isPublic = $state(false);
	let titleError = $state('');
	let isCreating = $state(false);
	// 作成済みノートのID。null以外なら作成済み＝これ以上POSTしない（二重作成防止）
	let createdId = $state<string | null>(null);
	// 作成に失敗したら自動作成の再試行を止める。
	// サーバー側でINSERT済みなのに応答が届かなかった場合、再試行すると同じ内容が2件できるため。
	let createFailed = $state(false);

	const urlStatus = $page.url.searchParams.get('status') || 'inbox';
	const isBoxNote = urlStatus === 'box';

	let autoCreateTimer: ReturnType<typeof setTimeout> | undefined;

	// 予約済みの自動作成タイマーを止める
	function cancelAutoCreate() {
		if (autoCreateTimer) {
			clearTimeout(autoCreateTimer);
			autoCreateTimer = undefined;
		}
	}

	const handleContentChange = (value: { markdown: string; html: string; doc?: string }) => {
		content = value.markdown;
		if (value.doc) contentDoc = value.doc;
		// 入力を直したら自動作成を再開してよい（失敗したまま止めない）
		createFailed = false;
	};

	// 作成処理の唯一の入口（自動作成・POSTボタンの両方から呼ぶ）。
	// isCreating / createdId のガードで二重送信を必ず防ぐ。
	// ガード確認から isCreating = true までに await を挟まない（同期で閉じる）。
	async function createNote(options: { auto: boolean }): Promise<string | null> {
		if (isCreating || createdId) return createdId;

		const trimmedTitle = title.trim();
		const trimmedContent = content.trim();

		// boxノートはタイトル必須
		if (isBoxNote && !trimmedTitle) {
			if (!options.auto) titleError = t('note.new.errBoxTitleRequired');
			return null;
		}
		if (!trimmedTitle && !trimmedContent) {
			if (!options.auto) titleError = t('note.new.errTitleOrBody');
			return null;
		}

		isCreating = true;
		titleError = '';

		try {
			// オフライン時は新規作成できない（IDが返らないため遷移できない）
			if (typeof navigator !== 'undefined' && !navigator.onLine) {
				titleError = t('note.new.errOffline');
				createFailed = true;
				return null;
			}

			const response = await fetch('/api/notes', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					title: trimmedTitle || 'Untitled Note',
					content: trimmedContent,
					contentDoc,
					isPublic,
					// boxノートはタイムラインに載せない
					skipTimeline: isBoxNote,
					status: urlStatus
				})
			});

			if (response.status === 409) {
				const err = (await response.json()) as { message?: string };
				titleError = err.message || t('note.error.duplicateTitle');
				createFailed = true;
				return null;
			}
			if (!response.ok) {
				console.error('Failed to create note', await response.text());
				titleError = t('note.new.errCreateFailed');
				createFailed = true;
				return null;
			}

			const newNote = (await response.json()) as { id?: string };
			if (!newNote?.id) {
				console.error('Created note has no id', newNote);
				titleError = t('note.new.errCreateFailed');
				createFailed = true;
				return null;
			}

			// ここで作成済みを確定させ、以降の送信経路を塞ぐ
			createdId = newNote.id;
			cancelAutoCreate();
			await goto(`/home/note/${newNote.id}`, { replaceState: true });
			return newNote.id;
		} catch (error) {
			console.error('Error creating note', error);
			if (createdId) {
				titleError = t('note.new.errCreatedReopen');
			} else {
				// 応答だけ途切れた可能性があるので、自動での再送はしない（二重作成防止）
				titleError = t('note.new.errCreateFailed');
				createFailed = true;
			}
			return createdId;
		} finally {
			isCreating = false;
		}
	}

	// 入力が落ち着いたら自動で作成して詳細へ遷移する（POSTボタンはそのフォールバック）
	$effect(() => {
		const trimmedTitle = title.trim();
		const trimmedContent = content.trim();

		// 作成中・作成済み・作成失敗なら新しいタイマーは張らない
		// （失敗後の自動再送は、INSERT済み＋応答喪失のときに二重作成になる）
		if (isCreating || createdId || createFailed) {
			cancelAutoCreate();
			return;
		}

		// boxノートはタイトルが入力されるまで自動作成しない
		if (isBoxNote && !trimmedTitle) {
			cancelAutoCreate();
			return;
		}

		if (!trimmedTitle && !trimmedContent) {
			cancelAutoCreate();
			return;
		}

		cancelAutoCreate();
		// 自分が張ったタイマーだけを片付ける（別の実行のタイマーを消さない）
		const timer = setTimeout(() => {
			if (autoCreateTimer === timer) autoCreateTimer = undefined;
			void createNote({ auto: true });
		}, 1000); // 1秒 debounce
		autoCreateTimer = timer;

		return () => {
			clearTimeout(timer);
			if (autoCreateTimer === timer) autoCreateTimer = undefined;
		};
	});

	// 自動作成が走っていない場合のフォールバック。作成処理は createNote に集約する
	const handleSubmit = async (event: SubmitEvent) => {
		event.preventDefault();
		// 予約済みの自動作成を止めてから、同じ作成処理を1回だけ呼ぶ
		cancelAutoCreate();
		await createNote({ auto: false });
	};

	// 1行入力だった頃と同じく、タイトル欄でのEnterでフォームを送信する
	function handleTitleKeydown(event: KeyboardEvent) {
		if (event.key === 'Enter' && !event.isComposing) {
			(event.currentTarget as HTMLTextAreaElement | null)?.form?.requestSubmit();
		}
	}
</script>

<div class="mx-auto w-full max-w-3xl px-4 pt-4 pb-24 sm:px-6 sm:pt-6 lg:pb-8">
	<form onsubmit={handleSubmit} class="space-y-4">
		<!-- ダークツールバー: 戻る・画面名・POST -->
		<header
			class="rounded-box sticky top-0 z-20 flex items-center justify-between gap-2 bg-[#304962] px-3 py-2 text-white shadow sm:px-4"
		>
			<a
				href={isBoxNote ? '/home/box' : '/home'}
				class="btn btn-ghost btn-sm gap-1 border-none px-2 text-white/80 hover:bg-white/10 hover:text-white"
				title={t('note.new.back')}
				aria-label={t('note.new.back')}
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					fill="none"
					viewBox="0 0 24 24"
					stroke-width="1.5"
					stroke="currentColor"
					class="h-4 w-4"
					aria-hidden="true"
				>
					<path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
				</svg>
				<span class="hidden sm:inline">{t('note.new.back')}</span>
			</a>

			<h1 class="truncate text-sm font-bold tracking-wide sm:text-base">{t('note.new.heading')}</h1>

			<button
				type="submit"
				class="btn btn-sm bg-primary text-primary-content hover:bg-primary/90 disabled:bg-primary/50 min-w-20 border-none font-bold"
				disabled={isCreating || createdId !== null}
			>
				{#if isCreating}
					<span class="loading loading-spinner loading-xs"></span>
					{t('note.new.creating')}
				{:else if createdId}
					{t('note.new.created')}
				{:else}
					POST
				{/if}
			</button>
		</header>

		<!-- タイトル -->
		<div class="px-1">
			<div class="mb-1 flex items-center gap-2">
				<label for="title" class="text-base-content/50 text-xs font-bold tracking-wide">
					{t('note.new.titleLabel')}
				</label>
				{#if isBoxNote}
					<span class="badge badge-warning badge-xs">{t('note.new.required')}</span>
				{/if}
			</div>
			<AutoResizeTitleTextarea
				id="title"
				name="title"
				bind:value={title}
				oninput={() => (createFailed = false)}
				onkeydown={handleTitleKeydown}
				placeholder={isBoxNote
					? t('note.new.titlePlaceholderRequired')
					: t('note.new.titlePlaceholderOptional')}
				class="placeholder:text-base-content/40 w-full bg-transparent px-1 py-1 text-xl font-bold focus:outline-none sm:text-2xl"
			/>
			{#if titleError}
				<p class="text-error px-1 pt-1 text-sm">{titleError}</p>
			{/if}
		</div>

		<hr class="border-base-300" />

		<!-- 本文 -->
		<div class="card bg-base-100 border-base-200/70 rounded-box border shadow">
			<div class="min-h-[45vh] w-full p-4 sm:min-h-[400px]">
				<TiptapEditor
					{content}
					doc={contentDoc}
					onchange={handleContentChange}
					placeholder={t('note.new.bodyPlaceholder')}
				/>
			</div>
		</div>

		<!-- 公開設定 -->
		<div class="flex flex-wrap items-center gap-2 px-1">
			<input
				type="checkbox"
				bind:checked={isPublic}
				id="isPublic"
				name="isPublic"
				class="checkbox checkbox-sm"
			/>
			<label for="isPublic" class="text-base-content/70 text-sm">{t('note.new.publicLabel')}</label>
		</div>
	</form>
</div>
