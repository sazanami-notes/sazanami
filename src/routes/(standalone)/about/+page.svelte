<script lang="ts">
	// Sazanami について（/about）。未ログインでも見える単独ページ。
	// 置き場はランディングページ（/）と同じ (standalone) レイアウトグループ。
	const description =
		'Sazanamiは「Markdownで書けるScrapbox」を基本コンセプトにしたノートテイキングアプリです。';

	const gitlabProject = 'https://gitlab.com/sazanami-notes/sazanami';
	const gitlabLinks = [
		{
			label: 'GitLab プロジェクト',
			note: 'ソースコードや開発の履歴を見る',
			href: gitlabProject
		},
		{
			label: '作業アイテム（Issue 一覧）',
			note: 'バグ報告・要望の状況を確認する',
			href: `${gitlabProject}/-/issues`
		},
		{
			label: '新しい Issue を作成',
			note: 'バグ報告や機能の要望を送る',
			href: `${gitlabProject}/-/issues/new`
		}
	];
</script>

<svelte:head>
	<title>Sazanamiについて - Sazanami</title>
	<meta name="description" content={description} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Sazanami" />
	<meta property="og:locale" content="ja_JP" />
	<meta property="og:title" content="Sazanamiについて" />
	<meta property="og:description" content={description} />
	<meta name="twitter:card" content="summary" />
	<meta name="twitter:title" content="Sazanamiについて" />
	<meta name="twitter:description" content={description} />
</svelte:head>

<div class="bg-base-100 flex min-h-[100dvh] w-full flex-col">
	<header class="border-base-200 bg-base-100/95 sticky top-0 z-20 border-b backdrop-blur">
		<div class="flex w-full items-center justify-between gap-3 px-4 py-2.5">
			<a
				href="/"
				class="flex shrink-0 items-center gap-2 font-bold tracking-tight"
				aria-label="Sazanami のトップへ"
			>
				<span
					class="bg-primary text-primary-content flex h-7 w-7 items-center justify-center rounded-lg text-sm font-black"
					aria-hidden="true">S</span
				>
				<span>Sazanami</span>
			</a>
			<a href="/login" class="btn btn-ghost btn-sm shrink-0">ログイン</a>
		</div>
	</header>

	<main class="flex-1">
		<!-- Hero -->
		<section
			class="from-primary/10 to-base-100 relative flex flex-col items-center overflow-hidden bg-gradient-to-b px-4 pt-10 pb-12 text-center"
		>
			<div class="pointer-events-none absolute inset-0 z-0 opacity-20">
				<div
					class="border-primary animate-ripple absolute top-1/2 left-1/2 h-[600px] w-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full border"
				></div>
				<div
					class="border-primary animate-ripple absolute top-1/2 left-1/2 h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-full border [animation-delay:1s]"
				></div>
			</div>

			<div class="relative z-10">
				<div class="mb-5 flex justify-center">
					<div
						class="bg-primary flex h-16 w-16 rotate-12 transform items-center justify-center rounded-2xl shadow-lg"
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							height="36"
							viewBox="0 0 24 24"
							width="36"
							fill="white"
							aria-hidden="true"
						>
							<path d="M0 0h24v24H0V0z" fill="none" />
							<path
								d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15.5L6.5 13l1.41-1.41L11 14.67l6.09-6.09L18.5 10 11 17.5z"
							/>
						</svg>
					</div>
				</div>
				<h1 class="mb-3 text-4xl font-black tracking-tight">Sazanamiについて</h1>
				<p class="text-base-content/70 text-lg font-medium">思考のさざなみを、すべて書き留める。</p>
			</div>
		</section>

		<!-- Sazanamiとは -->
		<section class="bg-base-100 w-full px-4 py-10">
			<div class="mx-auto max-w-xl">
				<h2 class="mb-4 text-2xl font-bold">Sazanamiとは</h2>
				<p class="text-base-content/70 text-sm leading-relaxed">
					Sazanamiは「Markdownで書けるScrapbox」を基本コンセプトにした、ノートテイキングアプリです。
					思いついたことをタイムラインに素早く書き留め、ノート同士を
					<span class="font-mono">[[Wikiリンク]]</span>
					でつなぎ、Boxや検索からいつでも引き出せます。
				</p>
				<p class="text-base-content/70 mt-3 text-sm leading-relaxed">
					メモはMarkdownのまま保存されるので、書いた内容が特定のサービスに縛られることはありません。
				</p>
			</div>
		</section>

		<!-- GitLab -->
		<section class="bg-base-200 w-full px-4 py-10">
			<div class="mx-auto max-w-xl">
				<h2 class="mb-2 text-2xl font-bold">GitLab</h2>
				<p class="text-base-content/60 mb-5 text-sm leading-relaxed">
					開発はGitLabで行っています。ソースコードの閲覧や、バグ報告・機能の要望はこちらからどうぞ。
				</p>
				<ul class="space-y-3">
					{#each gitlabLinks as link (link.href)}
						<li>
							<a
								href={link.href}
								target="_blank"
								rel="noopener noreferrer"
								class="card bg-base-100 border-base-300 hover:border-primary rounded-box border shadow-sm transition-colors"
							>
								<div class="card-body flex-row items-center gap-3 p-4">
									<span
										class="bg-primary/20 text-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
										aria-hidden="true"
									>
										<svg
											xmlns="http://www.w3.org/2000/svg"
											fill="none"
											viewBox="0 0 24 24"
											stroke-width="1.5"
											stroke="currentColor"
											class="h-5 w-5"
										>
											<path
												stroke-linecap="round"
												stroke-linejoin="round"
												d="M17.25 6.75L22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3l-4.5 16.5"
											/>
										</svg>
									</span>
									<span class="min-w-0 flex-1">
										<span class="block text-sm font-bold break-words">{link.label}</span>
										<span class="text-base-content/60 block text-xs">{link.note}</span>
									</span>
									<svg
										xmlns="http://www.w3.org/2000/svg"
										fill="none"
										viewBox="0 0 24 24"
										stroke-width="1.5"
										stroke="currentColor"
										class="text-base-content/40 h-4 w-4 shrink-0"
										aria-hidden="true"
									>
										<path
											stroke-linecap="round"
											stroke-linejoin="round"
											d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
										/>
									</svg>
								</div>
							</a>
						</li>
					{/each}
				</ul>
			</div>
		</section>

		<!-- 利用規約・プライバシー -->
		<section class="bg-base-100 w-full px-4 py-10">
			<div class="mx-auto max-w-xl">
				<h2 class="mb-4 text-2xl font-bold">利用規約・プライバシー</h2>
				<p class="text-base-content/70 text-sm leading-relaxed">
					利用規約・プライバシーポリシーは現在準備中です。
				</p>
			</div>
		</section>

		<!-- Footer -->
		<footer class="bg-base-100 w-full px-4 pt-4 pb-10 text-center">
			<div class="flex flex-col justify-center gap-3 sm:flex-row">
				<a href="/login?mode=register" class="btn btn-primary">無料で始める</a>
				<a href="/login" class="btn btn-outline">ログイン</a>
			</div>
			<p class="text-base-content/50 mt-8 text-xs">© 2024 Sazanami. All rights reserved.</p>
		</footer>
	</main>
</div>

<style>
	@keyframes ripple {
		0% {
			transform: translate(-50%, -50%) scale(0.8);
			opacity: 0.5;
		}
		100% {
			transform: translate(-50%, -50%) scale(1.2);
			opacity: 0;
		}
	}
	.animate-ripple {
		animation: ripple 3s infinite linear;
	}
</style>
