<!-- src/routes/(docs)/docs/+page.svelte -->
<!-- 公開ドキュメント（ログイン不要）。API v1 は Scalar（CDN）で /api/v1/openapi.json を表示し、MCP は手動解説を置く。 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '$lib/i18n/t.svelte';

	type ScalarApiReference = {
		createApiReference: (element: string | HTMLElement, options: { url: string }) => unknown;
	};

	const SPEC_URL = '/api/v1/openapi.json';
	const CDN_URL = 'https://cdn.jsdelivr.net/npm/@scalar/api-reference';
	const GITLAB_REPO = 'https://gitlab.com/sazanami-notes/sazanami';
	const GITLAB_MCP = `${GITLAB_REPO}/-/tree/main/mcp`;
	const GITLAB_API_CONTRACT = `${GITLAB_REPO}/-/blob/main/docs/api-v1.md`;

	const hermesConfig = `mcp_servers:
  sazanami:
    command: node
    args:
      - /path/to/sazanami/mcp/index.mjs
    env:
      SAZANAMI_TOKEN: sznm_xxxxxxxxxxxx
      SAZANAMI_BASE_URL: https://dev.sazanami-note.app`;

	const claudeConfig = `{
  "mcpServers": {
    "sazanami": {
      "command": "node",
      "args": ["/path/to/sazanami/mcp/index.mjs"],
      "env": {
        "SAZANAMI_TOKEN": "sznm_xxxxxxxxxxxx",
        "SAZANAMI_BASE_URL": "https://dev.sazanami-note.app"
      }
    }
  }
}`;

	const mcpTools = [
		{ name: 'list_notes', desc: 'ノートを更新順に一覧する（status / q / limit / offset）' },
		{ name: 'get_note', desc: 'ノート1件を本文・タグ込みで取得する（id）' },
		{ name: 'search_notes', desc: 'キーワード全文検索。semantic: true で意味検索（q）' },
		{ name: 'create_note', desc: 'ノートを新規作成する（title / content / status / tags）' },
		{
			name: 'update_note',
			desc: 'ノートを部分更新する（id / title / content / status / isPublic / context）'
		},
		{ name: 'get_links', desc: '1ホップ・2ホップリンクとバックリンクを取得する（id）' },
		{ name: 'export_notes', desc: 'ノートを JSON でまとめて書き出す（limit / cursor）' },
		{
			name: 'import_notes',
			desc: 'export_notes が返したノート配列を投入する（notes / skipExistingTitles）'
		},
		{
			name: 'list_images',
			desc: 'ノート本文に含まれる画像を一覧する（missingAlt / limit / offset）'
		},
		{ name: 'get_image', desc: '画像バイトを取得する（key）' },
		{ name: 'set_image_alt', desc: 'ノート内の画像の alt を更新する（noteId / url / alt）' }
	];

	// CDNの読み込みが終わって window.Scalar が生えたら初期化する
	let loaded = $state(false);
	let failed = $state(false);

	function getScalar(): ScalarApiReference | undefined {
		if (typeof window === 'undefined') return undefined;
		return (window as unknown as { Scalar?: ScalarApiReference }).Scalar;
	}

	onMount(() => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		let attempts = 0;
		let disposed = false;

		const tryMount = (): boolean => {
			const scalar = getScalar();
			const target = document.getElementById('app');
			if (!scalar || !target) return false;
			scalar.createApiReference(target, { url: SPEC_URL });
			loaded = true;
			return true;
		};

		if (tryMount()) return;

		const poll = () => {
			if (disposed) return;
			if (tryMount()) return;
			attempts += 1;

			// svelte:head のスクリプトが挿入されていない場合の保険（二重挿入は避ける）
			if (attempts === 5 && !document.querySelector(`script[src="${CDN_URL}"]`)) {
				const script = document.createElement('script');
				script.src = CDN_URL;
				script.async = true;
				document.head.appendChild(script);
			}

			// 約10秒待っても初期化できなければフォールバックを出す
			if (attempts >= 50) {
				failed = true;
				return;
			}
			timer = setTimeout(poll, 200);
		};

		timer = setTimeout(poll, 200);

		return () => {
			disposed = true;
			if (timer) clearTimeout(timer);
		};
	});
</script>

<svelte:head>
	<title>{t('core.docs.title')}</title>
	<meta name="description" content={t('core.docs.metaDescription')} />
	<script src={CDN_URL} async></script>
</svelte:head>

