<script lang="ts">
	import '../app.css';
	import Header from '$lib/components/Header.svelte';
	import Footer from '$lib/components/Footer.svelte';
	import type { LayoutData } from './$types';
	import type { Component } from 'svelte';
	import { untrack } from 'svelte';
	import { invalidateAll, goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { authClient } from '$lib/auth-client';
	import { setupOfflineSync } from '$lib/offline-queue';
	import { browser } from '$app/environment';

	// サイドバーのナビゲーション定義（アイコンはHeroicons outline 24x24 のパス）
	const navMain = [
		{
			href: '/home',
			label: 'タイムライン',
			icon: 'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z'
		},
		{
			href: '/home/encounters',
			label: '出会い',
			icon: 'M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456z'
		},
		{
			href: '/home/box',
			label: 'ノート一覧',
			icon: 'M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z'
		},
		{
			href: '/home/search',
			label: '検索',
			icon: 'M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z'
		},
		{
			href: '/home/tasklist',
			label: 'タスクリスト',
			icon: 'M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z'
		},
		{
			href: '/home/archive',
			label: 'アーカイブ',
			icon: 'M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z'
		},
		{
			href: '/home/trash',
			label: 'ゴミ箱',
			icon: 'M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0'
		},
		{
			href: '/home/media',
			label: 'メディア',
			icon: 'M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z'
		}
	];

	const navSettings = [
		{
			href: '/settings/account',
			label: 'アカウント設定',
			icon: 'M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z'
		},
		{
			href: '/settings/appearance',
			label: '外観設定',
			icon: 'M4.098 19.902a3.75 3.75 0 005.304 0l6.401-6.402M6.75 21A3.75 3.75 0 013 17.25V4.125C3 3.504 3.504 3 4.125 3h5.25c.621 0 1.125.504 1.125 1.125v4.072M6.75 21a3.75 3.75 0 003.75-3.75V8.197M6.75 21h13.125c.621 0 1.125-.504 1.125-1.125v-5.25c0-.621-.504-1.125-1.125-1.125h-4.072M10.5 8.197l2.88-2.88c.438-.439 1.15-.439 1.59 0l3.712 3.713c.44.44.44 1.152 0 1.59l-2.879 2.88M6.75 17.25h.008v.008H6.75v-.008z'
		},
		{
			href: '/settings/import',
			label: 'インポート',
			icon: 'M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 7.5 7.5 12M12 16.5V3'
		}
	];

	let { data, children }: { data: LayoutData; children: import('svelte').Snippet } = $props();

	const hideShell = $derived($page.url.pathname === '/' || $page.url.pathname.startsWith('/login'));

	let drawerChecked = $state(false);
	let waveSoundEnabled = $state(false);
	let audioElement = $state<HTMLAudioElement>();

	const themeMode = $derived(data.settings?.themeMode || 'system');
	const lightThemeId = $derived(data.settings?.lightThemeId || 'sazanami-days');
	const darkThemeId = $derived(data.settings?.darkThemeId || 'sazanami-night');
	const fontSetting = $derived(data.settings?.font || 'sans-serif');

	let createNoteId: string | null = $state(null);

	// サイドバーの折りたたみ（PCのみ・localStorageで保持）
	let sidebarCollapsed = $state(false);
	// Boxページから新規作成した下書きを、保存後にBoxへ移すためのID
	let pendingBoxMoveId: string | null = $state(null);
	const navItemClass = $derived(sidebarCollapsed ? 'lg:justify-center' : '');
	const navLabelClass = $derived(sidebarCollapsed ? 'lg:hidden' : '');

	$effect(() => {
		if (!browser) return;
		try {
			if (localStorage.getItem('sazanami:sidebar-collapsed') === '1') sidebarCollapsed = true;
		} catch {
			// localStorageが使えない環境では展開状態のまま
		}
	});

	function toggleSidebar() {
		sidebarCollapsed = !sidebarCollapsed;
		try {
			localStorage.setItem('sazanami:sidebar-collapsed', sidebarCollapsed ? '1' : '0');
		} catch {
			// 保存できなくても動作は継続する
		}
	}

	// 画像が読めないときは壊れた画像アイコンを出さず、要素ごと隠す
	// （外部URLの死んだリンクが多く、コンソールが404で埋まるのを緩和する）
	$effect(() => {
		if (!browser) return;
		const onError = (event: Event) => {
			const el = event.target;
			if (!(el instanceof HTMLImageElement)) return;
			el.classList.add('md-image-broken');
			el.setAttribute('data-broken', '1');
		};
		window.addEventListener('error', onError, true);
		return () => window.removeEventListener('error', onError, true);
	});

	// NoteModal は Tiptap/ProseMirror を含む巨大なチャンク（約1.6MB）を持つため、
	// 静的importせず「モーダルを開く時」にだけ動的importしてマウントする
	// （一覧ページ等の初期ロードから切り離す）。
	type NoteModalProps = { noteId?: string | null; onclose?: () => void };
	let NoteModalComponent = $state<Component<NoteModalProps> | null>(null);
	let noteModalLoadFailed = $state(false);

	$effect(() => {
		if (!createNoteId || NoteModalComponent || noteModalLoadFailed) return;
		import('$lib/components/NoteModal.svelte')
			.then((m) => {
				NoteModalComponent = m.default;
			})
			.catch((error) => {
				noteModalLoadFailed = true;
				console.error('Failed to load NoteModal', error);
			});
	});

	// モード切り替えを即時反映するためのローカルステート
	let currentThemeMode = $state((() => themeMode)());

	$effect(() => {
		// サーバーから渡された値が変わったら同期する（他タブや設定画面での変更用）
		untrack(() => {
			currentThemeMode = themeMode;
		});
	});

	// オフライン書き込みキューのセットアップ（オンライン復帰時に自動再送）
	$effect(() => {
		setupOfflineSync();
	});

	// オフライン同期の完了通知（トースト）
	let syncToast = $state('');
	let syncToastTimer: ReturnType<typeof setTimeout> | undefined;

	$effect(() => {
		if (typeof window === 'undefined') return;
		const handler = (e: Event) => {
			const detail = (e as CustomEvent<{ synced: number; failed: number; offline: boolean }>).detail;
			if (detail.offline) return;
			if (detail.synced > 0) {
				syncToast = `オフライン中の変更を ${detail.synced} 件同期しました`;
			} else if (detail.failed > 0) {
				syncToast = '同期に失敗した変更があります（再送を待っています）';
			}
			clearTimeout(syncToastTimer);
			syncToastTimer = setTimeout(() => {
				syncToast = '';
			}, 5000);
		};
		window.addEventListener('sazanami:sync-complete', handler);
		return () => {
			window.removeEventListener('sazanami:sync-complete', handler);
			clearTimeout(syncToastTimer);
		};
	});

	async function openCreateModal() {
		// 空のノートをサーバーに作成し、そのIDでNoteModalを開く
		try {
			const skipTimeline = $page.url.pathname !== '/home';
			// Boxはタイトル必須なので、下書きは必ずinboxで作る。
			// Boxから開いた場合は、保存後にタイトルが入っていればboxへ移す。
			const boxIntent =
				$page.url.pathname === '/home/box' || $page.url.pathname.startsWith('/home/note/');

			const response = await fetch('/api/notes', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ title: '', contentHtml: '', skipTimeline, status: 'inbox' })
			});

			if (response.ok) {
				const newNote = (await response.json()) as { id: string };
				createNoteId = newNote.id;
				pendingBoxMoveId = boxIntent ? newNote.id : null;
			} else {
				console.error('Failed to create draft note', await response.text());
			}
		} catch (error) {
			console.error('Error creating draft note', error);
		}
	}

	async function handleCloseCreateModal() {
		const noteId = createNoteId;
		const moveId = pendingBoxMoveId;
		createNoteId = null;
		pendingBoxMoveId = null;

		if (!moveId || !noteId) return;

		// Boxページから作った下書きは、タイトルが入っていればBoxへ移動する
		try {
			const res = await fetch(`/api/notes/${noteId}`);
			if (!res.ok) return;
			const note = (await res.json()) as { title?: string };
			if (!note.title || !note.title.trim()) return;

			await fetch(`/api/notes/${noteId}/status`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ status: 'box' })
			});
			await invalidateAll();
		} catch (error) {
			console.error('Error moving draft note to box', error);
		}
	}

	$effect(() => {
		if (audioElement) {
			if (waveSoundEnabled) {
				audioElement.play().catch((e) => {
					console.error('Failed to play wave sound:', e);
				});
			} else {
				audioElement.pause();
			}
		}
	});

	// テーマ適用ロジック
	// NOTE: isDarkModeはSSR/CSRのhydration mismatchを防ぐため、
	// 初期値はfalse（SSRと一致）にして、マウント後に実際の値に更新する。
	let isDarkMode = $state(false);

	$effect(() => {
		// クライアントサイドでのみダークモードを評価する
		if (currentThemeMode === 'system') {
			isDarkMode = window.matchMedia('(prefers-color-scheme: dark)').matches;
		} else {
			isDarkMode = currentThemeMode === 'dark';
		}
	});

	const activeThemeId = $derived(isDarkMode ? darkThemeId : lightThemeId);

	const themeInfo = $derived.by(() => {
		if (activeThemeId === 'sazanami-days' || activeThemeId === 'sazanami-night') {
			return { name: activeThemeId, custom: null };
		} else {
			const custom = data.userThemes.find((t) => t.id === activeThemeId) || null;
			return { name: isDarkMode ? 'sazanami-night' : 'sazanami-days', custom };
		}
	});

	$effect(() => {
		document.documentElement.setAttribute('data-theme', themeInfo.name);
	});

	// モード変更時にサーバーへ保存
	async function handleModeChange(e: Event) {
		const select = e.target as HTMLSelectElement;
		const newMode = select.value;
		currentThemeMode = newMode;

		const formData = new FormData();
		formData.append('themeMode', newMode);
		formData.append('lightThemeId', lightThemeId);
		formData.append('darkThemeId', darkThemeId);
		formData.append('font', fontSetting);

		await fetch('/settings/appearance?/saveSettings', {
			method: 'POST',
			body: formData
		});
		await invalidateAll();
	}

	const handleAuthClick = async () => {
		drawerChecked = false;

		if (data.session) {
			await authClient.signOut({
				fetchOptions: {
					onSuccess: () => {
						goto('/login');
					}
				}
			});
			await invalidateAll();
		} else {
			goto('/login');
		}
	};

	function handleGlobalKeydown(e: KeyboardEvent) {
		if (hideShell) return;

		const target = e.target as HTMLElement;
		const isInput =
			target.tagName === 'INPUT' ||
			target.tagName === 'TEXTAREA' ||
			target.tagName === 'SELECT' ||
			target.isContentEditable;

		if (!isInput && e.key === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey) {
			e.preventDefault();
			openCreateModal();
		}
	}
