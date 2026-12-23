<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageData, ActionData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	let errorMessage = $derived(form && form.success === false ? form.message : null);
	let successMessage = $derived(form && form.success === true ? form.message : null);

	const dateFormatter = new Intl.DateTimeFormat('ja-JP', {
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		timeZone: 'Asia/Tokyo'
	});

	function formatDateTime(value: Date | string): string {
		const date = value instanceof Date ? value : new Date(value);
		if (Number.isNaN(date.getTime())) return '—';
		return dateFormatter.format(date);
	}
</script>

<h1 class="text-2xl font-bold">通知</h1>
<p class="text-base-content/60 mt-2 text-sm">
	ノートを公開した時や公開ノートを更新した時に、DiscordのWebhookへ通知を送れます。ここに登録したWebhookには、あなたのノートの通知だけが届きます。未登録の場合は共通の通知先に送られます。
</p>

{#if errorMessage}
	<div class="alert alert-error mt-4" role="alert">
		<span>{errorMessage}</span>
	</div>
{:else if successMessage}
	<div class="alert alert-success mt-4">
		<span>{successMessage}</span>
	</div>
{/if}

<div class="card bg-base-100 border-base-200/70 rounded-box mt-6 border shadow">
	<div class="card-body">
		<h2 class="card-title text-lg">Webhookを追加</h2>

		<form method="POST" action="?/create" use:enhance class="mt-2 space-y-4">
			<div class="form-control">
				<label class="label" for="name">
					<span class="label-text font-medium">
						名前 <span class="text-base-content/50 text-xs">（任意）</span>
					</span>
				</label>
				<input
					id="name"
					name="name"
					type="text"
					class="input input-bordered w-full max-w-md"
					placeholder="例: 自分用Discord"
					maxlength="60"
				/>
				<p class="text-base-content/50 mt-1 text-xs">
					用途が分かる名前を付けてください（60文字以内）
				</p>
			</div>

			<div class="form-control">
				<label class="label" for="url">
					<span class="label-text font-medium">Webhook URL <span class="text-error">*</span></span>
				</label>
				<input
					id="url"
					name="url"
					type="url"
					class="input input-bordered w-full"
					placeholder="https://discord.com/api/webhooks/..."
					autocomplete="off"
					required
				/>
				<p class="text-base-content/50 mt-1 text-xs">
					Discordのチャンネル設定「連携サービス」→「ウェブフック」で作成したURL（Discordのみ対応）
				</p>
			</div>

			<div>
				<button type="submit" class="btn btn-primary">追加する</button>
			</div>
		</form>
	</div>
</div>

<div class="card bg-base-100 border-base-200/70 rounded-box mt-8 border shadow">
	<div class="card-body">
		<h2 class="card-title text-lg">登録済みWebhook</h2>

		{#if data.webhooks.length === 0}
			<p class="text-base-content/60 text-sm">まだWebhookは登録されていません。</p>
		{:else}
			<ul class="mt-2 space-y-3">
				{#each data.webhooks as webhook (webhook.id)}
					<li class="border-base-200 rounded-box border p-3">
						<div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
							<div class="min-w-0 flex-1">
								<div class="flex flex-wrap items-center gap-2">
									<span class="font-medium">{webhook.name || '（名前なし）'}</span>
									{#if webhook.enabled}
										<span class="badge badge-success badge-sm">有効</span>
									{:else}
										<span class="badge badge-ghost badge-sm">無効</span>
									{/if}
								</div>
								<p class="text-base-content/70 mt-1 font-mono text-xs break-all">{webhook.url}</p>
								<p class="text-base-content/50 mt-1 text-xs">
									登録: {formatDateTime(webhook.createdAt)}
								</p>
							</div>
							<div class="flex flex-wrap gap-2 sm:shrink-0">
								<form method="POST" action="?/test" use:enhance>
									<input type="hidden" name="id" value={webhook.id} />
									<button type="submit" class="btn btn-outline btn-xs">テスト送信</button>
								</form>
								<form method="POST" action="?/toggle" use:enhance>
									<input type="hidden" name="id" value={webhook.id} />
									<button type="submit" class="btn btn-outline btn-xs">
										{webhook.enabled ? '無効にする' : '有効にする'}
									</button>
								</form>
								<form method="POST" action="?/delete" use:enhance>
									<input type="hidden" name="id" value={webhook.id} />
									<button
										type="submit"
										class="btn btn-ghost text-error btn-xs"
										onclick={(e) => {
											if (!confirm('このWebhookを削除しますか？')) {
												e.preventDefault();
											}
										}}
									>
										削除
									</button>
								</form>
							</div>
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</div>
