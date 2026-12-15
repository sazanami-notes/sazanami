<script lang="ts">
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
				exportError = `エクスポートに失敗しました（${res.status}）`;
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
			exportError = 'エクスポートに失敗しました（通信エラー）';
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
					message: data.message ?? '失敗'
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
				message: '通信エラーで失敗しました'
			};
		} finally {
			importing = false;
		}
	}
</script>

<h1 class="mb-6 text-2xl font-bold">エクスポート・バックアップ (Export)</h1>

<div class="space-y-10">
	<section class="bg-base-200 space-y-4 rounded-lg p-6">
		<h2 class="text-xl font-semibold">エクスポート</h2>

		<div class="space-y-3">
			<div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<div class="font-medium">Sazanami形式（JSON）</div>
					<div class="text-base-content/70 text-sm">
						全ノートの本文・状態・タグ・公開設定・返信関係をそのまま保存。下のインポートで復元でき、Dev版と本番の行き来やバックアップに使えます。
					</div>
				</div>
				<button
					type="button"
					class="btn btn-primary btn-sm shrink-0"
					on:click={() => download('sazanami')}
				>
					ダウンロード
				</button>
			</div>

			<div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<div class="font-medium">Obsidian形式（Markdown ZIP）</div>
					<div class="text-base-content/70 text-sm">
						frontmatter付きの .md を1ノート1ファイルで書き出します。画像は <code>_attachments/</code
						> に同梱し、本文のパスも書き換えます（Obsidianにそのまま置ける形）。
					</div>
				</div>
				<button
					type="button"
					class="btn btn-primary btn-sm shrink-0"
					on:click={() => download('obsidian')}
				>
					ダウンロード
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
		<h2 class="text-xl font-semibold">Sazanami形式インポート（復元・移行）</h2>
		<p class="text-base-content/70 text-sm">
			エクスポートしたJSONを読み込みます。同じIDのノートは上書き、新しいIDは追加。<br />
			インポート後、意味検索の埋め込みは必要に応じて再生成してください（検索から再索引）。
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
				インポート
			</button>
		</div>

		{#if result}
			<div class="alert {result.message ? 'alert-error' : 'alert-success'}">
				<span>
					{#if result.message}
						{result.message}
					{:else}
						追加 {result.imported}件 / 更新 {result.updated}件 / スキップ {result.skipped}件 / 失敗 {result.failed}件
					{/if}
				</span>
			</div>
		{/if}
	</section>
</div>
