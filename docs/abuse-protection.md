# 悪用対策（Turnstile + レート制限）

登録・ログイン・マジックリンク送信のスパム／総当たり対策。Turnstile は環境変数でオプトイン、レート制限は常時有効。

## 1. Cloudflare Turnstile（任意・オプトイン）

### 有効化

`TURNSTILE_SITE_KEY` と `TURNSTILE_SECRET_KEY` を**両方**設定した時だけ有効になる。片方だけ・未設定なら完全に no-op（ウィジェット非表示・送信前検証なし・既存動作は不変）。

- ローカル: `.env` に両方書く
- Workers: `wrangler secret put TURNSTILE_SECRET_KEY [--env dev]` などで両方設定する（SITE_KEY は公開値なので var でも secret でもよい）

### フロー

1. ログイン画面のウィジェット（`https://challenges.cloudflare.com/turnstile/v0/api.js`）でトークンを取得
2. クライアントが `POST /api/verify/turnstile`（`{ token }`）を呼ぶ
3. サーバーが `https://challenges.cloudflare.com/turnstile/v0/siteverify` に `secret` + `response` + `remoteip` を POST（5秒タイムアウト、失敗・非2xx・不正JSONは 400 で fail-closed）
4. 成功時に HMAC-SHA256 署名付き Cookie `sznm_human` を発行（`httpOnly` / `sameSite=lax` / `path=/` / `maxAge=600`（10分） / HTTPSでは `secure`）。署名鍵は `BETTER_AUTH_SECRET` 由来（Web Crypto のみ使用）
5. 以下のサーバー処理が Turnstile 設定時だけ Cookie を検証し、無効・期限切れなら **403**（`HUMAN_VERIFICATION_REQUIRED`）を返す
   - `auth.ts` の `databaseHooks.user.create.before`（メール/パスワード登録・ソーシャル初回登録）
   - マジックリンクの `sendMagicLink`（メール送信前。ログイン・登録の両方）

### UI 側の対応箇所

- パスワード登録フォーム（`LoginForm.svelte` の register モード）
- マジックリンクモーダル（`MagicLinkModal.svelte`・login/register 両モード）
- ログインページ本体（`login/+page.svelte`）: Google/Discord ログインはユーザー作成を伴うため、Turnstile 有効時はページ上のウィジェットで確認してから実行する

> **ゲスト登録は廃止済み**: ログイン画面の「アカウント不要で始める (ゲスト)」ボタンと `guest_*@sazanami.local` の自動作成は撤去した。過去に作成された `@sazanami.local`（`guest_*` を含む）の既存アカウントは壊れないよう、`isVirtualEmail` による確認済み扱い・確認メール送信スキップは互換のため残している。

トークンは単回使用のため、検証を試みた後はウィジェットを再描画して次の試行に備える。

### CSP

`svelte.config.js` の `kit.csp` に `https://challenges.cloudflare.com` を `script-src` と `frame-src` に追加済み。`connect-src` は同一オリジンの `/api/verify/turnstile` のみで足りる。

### テスト

- 単体: `tests/unit/lib/server/turnstile.test.ts`（設定判定・siteverify の成功/失敗/タイムアウト・HMAC Cookie の署名/改ざん/期限）
- 統合: `tests/integration/turnstile-gate.test.ts`（未設定で素通り・設定時 Cookie 無しで 403・検証ルートの Cookie 発行・レート制限）

## 2. better-auth レート制限

`auth.ts` で明示設定している（`rateLimit.enabled: true`）。

| 対象（正規化パス）    | window | max   | 備考                                       |
| --------------------- | ------ | ----- | ------------------------------------------ |
| 全体（既定）          | 60秒   | 100回 | `/api/auth/*` のその他                     |
| `/sign-up/*`          | 60秒   | 5回   | メール/パスワード登録                      |
| `/sign-in/magic-link` | 60秒   | 5回   | マジックリンク送信（プラグイン既定と同値） |
| `/sign-in/*`          | 60秒   | 10回  | パスワードログイン等                       |

`customRules` のキーは **`/api/auth` を除いた正規化パス**（better-auth が basePath を剥がしてから照合する）。`/sign-in/magic-link` は `/sign-in/*` のワイルドカードより先に評価されるよう先に書いている。

クライアント IP は `advanced.ipAddress.ipAddressHeaders: ['cf-connecting-ip', 'x-forwarded-for']` で取得する。Cloudflare Workers は `cf-connecting-ip` を必ず上書き付与するため、本番では偽装できない。ローカルなど未付与の環境では `x-forwarded-for` にフォールバックし、それも無ければ better-auth の開発/テスト用フォールバック（127.0.0.1）になる。

### ⚠️ 実効範囲の限界（重要）

- ストレージは better-auth 標準の **メモリ（`storage: 'memory'`）**。Worker isolate ごとに独立しており、**isolate をまたいだ共有はされない**。
- したがって上限は「1 isolate あたり」であり、Cloudflare が複数 isolate・複数エッジにリクエストを分散すると、実効的な総量は isolate 数に比例して緩くなる。コールドスタートや isolate の入れ替わりでカウンタはリセットされる。
- 厳密なグローバル制限が必要なら Durable Objects / KV / 外部ストア（Upstash 等）の導入が必要だが、本実装では新規インフラを増やさず better-auth 標準の範囲に留めている（ベストエフォートの抑止）。
- Turnstile を設定した場合、レート制限は Turnstile と独立に効く（Turnstile 未設定でもレート制限は有効）。
