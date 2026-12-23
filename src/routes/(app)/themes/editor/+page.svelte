<script lang="ts">
	import {
		THEME_COLOR_KEYS,
		isValidThemeColor,
		stringifyThemeJson,
		themeColorsToCssDeclarations,
		themeJsonFileName,
		type ThemeColorKey,
		type ThemeColors
	} from '$lib/utils/theme-json';

	// 初期値は Sazanami Days 相当の色
	const DAYS_COLORS: Record<ThemeColorKey, string> = {
		base100: '#fcfbf9',
		base200: '#f5f4f1',
		base300: '#e6e4df',
		baseContent: '#2e2e2e',
		primary: '#81d5ce',
		primaryContent: '#00504c',
		secondary: '#a9cbe8',
		secondaryContent: '#1c3d5a',
		accent: '#f3b6cf',
		accentContent: '#6b2145',
		neutral: '#2b2b2b',
		neutralContent: '#f9f9f9',
		info: '#6b8afd',
		infoContent: '#0b1a4d',
		success: '#7ad47f',
		successContent: '#0b3d1a',
		warning: '#f5c85c',
		warningContent: '#4a3300',
		error: '#ef6b6b',
		errorContent: '#4a0b0b'
	};

	// Sazanami Night 相当の色（プリセット）
	const NIGHT_COLORS: Record<ThemeColorKey, string> = {
		base100: '#1f2e3d',
		base200: '#2f4254',
		base300: '#3d566b',
		baseContent: '#d8f3ef',
		primary: '#1f8f89',
		primaryContent: '#e6fffb',
		secondary: '#2f6fa8',
		secondaryContent: '#e8f4ff',
		accent: '#c4457a',
		accentContent: '#ffeaf3',
		neutral: '#1c1917',
		neutralContent: '#f9f9f9',
		info: '#4f6ff0',
		infoContent: '#e8edff',
		success: '#3fa35b',
		successContent: '#eaffef',
		warning: '#c99a3a',
		warningContent: '#fff8e6',
		error: '#d9534f',
		errorContent: '#ffecec'
	};

	const COLOR_GROUPS: Array<{
		label: string;
		keys: Array<{ key: ThemeColorKey; label: string }>;
	}> = [
		{
			label: 'ベース（背景・文字）',
			keys: [
				{ key: 'base100', label: 'base100' },
				{ key: 'base200', label: 'base200' },
				{ key: 'base300', label: 'base300' },
				{ key: 'baseContent', label: 'baseContent' }
			]
		},
		{
			label: 'プライマリー / セカンダリー / アクセント',
			keys: [
				{ key: 'primary', label: 'primary' },
				{ key: 'primaryContent', label: 'primaryContent' },
				{ key: 'secondary', label: 'secondary' },
				{ key: 'secondaryContent', label: 'secondaryContent' },
				{ key: 'accent', label: 'accent' },
				{ key: 'accentContent', label: 'accentContent' }
			]
		},
		{
			label: 'ニュートラル',
			keys: [
				{ key: 'neutral', label: 'neutral' },
				{ key: 'neutralContent', label: 'neutralContent' }
			]
		},
		{
			label: 'ステータス',
			keys: [
				{ key: 'info', label: 'info' },
				{ key: 'infoContent', label: 'infoContent' },
				{ key: 'success', label: 'success' },
				{ key: 'successContent', label: 'successContent' },
				{ key: 'warning', label: 'warning' },
				{ key: 'warningContent', label: 'warningContent' },
				{ key: 'error', label: 'error' },
				{ key: 'errorContent', label: 'errorContent' }
			]
		}
	];

	let themeName = $state('マイテーマ');
	let colors = $state<Record<ThemeColorKey, string>>({ ...DAYS_COLORS });
	let jsonOutput = $state<HTMLTextAreaElement>();
	let copyMessage = $state('');
	let copyTimer: ReturnType<typeof setTimeout> | undefined;

	// 不正な値はプレビュー・JSONから除外する（取り込み側でも同じ検証をする）
	const validColors = $derived.by(() => {
		const result: ThemeColors = {};
		for (const key of THEME_COLOR_KEYS) {
			const value = colors[key];
			if (isValidThemeColor(value)) result[key] = value.trim();
		}
		return result;
	});

	const invalidKeys = $derived(THEME_COLOR_KEYS.filter((key) => !isValidThemeColor(colors[key])));

	const previewStyle = $derived(themeColorsToCssDeclarations(validColors));

	const themeJson = $derived(
		stringifyThemeJson({ name: themeName.trim() || 'マイテーマ', colors: validColors })
	);

	const fileName = $derived(themeJsonFileName(themeName));

	function toPickerColor(value: string): string {
		const trimmed = value.trim();
		if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
		if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
			return (
				'#' +
				[...trimmed.slice(1)]
					.map((ch) => ch + ch)
					.join('')
					.toLowerCase()
			);
		}
		return '#000000';
	}

	function applyPreset(preset: Record<ThemeColorKey, string>) {
		colors = { ...preset };
	}

	function resetColors() {
		applyPreset(DAYS_COLORS);
	}

	async function copyJson() {
		try {
			if (navigator.clipboard?.writeText) {
				await navigator.clipboard.writeText(themeJson);
			} else {
				jsonOutput?.select();
				const ok = document.execCommand('copy');
				if (!ok) throw new Error('copy failed');
			}
			copyMessage = 'コピーしました';
		} catch {
			copyMessage = 'コピーに失敗しました。JSON欄を選択してコピーしてください。';
		}
		clearTimeout(copyTimer);
		copyTimer = setTimeout(() => {
			copyMessage = '';
		}, 3000);
	}

	function downloadJson() {
		const blob = new Blob([themeJson], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const link = document.createElement('a');
		link.href = url;
		link.download = fileName;
		document.body.appendChild(link);
		link.click();
		link.remove();
		URL.revokeObjectURL(url);
	}
</script>

<svelte:head>
	<title>テーマエディタ | Sazanami</title>
</svelte:head>

<div class="p-4 pb-24 lg:pb-8">
	<div class="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
		<div>
			<a class="link link-hover text-base-content/60 text-sm" href="/settings/appearance">
				← 外観設定に戻る
			</a>
			<h1 class="mt-1 text-2xl font-bold">テーマエディタ</h1>
			<p class="text-base-content/70 mt-1 text-sm">
				色を選ぶと右のプレビューが即時に変わります。完了したらテーマJSONをコピーまたはダウンロードして、外観設定の「テーマをJSONで追加」から保存できます。
			</p>
		</div>
	</div>

	<div class="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
		<!-- 色選び -->
		<section class="card bg-base-100 border-base-200/70 rounded-box border shadow">
			<div class="card-body gap-4 p-4 sm:p-6">
				<div class="form-control w-full">
					<label class="label" for="theme-name">
						<span class="label-text font-medium">テーマ名</span>
					</label>
					<input
						id="theme-name"
						type="text"
						bind:value={themeName}
						maxlength="100"
						placeholder="例: マイテーマ"
						class="input input-bordered w-full"
					/>
				</div>

				<div class="flex flex-wrap gap-2">
					<button
						type="button"
						class="btn btn-outline btn-xs"
						onclick={() => applyPreset(DAYS_COLORS)}
					>
						Sazanami Days を読み込む
					</button>
					<button
						type="button"
						class="btn btn-outline btn-xs"
						onclick={() => applyPreset(NIGHT_COLORS)}
					>
						Sazanami Night を読み込む
					</button>
					<button type="button" class="btn btn-ghost btn-xs" onclick={resetColors}>
						初期値に戻す
					</button>
				</div>

				{#each COLOR_GROUPS as group (group.label)}
					<div class="space-y-2">
						<h2 class="text-base-content/70 text-sm font-semibold">{group.label}</h2>
						<div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
							{#each group.keys as field (field.key)}
								<div class="input input-bordered input-sm flex items-center gap-2">
									<input
										type="color"
										value={toPickerColor(colors[field.key])}
										oninput={(e) => (colors[field.key] = e.currentTarget.value)}
										class="h-6 w-6 shrink-0 cursor-pointer border-0 bg-transparent p-0"
										aria-label="{field.label} のカラーピッカー"
									/>
									<span class="w-24 shrink-0 truncate font-mono text-xs">{field.label}</span>
									<input
										type="text"
										value={colors[field.key]}
										oninput={(e) => (colors[field.key] = e.currentTarget.value)}
										class="min-w-0 flex-1 bg-transparent font-mono text-xs outline-none"
										spellcheck="false"
										aria-label="{field.label} の色の値"
									/>
								</div>
							{/each}
						</div>
					</div>
				{/each}

				{#if invalidKeys.length > 0}
					<p class="text-error text-xs" role="alert">
						色の形式が正しくない項目はプレビューとJSONから除外されます: {invalidKeys.join(', ')}
					</p>
				{/if}
			</div>
		</section>

		<!-- プレビューとJSON出力 -->
		<div class="space-y-6">
			<section class="card bg-base-100 border-base-200/70 rounded-box border shadow">
				<div class="card-body gap-3 p-4 sm:p-6">
					<h2 class="font-bold">プレビュー</h2>
					<div class="rounded-box border-base-300 border p-4" style={previewStyle}>
						<div class="bg-base-200 rounded-lg p-4">
							<div class="flex items-center justify-between gap-2">
								<span class="font-bold">Sazanami</span>
								<span class="badge badge-primary">Primary</span>
							</div>
							<div class="card bg-base-100 border-base-300 mt-3 border shadow">
								<div class="card-body gap-3 p-4">
									<h3 class="card-title text-base">サンプルカード</h3>
									<p class="text-sm opacity-80">
										base-100 のカードに base-content の本文が表示されます。
									</p>
									<div class="flex flex-wrap gap-2">
										<button type="button" class="btn btn-primary btn-sm">Primary</button>
										<button type="button" class="btn btn-secondary btn-sm">Secondary</button>
										<button type="button" class="btn btn-accent btn-sm">Accent</button>
										<button type="button" class="btn btn-neutral btn-sm">Neutral</button>
									</div>
									<div class="flex flex-wrap gap-2">
										<span class="badge badge-info">Info</span>
										<span class="badge badge-success">Success</span>
										<span class="badge badge-warning">Warning</span>
										<span class="badge badge-error">Error</span>
									</div>
									<div class="alert alert-info text-sm">
										<span>info アラートの例</span>
									</div>
									<div class="alert alert-success text-sm">
										<span>success アラートの例</span>
									</div>
									<div class="alert alert-warning text-sm">
										<span>warning アラートの例</span>
									</div>
									<div class="alert alert-error text-sm">
										<span>error アラートの例</span>
									</div>
									<div class="input input-bordered input-sm flex items-center text-sm">
										入力欄の例
									</div>
								</div>
							</div>
						</div>
					</div>
				</div>
			</section>

			<section class="card bg-base-100 border-base-200/70 rounded-box border shadow">
				<div class="card-body gap-3 p-4 sm:p-6">
					<div class="flex flex-wrap items-center justify-between gap-2">
						<h2 class="font-bold">テーマJSON</h2>
						<div class="flex flex-wrap gap-2">
							<button type="button" class="btn btn-primary btn-sm" onclick={copyJson}>
								コピー
							</button>
							<button type="button" class="btn btn-outline btn-sm" onclick={downloadJson}>
								ダウンロード
							</button>
						</div>
					</div>
					{#if copyMessage}
						<p
							class="text-xs {copyMessage === 'コピーしました' ? 'text-success' : 'text-error'}"
							role="status"
						>
							{copyMessage}
						</p>
					{/if}
					<textarea
						bind:this={jsonOutput}
						readonly
						value={themeJson}
						rows="18"
						class="textarea textarea-bordered w-full font-mono text-xs"
						aria-label="生成されたテーマJSON"
					></textarea>
					<p class="text-base-content/50 text-xs">
						ファイル名: {fileName} ／ 外観設定の「テーマをJSONで追加」に貼り付けるか、このファイルを選択して保存してください。
					</p>
				</div>
			</section>
		</div>
	</div>
</div>
