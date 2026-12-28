<script lang="ts">
	import Header from '$lib/components/Header.svelte';
	import Footer from '$lib/components/Footer.svelte';
	import LangButton from '$lib/components/LangButton.svelte';
	import RightSidebar from '$lib/components/RightSidebar.svelte';
	import type { SidebarActivity } from '$lib/utils/right-sidebar';
	import { t } from '$lib/i18n/t.svelte';
	import type { LayoutData } from './$types';
	import { invalidateAll, goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { authClient } from '$lib/auth-client';
	import { setupOfflineSync } from '$lib/offline-queue';
	import { browser } from '$app/environment';
	import { isDarkModeFor, resolveThemeName } from '$lib/utils/theme';
	import { normalizeFontSetting } from '$lib/utils/font';
	import {
		DEFAULT_WAVE_SOUND_ID,
		DEFAULT_WAVE_SOUND_VOLUME,
		WAVE_SOUNDS,
		loadWaveSoundSettings,
		resolveWaveSound,
		saveWaveSoundSettings,
		waveSoundVolumeToGain
	} from '$lib/utils/wave-sound';

	// サイドバーのナビゲーション定義（アイコンはHeroicons outline 24x24 のパス）
	const navMain = $derived([
		{
			href: '/home',
			label: t('core.nav.timeline'),
			icon: 'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z'
		},
		{
			href: '/home/encounters',
			label: t('core.nav.encounters'),
			icon: 'M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456z'
		},
		{
			href: '/home/box',
			label: t('core.nav.boxList'),
			icon: 'M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z'
		},
		{
			href: '/home/tags',
			label: t('core.nav.tags'),
			icon: 'M9.568 3H5.25A2.25 2.25 0 003 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 005.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 009.568 3zM6 6h.008v.008H6V6z'
		},
		{
			href: '/home/search',
			label: t('core.nav.search'),
			icon: 'M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z'
		},
		{
			href: '/home/tasklist',
			label: t('core.nav.tasklist'),
			icon: 'M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z'
		},
		{
			href: '/home/archive',
			label: t('core.nav.archive'),
			icon: 'M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z'
		},
		{
			href: '/home/trash',
			label: t('core.nav.trash'),
			icon: 'M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0'
		},
		{
			href: '/home/media',
			label: t('core.nav.media'),
			icon: 'M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z'
		},
		{
			href: '/home/activity',
			label: t('core.nav.activity'),
			icon: 'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z'
		},
		{
			href: '/explore',
			label: t('core.nav.explore'),
			icon: 'M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z'
		}
	]);

	const navSettings = $derived([
		{
			// アカウント・外観などの設定は /settings 配下のタブで切り替えるため、メニューは1項目にまとめる
			href: '/settings/account',
			label: t('core.nav.settings'),
			icon: 'M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 010 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 010-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28zM15 12a3 3 0 11-6 0 3 3 0 016 0z',
			match: (pathname: string) => pathname.startsWith('/settings')
		}
	]);

	let { data, children }: { data: LayoutData; children: import('svelte').Snippet } = $props();

	// 右サイドバーのデータ。通常は (app)/+layout.server.ts の sidebar。
	// /home/activity だけは重複取得を避け、ページの activity から組み立てる。
	const sidebarData = $derived.by<SidebarActivity | null>(() => {
		if (data.sidebar) return data.sidebar;
		const activity = (
			$page.data as {
				activity?: Partial<SidebarActivity>;
			}
		).activity;
		if (activity?.today && activity.streak) {
			return {
				today: activity.today,
				dailyCounts: activity.dailyCounts ?? {},
				streak: activity.streak
			};
		}
		return null;
	});

	let drawerChecked = $state(false);
	let audioElement = $state<HTMLAudioElement>();
	// Wave Sound（環境音）の設定。localStorage に保存し、SSR では既定値のまま描画する
	let waveSoundEnabled = $state(false);
	let waveSoundId = $state(DEFAULT_WAVE_SOUND_ID);
	let waveSoundVolume = $state(DEFAULT_WAVE_SOUND_VOLUME);
	// 復元が終わるまでは保存しない（既定値で保存済みの設定を上書きしないため）
	let waveSoundLoaded = $state(false);
	let waveSoundDialog = $state<HTMLDialogElement>();
	const currentWaveSound = $derived(resolveWaveSound(waveSoundId));

	// テーマモード切替で「保存を待たずに」色を変えるための元値。
	// 実際のテーマ適用はルートレイアウト（+layout.svelte）が持つ。
	const broadcastMode = $derived(Boolean(data.settings?.broadcastMode));
	const themeMode = $derived(data.settings?.themeMode || 'system');
	const lightThemeId = $derived(data.settings?.lightThemeId || 'sazanami-days');
	const darkThemeId = $derived(data.settings?.darkThemeId || 'sazanami-night');

	// サイドバーの折りたたみ（PCのみ・localStorageで保持）
	let sidebarCollapsed = $state(false);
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

	// 画像のエラー処理とテーマ適用はルートレイアウト（+layout.svelte）が担う。

	// モード切り替えを即時反映するためのローカル上書き（保存が終わったらサーバー値に戻す）
	let themeModeOverride = $state<string | null>(null);
	const currentThemeMode = $derived(themeModeOverride ?? themeMode);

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
			const detail = (e as CustomEvent<{ synced: number; failed: number; offline: boolean }>)
				.detail;
			if (detail.offline) return;
			if (detail.synced > 0) {
				syncToast = t('core.layout.syncSuccess', { count: detail.synced });
			} else if (detail.failed > 0) {
				syncToast = t('core.layout.syncFailed');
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

	// Wave Sound の設定（音源・音量・ON/OFF）を localStorage から復元する。
	// サイドバーの折りたたみと同じく、ハイドレーション後に反映する（SSR では既定値）
	$effect(() => {
		if (!browser) return;
		const saved = loadWaveSoundSettings();
		waveSoundId = saved.soundId;
		waveSoundVolume = saved.volume;
		waveSoundEnabled = saved.enabled;
		waveSoundLoaded = true;
	});

	// 変更を localStorage に保存する（復元前に既定値で上書きしない）
	$effect(() => {
		if (!browser || !waveSoundLoaded) return;
		saveWaveSoundSettings({
			enabled: waveSoundEnabled,
			soundId: waveSoundId,
			volume: waveSoundVolume
		});
	});

	// 自動再生がブロックされた時（リロード直後など）は、最初の操作で再生をやり直す
	let waveResumeBound = false;
	function resumeWaveSoundOnGesture() {
		if (waveResumeBound) return;
		waveResumeBound = true;
		const retry = () => {
			waveResumeBound = false;
			document.removeEventListener('pointerdown', retry);
			document.removeEventListener('keydown', retry);
			if (waveSoundEnabled) audioElement?.play().catch(() => {});
		};
		document.addEventListener('pointerdown', retry);
		document.addEventListener('keydown', retry);
	}

	function playWaveSound() {
		const audio = audioElement;
		if (!audio) return;
		const played = audio.play();
		played?.catch(() => {
			// ユーザー操作が無いと再生できないのは仕様（故障ではない）→ 操作時に再試行する
			resumeWaveSoundOnGesture();
		});
	}

	// 音源の切り替え・音量・再生/停止を <audio> に反映する
	$effect(() => {
		const audio = audioElement;
		if (!audio) return;
		const sound = currentWaveSound;
		const enabled = waveSoundEnabled;
		audio.volume = waveSoundVolumeToGain(waveSoundVolume);
		// 再生前に音源を確実に切り替える（マークアップの src 属性も同じ値に更新される）
		if (audio.getAttribute('src') !== sound.src) audio.setAttribute('src', sound.src);
		if (enabled) {
			playWaveSound();
		} else {
			audio.pause();
		}
	});

	function openWaveSoundPanel() {
		const dialog = waveSoundDialog;
		if (!dialog) return;
		if (typeof dialog.showModal === 'function') dialog.showModal();
		else dialog.setAttribute('open', '');
	}

	// モード変更時にサーバーへ保存
	async function handleModeChange(e: Event) {
		const select = e.target as HTMLSelectElement;
		const newMode = select.value;
		themeModeOverride = newMode;

		// 保存の往復を待たずに切り替える（サーバー値が届いたらルートレイアウトが再適用する）
		if (browser) {
			const isDark = isDarkModeFor(
				newMode,
				window.matchMedia('(prefers-color-scheme: dark)').matches
			);
			document.documentElement.setAttribute(
				'data-theme',
				resolveThemeName(isDark, lightThemeId, darkThemeId).name
			);
		}

		const formData = new FormData();
		formData.append('themeMode', newMode);
		formData.append('lightThemeId', lightThemeId);
		formData.append('darkThemeId', darkThemeId);
		formData.append('font', normalizeFontSetting(data.settings?.font));

		await fetch('/settings/appearance?/saveSettings', {
			method: 'POST',
			body: formData
		});
		await invalidateAll();
		// 保存済みのサーバー値を正とする
		themeModeOverride = null;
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
</script>

<div class="drawer lg:drawer-open">
	<input id="main-menu-drawer" type="checkbox" class="drawer-toggle" bind:checked={drawerChecked} />
	<div class="drawer-content bg-base-100 flex h-[100dvh] w-full flex-col items-center">
		{#if broadcastMode}
			<div
				class="bg-primary text-primary-content sticky top-0 z-20 flex h-7 w-full shrink-0 items-center justify-center gap-1.5 px-3 text-xs font-bold"
				data-testid="broadcast-banner"
			>
				<span
					class="bg-primary-content h-2 w-2 shrink-0 animate-pulse rounded-full motion-reduce:animate-none"
					aria-hidden="true"
				></span>
				<span class="truncate">{t('core.layout.broadcastBanner')}</span>
			</div>
		{/if}
		<div class="flex min-h-0 w-full flex-1 justify-center">
			<div class="bg-base-100 relative flex h-full min-h-0 w-full flex-col lg:max-w-3xl">
				<Header user={data.user} />

				<main class="relative w-full flex-grow overflow-y-auto">
					{@render children()}
				</main>

				{#if syncToast}
					<div class="toast toast-top toast-center z-50" role="status" aria-live="polite">
						<div class="alert alert-success shadow-lg">
							<span>{syncToast}</span>
						</div>
					</div>
				{/if}

				<Footer />
			</div>

			<!-- 右サイドバー（広いデスクトップのみ・3カラム目） -->
			{#if data.user && sidebarData}
				<aside
					class="bg-base-200 border-base-200 hidden h-full w-56 shrink-0 flex-col overflow-y-auto border-l p-3 xl:flex 2xl:w-64"
					aria-label={t('core.sidebar.rightSidebarAria')}
					data-testid="right-sidebar"
				>
					<RightSidebar data={sidebarData} />
				</aside>
			{/if}
		</div>
	</div>
	<div class="drawer-side z-30">
		<label for="main-menu-drawer" aria-label={t('core.sidebar.closeOverlay')} class="drawer-overlay"
		></label>
		<ul
			class="menu bg-base-200 text-base-content h-full w-80 flex-nowrap gap-1 overflow-y-auto p-4 transition-all duration-200 {sidebarCollapsed
				? 'lg:w-20 lg:px-2'
				: 'lg:w-72'}"
		>
			<!-- 折りたたみトグル（PCのみ） -->
			<li class="hidden lg:block">
				<button
					type="button"
					class="justify-start {navItemClass}"
					onclick={toggleSidebar}
					title={sidebarCollapsed ? t('core.sidebar.expandAria') : t('core.sidebar.collapseAria')}
					aria-label={sidebarCollapsed
						? t('core.sidebar.expandAria')
						: t('core.sidebar.collapseAria')}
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
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25H12"
							/>
						{:else}
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								d="M3.75 6.75h16.5M3.75 12h16.5M3.75 17.25h16.5M9 4.5v15"
							/>
						{/if}
					</svg>
					<span class={navLabelClass}>{sidebarCollapsed ? '' : t('core.sidebar.collapse')}</span>
				</button>
			</li>
			<div class="divider my-1 hidden lg:flex"></div>

			{#if data.user}
				{#each navMain as item (item.href)}
					<li>
						<a
							href={item.href}
							class="justify-start font-bold {navItemClass}"
							class:menu-active={$page.url.pathname === item.href}
							title={item.label}
							onclick={() => (drawerChecked = false)}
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
							class="justify-start font-bold {navItemClass}"
							class:menu-active={item.match($page.url.pathname)}
							title={item.label}
							onclick={() => (drawerChecked = false)}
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
						<span class="label-text">{t('core.sidebar.themeMode')}</span>
					</label>
					<select
						id="drawerThemeMode"
						class="select select-bordered select-sm mt-2 w-full"
						value={currentThemeMode}
						onchange={handleModeChange}
					>
						<option value="system">{t('core.sidebar.themeSystem')}</option>
						<option value="light">{t('core.sidebar.themeLight')}</option>
						<option value="dark">{t('core.sidebar.themeDark')}</option>
					</select>
				</div>
			</li>
			<li class="mt-4 {sidebarCollapsed ? 'lg:hidden' : ''}" data-testid="wave-sound-controls">
				{@render waveSoundControls('sidebar')}
			</li>
			<!-- 折りたたみ時（PCのみ）はアイコンだけ出し、押すと設定パネルを開く -->
			<li class="mt-4 {sidebarCollapsed ? 'hidden lg:flex lg:justify-center' : 'hidden'}">
				<button
					type="button"
					class="btn btn-ghost btn-sm btn-square {waveSoundEnabled ? 'text-primary' : ''}"
					title={t('core.waveSound.settingsAria')}
					aria-label={t('core.waveSound.settingsAria')}
					onclick={openWaveSoundPanel}
					data-testid="wave-sound-open"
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
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							d="M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z"
						/>
					</svg>
				</button>
			</li>
			<li class="mt-4 {sidebarCollapsed ? 'lg:flex lg:flex-row lg:justify-center' : ''}">
				{#if data.session}
					<button
						class="btn btn-ghost btn-sm {sidebarCollapsed ? 'lg:btn-square lg:btn-md' : ''}"
						onclick={handleAuthClick}
						title={t('core.sidebar.signOut')}
						aria-label={t('core.sidebar.signOut')}
					>
						<span class={sidebarCollapsed ? 'lg:hidden' : ''}>{t('core.sidebar.signOut')}</span>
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
					<button class="btn btn-ghost btn-sm" onclick={handleAuthClick}
						>{t('core.sidebar.signIn')}</button
					>
				{/if}
			</li>
			<li class="mt-4">
				<LangButton collapsed={sidebarCollapsed} />
			</li>
		</ul>
	</div>
</div>

{#snippet waveSoundControls(prefix: string)}
	<!-- DaisyUI の .menu は li > * に align-items:center を当てるので items-stretch で打ち消す -->
	<div class="flex flex-col items-stretch gap-2">
		<div class="flex w-full items-center justify-between gap-2 p-0">
			<label class="label-text cursor-pointer" for="{prefix}-wave-sound-enabled"
				>{t('core.sidebar.waveSound')}</label
			>
			<input
				id="{prefix}-wave-sound-enabled"
				type="checkbox"
				class="toggle toggle-sm"
				bind:checked={waveSoundEnabled}
				data-testid="wave-sound-toggle"
			/>
		</div>
		<select
			id="{prefix}-wave-sound-source"
			class="select select-bordered select-sm w-full"
			aria-label={t('core.waveSound.soundLabel')}
			bind:value={waveSoundId}
			data-testid="wave-sound-select"
		>
			{#each WAVE_SOUNDS as sound (sound.id)}
				<option value={sound.id}>{t(sound.labelKey)}</option>
			{/each}
		</select>
		<div class="flex items-center gap-2">
			<svg
				xmlns="http://www.w3.org/2000/svg"
				fill="none"
				viewBox="0 0 24 24"
				stroke-width="1.5"
				stroke="currentColor"
				class="h-4 w-4 shrink-0 opacity-70"
				aria-hidden="true"
			>
				<path
					stroke-linecap="round"
					stroke-linejoin="round"
					d="M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z"
				/>
			</svg>
			<input
				id="{prefix}-wave-sound-volume"
				type="range"
				min="0"
				max="100"
				step="1"
				class="range range-xs flex-1"
				aria-label={t('core.waveSound.volumeLabel')}
				bind:value={waveSoundVolume}
				data-testid="wave-sound-volume"
			/>
			<span class="w-9 text-right text-xs tabular-nums" data-testid="wave-sound-volume-value"
				>{waveSoundVolume}%</span
			>
		</div>
	</div>
{/snippet}

<!-- 折りたたみ時の Wave Sound 設定パネル（モーダル） -->
<dialog
	bind:this={waveSoundDialog}
	class="modal modal-bottom sm:modal-middle"
	aria-label={t('core.waveSound.settingsAria')}
>
	<div class="modal-box max-w-sm">
		<h3 class="mb-3 text-lg font-bold">{t('core.sidebar.waveSound')}</h3>
		{@render waveSoundControls('dialog')}
		<div class="modal-action">
			<form method="dialog">
				<button class="btn btn-sm">{t('core.waveSound.close')}</button>
			</form>
		</div>
	</div>
	<form method="dialog" class="modal-backdrop">
		<button>{t('core.waveSound.close')}</button>
	</form>
</dialog>

<audio bind:this={audioElement} src={currentWaveSound.src} loop></audio>
