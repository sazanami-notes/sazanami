# Discord Webhook 通知（ノート公開・公開ノート更新）

最終更新: 2026-12-10

ノートを公開した時・公開ノートを更新した時に、Discord の Webhook へ1通の通知を送る。
実装は `src/lib/server/notify-webhook.ts` に集約している。

## 送信先（ユーザーごとのWebhook・2026-12-20追加）

- 設定ページ `/settings/webhooks`（設定タブ「通知」）で、ログインユーザーごとに Discord Webhook を複数登録できる（`user_webhooks`・migration 0022）。名前は任意（60字以内）、URL は `isAllowedWebhookUrl` で検証（https の Discord ホストのみ）。有効/無効の切替・削除・テスト送信（embed 1件・タイトル「Sazanami テスト通知」）ができる。
- まとめ配信は、キュー行のノート所有者（`notes.user_id`）の**有効なWebhookすべて**に同じまとめ文面を送る。
- 有効なWebhookが1つも無いユーザーには送らない（全体共通のWebhook設定は廃止・2026-12-20）。
- 宛先ゼロのイベントは溜め続けないよう既読（`sent_at` を埋める）にして捨てる。複数宛先のうち1つでも送信に失敗したら、その所有者のイベントは未送信のまま残し次回再試行する。

## 環境変数

全体共通のWebhook送信先（旧 `DISCORD_WEBHOOK_URL`）は廃止した。送信先は `user_webhooks` のみ。
ユーザーが有効なWebhookを1つも持たなければ通知は完全な no-op（fetch も例外もしない）。

## 発火条件

**「公開ページに実際に出る状態」= `is_public = true` かつ `status = 'box'`** を基準に判定する（`isPubliclyVisible` / `resolveNotificationKind`）。公開ページ `/p/[id]` が `is_public && status='box'` でしか引けないため、box 以外を公開にしても通知しない（404リンクを送らない）。

| 保存前（可視） | 保存後（可視） | 送る内容 |
| -------------- | -------------- | -------- |
| no             | yes            | 「公開」 |
| yes            | yes（更新）    | 「更新」 |
| yes            | no             | 送らない |
| no             | no             | 送らない |

- 変更が無かった保存（PUT の早期リターン等）では送らない。
- 対象ルート:
  - `POST /api/notes`（通常は `isPublic=false` で作られるため発火しない）
  - `PUT /api/notes/[id]`
  - `POST /api/v1/notes`（`isPublic: true` + `status: 'box'` で作成した時に「公開」）
  - `PUT /api/v1/notes/[id]`
  - `POST /api/notes/[id]/status`（公開ノートが inbox 等から box に入った時に「公開」）
  - `POST /home/note/new?/default`（JS無効時のフォームフォールバック）

## 送信のタイミング（2026-12-13変更）

通知は**その場では送らない**。`note_notification_queue` に積み、**2時間おきのまとめ配信**で1通に畳む。

- まとめ配信: `POST /api/notify/digest`（`Authorization: Bearer NOTIFY_DIGEST_TOKEN`）
- cron: Hermes の `sazanami-notify-digest`（`~/.hermes/scripts/sazanami_digest.sh`・2時間ごと）
- 同じノートの複数更新は1件に集約（公開が含まれていれば「公開」扱い）。表示は最大10件
- 配信時に `is_public && status='box'` でなくなったものは捨てる（404リンクを送らない）
- URL未設定でも、ユーザーに有効なWebhookがあればキューに積む（どちらも無ければ積まない）

## ペイロード

Discord Webhook の JSON。`embeds` 1件。

```json
{
	"embeds": [
		{
			"title": "ノートのタイトル",
			"url": "https://sazanami-note.app/p/01JXXXXXXXXXXXXXXXXXXXXXXX",
			"description": "本文をプレーンテキスト化した先頭200字",
			"color": 8512974,
			"footer": { "text": "公開" }
		}
	]
}
```

- `url`: 既存の公開ページと同じ `"/p/" + note.id`（`src/routes/p/[id]/+page.server.ts` が `params.id` を `notes.id` と照合している。slug は使わない）。origin は保存リクエストのURLから取る。
- `description`: `src/lib/utils/ogp.ts` の `markdownToPlainText()`（見出し記号・強調・リンク・画像・コードブロックを落とし空白を畳む）で変換し、先頭200字。空なら「（本文なし）」。
- `footer.text`: `公開` / `更新`。
- `title`: 空なら「（無題）」、Discord の上限に合わせて256字で切る。

## 送出の仕方（レスポンスを遅らせない）

- Cloudflare Workers: `platform.context.waitUntil`（無ければ `platform.ctx.waitUntil`）に載せる。
- waitUntil が無い環境（ローカル `bun run dev`）: await しない。fetch 自体に **3秒のタイムアウト**（`AbortSignal.timeout`）を付けている。
- 失敗（非2xx・ネットワークエラー・タイムアウト）は `console.error` のみ。**ノート保存を失敗させない**。

## SSRF 対策

送信先は `isAllowedWebhookUrl()` で検証する。

- `https:` のみ
- ホストは `discord.com` / `discordapp.com` / `ptb.discord.com` / `canary.discord.com` の完全一致のみ
- それ以外は送らず `console.error`（設定ミスを静かに握りつぶさない）

## テスト

- `tests/unit/notify-webhook.test.ts`: `buildDiscordPayload` のペイロード、URL検証、発火条件、入力検証（`validateWebhookRegistration`）、宛先解決（`selectWebhookDestinations`）、テスト通知ペイロード、所有者ごとのまとめ（`groupDigestRowsByOwner` / `buildDigestPayload`）、`sendTestNotification`、未設定時に fetch しないこと
- `tests/integration/note-webhook.test.ts`: 公開時に送る / 非公開のまま送らない / 更新時に送る / 非公開化では送らない / 内部API PUT / URL未設定 / ユーザーWebhookへのキュー積み・全有効Webhookへの配信・フォールバック・宛先ゼロの破棄
- `tests/integration/webhooks-settings.test.ts`: `/settings/webhooks` の load（自分のみ・新しい順）と create/delete/toggle/test アクション（検証・重複・所有者チェック・SSRF検証）
- `tests/setup-test-db.ts`: `user_webhooks` テーブルを schema.ts と同期