<div class="space-y-8">
	<header class="flex flex-wrap items-end justify-between gap-3">
		<div>
			<p class="text-primary text-xs font-semibold tracking-wider uppercase">Sazanami Docs</p>
			<h1 class="text-2xl font-bold md:text-3xl">API &amp; MCP ドキュメント</h1>
			<p class="text-base-content/60 mt-1 text-sm">{t('core.docs.subtitle')}</p>
		</div>
		<nav class="flex flex-wrap gap-2" aria-label="ドキュメントのセクション">
			<a href="#api" class="btn btn-outline btn-sm">API v1</a>
			<a href="#mcp" class="btn btn-outline btn-sm">MCP</a>
		</nav>
	</header>

	<section id="api" class="scroll-mt-20">
		<div class="card bg-base-100 border-base-200/70 rounded-box overflow-hidden border shadow-sm">
			<div
				class="border-base-300 flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4"
			>
				<div>
					<h2 class="text-xl font-bold">Sazanami API v1</h2>
					<p class="text-base-content/60 text-sm">
						{t('core.docs.subtitle')}
					</p>
				</div>
				<a class="btn btn-outline btn-sm" href={SPEC_URL} target="_blank" rel="noopener noreferrer">
					openapi.json
				</a>
			</div>

			{#if failed}
				<div class="alert alert-warning m-4" role="alert">
					<div>
						<p class="font-bold">{t('core.docs.loadErrorTitle')}</p>
						<p class="text-sm">
							{t('core.docs.loadErrorPrefix')}
							<a class="link" href={SPEC_URL}>openapi.json</a>
							{t('core.docs.loadErrorSuffix')}
						</p>
					</div>
				</div>
			{/if}

			{#if !loaded && !failed}
				<p class="text-base-content/60 p-6 text-center text-sm" role="status">
					{t('core.docs.loading')}
				</p>
			{/if}

			<noscript>
				<div class="alert alert-info m-4">
					<span>
						{t('core.docs.noscriptPrefix')}
						<a class="link" href={SPEC_URL}>openapi.json</a>
						{t('core.docs.noscriptSuffix')}
					</span>
				</div>
			</noscript>

			<div id="app"></div>
		</div>
	</section>

	<section id="mcp" class="scroll-mt-20">
		<div class="card bg-base-100 border-base-200/70 rounded-box border shadow-sm">
			<div class="card-body gap-5">
				<div>
					<h2 class="text-xl font-bold">MCP サーバー（sazanami-mcp）</h2>
					<p class="text-base-content/70 mt-2 text-sm">
						Sazanami の公開 REST API v1 を
						<a
							class="link"
							href="https://modelcontextprotocol.io"
							target="_blank"
							rel="noopener noreferrer">MCP</a
						>
						ツールとして公開する stdio サーバーです。Claude Desktop や Hermes Agent などの MCP クライアントから、ノートの一覧・検索・取得・作成・更新、リンク取得、画像の一覧・取得・alt
						更新（全11ツール）ができます。
					</p>
				</div>

				<div>
					<h3 class="font-bold">必要なもの</h3>
					<ul class="mt-2 list-disc space-y-1 pl-5 text-sm">
						<li>Node.js 20 以上（<code>node</code> で stdio サーバーを起動します）</li>
						<li>
							API トークン。<a class="link" href="/settings/tokens">設定 → APIトークン</a>
							で発行します（読み取りだけなら <code>read</code>、作成・更新まで使うなら
							<code>write</code> のスコープを付与）。
						</li>
						<li>
							MCP サーバー本体（<a
								class="link"
								href={GITLAB_MCP}
								target="_blank"
								rel="noopener noreferrer">GitLab の mcp/ ディレクトリ</a
							>）。<code>cd mcp && npm install</code> で依存関係を用意します。
						</li>
					</ul>
				</div>

				<div>
					<h3 class="font-bold">環境変数</h3>
					<div class="mt-2 overflow-x-auto">
						<table class="table-sm table">
							<thead>
								<tr>
									<th>変数</th>
									<th>必須</th>
									<th>説明</th>
								</tr>
							</thead>
							<tbody>
								<tr>
									<td><code>SAZANAMI_TOKEN</code></td>
									<td>必須</td>
									<td>
										個人アクセストークン（<code>sznm_...</code>）。未設定なら起動時に stderr
										へエラーを出して終了します。
									</td>
								</tr>
								<tr>
									<td><code>SAZANAMI_BASE_URL</code></td>
									<td>任意</td>
									<td>
										API のベースURL（末尾スラッシュ不要）。既定は
										<code>https://dev.sazanami-note.app</code>。本番は
										<code>https://sazanami-note.app</code> を指定します。
									</td>
								</tr>
							</tbody>
						</table>
					</div>
				</div>

				<div>
					<h3 class="font-bold">設定例</h3>
					<p class="text-base-content/70 mt-1 text-sm">
						リポジトリを取得したパスに合わせて読み替えてください（以下は
						<code>/path/to/sazanami/mcp/index.mjs</code>）。
					</p>

					<h4 class="mt-4 text-sm font-bold">
						Hermes Agent（<code>~/.hermes/config.yaml</code>）
					</h4>
					<pre class="bg-base-300/60 mt-2 overflow-x-auto rounded-lg p-4 text-xs"><code
							>{hermesConfig}</code
						></pre>

					<h4 class="mt-4 text-sm font-bold">
						Claude Desktop（<code>claude_desktop_config.json</code>）
					</h4>
					<pre class="bg-base-300/60 mt-2 overflow-x-auto rounded-lg p-4 text-xs"><code
							>{claudeConfig}</code
						></pre>
				</div>

				<div>
					<h3 class="font-bold">ツール一覧（{mcpTools.length}個）</h3>
					<div class="mt-2 overflow-x-auto">
						<table class="table-sm table">
							<thead>
								<tr>
									<th>ツール</th>
									<th>説明</th>
								</tr>
							</thead>
							<tbody>
								{#each mcpTools as tool (tool.name)}
									<tr>
										<td><code>{tool.name}</code></td>
										<td>{tool.desc}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
					<p class="text-base-content/60 mt-2 text-xs">
						<code>status</code> は inbox / box / archived / trash / box-archived /
						box-deleted。AIメモは
						<code>update_note</code> の <code>context</code> で保存します。
					</p>
				</div>

				<div class="text-sm">
					<p>
						セットアップ手順・注意点の全文は
						<a class="link" href={GITLAB_MCP} target="_blank" rel="noopener noreferrer"
							>GitLab の mcp ディレクトリ</a
						>（<code>mcp/README.md</code>）にあります。API の契約は
						<a class="link" href={GITLAB_API_CONTRACT} target="_blank" rel="noopener noreferrer"
							>docs/api-v1.md</a
						>、機械可読な仕様は <a class="link" href={SPEC_URL}>/api/v1/openapi.json</a> です。
					</p>
				</div>
			</div>
		</div>
	</section>
</div>