</script>

<svelte:window onkeydown={handleGlobalKeydown} />

<svelte:head>
	{#if fontSetting === 'Noto Sans JP'}
		<link rel="preconnect" href="https://fonts.googleapis.com" />
		<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
		<link
			href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@100..900&display=swap"
			rel="stylesheet"
		/>
		<style>
			:root {
				font-family: 'Noto Sans JP', sans-serif !important;
			}
		</style>
	{:else if fontSetting === 'serif'}
		<style>
			:root {
				font-family: serif !important;
			}
		</style>
	{:else if fontSetting === 'monospace'}
		<style>
			:root {
				font-family: monospace !important;
			}
		</style>
	{/if}

	{#if themeInfo.custom}
		<style>
			:root {
				--color-primary: {themeInfo.custom.primaryColor} !important;
				--color-secondary: {themeInfo.custom.secondaryColor} !important;
				--color-accent: {themeInfo.custom.accentColor} !important;
				--color-base-100: {themeInfo.custom.backgroundColor} !important;
				--color-base-contentHtml: {themeInfo.custom.textColor} !important;
			}
		</style>
	{/if}
</svelte:head>

<div class="drawer {!hideShell ? 'lg:drawer-open' : ''}">
	<input id="main-menu-drawer" type="checkbox" class="drawer-toggle" bind:checked={drawerChecked} />
	<div class="drawer-content bg-base-300 flex min-h-screen flex-col items-center">
		<div
			class="bg-base-100 relative flex h-[100dvh] w-full flex-col shadow-xl {hideShell
				? 'max-w-md'
				: 'lg:max-w-4xl'}"
		>
			{#if !hideShell}
				<Header user={data.user} />
			{/if}

			<main class="relative w-full flex-grow overflow-y-auto">
				{@render children()}
			</main>

			{#if syncToast}
				<div
					class="toast toast-top toast-center z-50"
					role="status"
					aria-live="polite"
				>
					<div class="alert alert-success shadow-lg">
						<span>{syncToast}</span>
					</div>
				</div>
			{/if}

			{#if !hideShell}
				<Footer />

				<button
					onclick={() => openCreateModal()}
					class="btn btn-circle btn-primary btn-lg absolute right-4 bottom-20 z-20 shadow-lg lg:bottom-6"
					aria-label="Create Note"
				>
					<!-- add -->
					<svg
						xmlns="http://www.w3.org/2000/svg"
						height="24"
						viewBox="0 0 24 24"
						width="24"
						fill="currentColor"
					>
						<path d="M0 0h24v24H0V0z" fill="none" />
						<path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" />
					</svg>
				</button>
			{/if}
		</div>
	</div>
	{#if !hideShell}
		<div class="drawer-side z-30">
			<label for="main-menu-drawer" aria-label="close sidebar" class="drawer-overlay"></label>
			<ul
				class="menu bg-base-200 text-base-content min-h-full w-80 gap-1 p-4 transition-all duration-200 {sidebarCollapsed
					? 'lg:w-20 lg:px-2'
					: 'lg:w-72'}"
			>
				<!-- 折りたたみトグル（PCのみ） -->
				<li class="hidden lg:block">
					<button
						type="button"
						class="justify-start {navItemClass}"
						onclick={toggleSidebar}
						title={sidebarCollapsed ? 'サイドバーを開く' : 'サイドバーを折りたたむ'}
						aria-label={sidebarCollapsed ? 'サイドバーを開く' : 'サイドバーを折りたたむ'}
						aria-expanded={!sidebarCollapsed}
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							fill="none"
							viewBox="0 0 24 24"
							stroke-width="1.5"
							stroke="currentColor"
							class="h-5 w-5 shrink-0"
						>
							{#if sidebarCollapsed}
								<path stroke-linecap="round" stroke-linejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25H12" />
							{:else}
								<path stroke-linecap="round" stroke-linejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5M3.75 17.25h16.5M9 4.5v15" />
							{/if}
						</svg>
						<span class={navLabelClass}>{sidebarCollapsed ? '' : '折りたたむ'}</span>
					</button>
				</li>
				<div class="divider my-1 hidden lg:flex"></div>

				{#if data.user}
					{#each navMain as item (item.href)}
						<li>
							<a
								href={item.href}
								class="justify-start {navItemClass}"
								class:menu-active={$page.url.pathname === item.href}
								title={item.label}
							>
								<svg
									xmlns="http://www.w3.org/2000/svg"
									fill="none"
									viewBox="0 0 24 24"
									stroke-width="1.5"
									stroke="currentColor"
									class="h-5 w-5 shrink-0"
									aria-hidden="true"
								>
									<path stroke-linecap="round" stroke-linejoin="round" d={item.icon} />
								</svg>
								<span class={navLabelClass}>{item.label}</span>
							</a>
						</li>
					{/each}
					<div class="divider my-1"></div>
					{#each navSettings as item (item.href)}
						<li>
							<a
								href={item.href}
								class="justify-start {navItemClass}"
								class:menu-active={$page.url.pathname === item.href}
								title={item.label}
							>
								<svg
									xmlns="http://www.w3.org/2000/svg"
									fill="none"
									viewBox="0 0 24 24"
									stroke-width="1.5"
									stroke="currentColor"
									class="h-5 w-5 shrink-0"
									aria-hidden="true"
								>
									<path stroke-linecap="round" stroke-linejoin="round" d={item.icon} />
								</svg>
								<span class={navLabelClass}>{item.label}</span>
							</a>
						</li>
					{/each}
				{/if}
				<div class="divider my-1 {sidebarCollapsed ? 'lg:hidden' : ''}"></div>
				<li class={sidebarCollapsed ? 'lg:hidden' : ''}>
					<div class="form-control">
						<label class="label cursor-pointer p-0" for="drawerThemeMode">
							<span class="label-text">テーマモード</span>
						</label>
						<select
							id="drawerThemeMode"
							class="select select-bordered select-sm mt-2 w-full"
							bind:value={currentThemeMode}
							onchange={handleModeChange}
						>
							<option value="system">システム同期 (System)</option>
							<option value="light">ライト (Light)</option>
							<option value="dark">ダーク (Dark)</option>
						</select>
					</div>
				</li>
				<li class="mt-4 {sidebarCollapsed ? 'lg:hidden' : ''}">
					<div class="flex items-center justify-between p-0">
						<span class="label-text">Wave Sound</span>
						<input type="checkbox" class="toggle toggle-sm" bind:checked={waveSoundEnabled} />
					</div>
				</li>
				<li class="mt-4">
					{#if data.session}
						<button
							class="btn btn-ghost btn-sm {sidebarCollapsed ? 'lg:btn-square lg:btn-ghost' : ''}"
							onclick={handleAuthClick}
							title="Sign out"
						>
							<span class={sidebarCollapsed ? 'lg:hidden' : ''}>Sign out</span>
							{#if sidebarCollapsed}
								<svg
									xmlns="http://www.w3.org/2000/svg"
									fill="none"
									viewBox="0 0 24 24"
									stroke-width="1.5"
									stroke="currentColor"
									class="hidden h-5 w-5 shrink-0 lg:block"
									aria-hidden="true"
								>
									<path
										stroke-linecap="round"
										stroke-linejoin="round"
										d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15M12 9l-3 3m0 0l3 3m-3-3h12.75"
									/>
								</svg>
							{/if}
						</button>
					{:else}
						<button class="btn btn-ghost btn-sm" onclick={handleAuthClick}>Sign in</button>
					{/if}
				</li>
			</ul>
		</div>
	{/if}
</div>

{#if NoteModalComponent}
	<NoteModalComponent noteId={createNoteId} onclose={handleCloseCreateModal} />
{:else if createNoteId}
	<!-- 初回オープン時のみ数十〜数百msの読み込みが入る -->
	<div
		class="pointer-events-none fixed inset-0 z-50 flex items-center justify-center"
		role="status"
		aria-live="polite"
	>
		<span class="loading loading-spinner loading-md text-primary" aria-label="読み込み中"></span>
	</div>
{/if}

<audio bind:this={audioElement} src="/sazanami-loop.mp3" loop></audio>
