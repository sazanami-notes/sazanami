# Sazanami

Sazanami（さざなみ）は「Markdownで書けるScrapbox」を基本コンセプトとした、個人用のメモ・ノートテイキングアプリです。Obsidianの複雑さ、Notionの動作の遅さ、Scrapboxの独自フォーマットといった課題を解決し、Markdownによるポータビリティと、素早いメモ書きの体験を両立することを目指しています。

## サイト

| 環境            | URL                              | ブランチ | 位置づけ                                 |
| --------------- | -------------------------------- | -------- | ---------------------------------------- |
| 安定版 (stable) | <https://sazanami-note.app>      | `main`   | 一般向け。月1回更新                      |
| ベータ (beta)   | <https://beta.sazanami-note.app> | `beta`   | 新機能を早めに使いたい人向け。週1回更新  |
| 開発 (dev)      | <https://dev.sazanami-note.app>  | `dev`    | 開発の最新。pushごとに更新。開発者が使用 |

> [!WARNING]
> Ver1.0.0までは破壊的変更を頻繁に行います。

## リンク

- **アプリ内フィードバック**: ログイン後、設定 → フィードバック（`/settings/feedback`）
- **不具合の報告・機能の要望**: GitLab の Issue（[テンプレート](.gitlab/issue_templates/)あり）
- **API ドキュメント（v1）**: アプリ内 `/docs`（OpenAPI は `/api/v1/openapi.json`、契約の正本は [`docs/api-v1.md`](docs/api-v1.md)）
- **MCP サーバー**: [`mcp/README.md`](mcp/README.md)
- **ドキュメント一覧**: [`docs/`](docs/)
- **貢献したい方へ**: [`CONTRIBUTING.md`](CONTRIBUTING.md)
- **利用規約・プライバシーポリシー**: アプリ内 `/terms`・`/privacy`
- **ライセンス**: [GNU Affero General Public License v3.0](LICENSE)

## 主な機能

- **Markdownエディタ**: Tiptap ベースのエディタ。ノートは Markdown として保存され、他ツールへ持ち出せます。スラッシュコマンド、表、数式（KaTeX）、コードハイライト、ブロック操作に対応。
- **クイックキャプチャとタイムライン**: 思いついたことをそのまま書き留め、時系列で振り返れます。
- **Box**: ノートをカードグリッドで視覚的に整理できます（並び替え・タグ・公開範囲で絞り込み）。
- **Wikiリンクと埋め込み**: `[[ノート]]` でリンク、`![[ノート]]` で埋め込み。バックリンクと2-hopリンクも辿れます。
- **タグ**: タグ付けと、よく使うタグのピン留め。
- **検索**: キーワード検索、意味検索（ベクトル）、両者を統合したハイブリッド検索。
- **ノートコンパイラ**: 選択範囲を別ノートに切り出して `![[...]]` で埋め込みます。
- **公開ページ**: 公開設定にした Box のノートは `/p/<id>` で、ユーザーのプロフィールは `/<username>` で公開できます（既定は非公開）。
- **添付と埋め込み**: 画像アップロード（AVIF へ自動変換）、YouTube 埋め込み、Web ブックマークカード。
- **エクスポート / インポート**: Sazanami 形式（JSON）と Obsidian 形式（zip）。
- **テーマと表示言語**: ライト / ダーク（Sazanami Days・Sazanami Night）とテーマエディタ、日本語 / English の UI 切替。
- **PWA・オフライン対応**: インストール可能。オフライン中の保存は接続回復後に同期します。
- **認証**: ゲスト、メール + パスワード、マジックリンク、Google / Discord、パスキー、2要素認証。
- **通知**: 公開時の Discord Webhook 通知（ユーザーごとに設定可能）、配信モード（Streamer Mode）。
- **公開 API v1 と MCP**: 個人アクセストークンでノートの読み書き・検索・エクスポートができます。

> リアルタイム共同編集は現在無効です（Yjs/Hocuspocus による共同編集は撤去済み。単一ユーザー向けの設計です）。

## 技術スタック

- **Framework**: [SvelteKit](https://svelte.dev/)（Svelte 5 / Runes）
- **UI**: [Tailwind CSS](https://tailwindcss.com/) v4, [daisyUI](https://daisyui.com/) v5
- **Bundler**: [Vite](https://vitejs.dev/)
- **Editor**: [Tiptap](https://tiptap.dev/)（Markdown 保存）
- **Database**: [Turso](https://turso.tech/)（SQLite） + [Drizzle ORM](https://orm.drizzle.team/)
- **Authentication**: [Better Auth](https://www.better-auth.com/)
- **Email**: [Plunk](https://www.useplunk.com/)（HTTP API — SaaS / セルフホスト両対応）
- **Storage**: S3 互換ストレージ（Cloudflare R2）
- **Embeddings**: OpenRouter（意味検索用。未設定でも検索は動きます）
- **Deploy**: [Cloudflare Workers](https://workers.cloudflare.com/)（adapter-cloudflare, wrangler）
- **Testing**: [Vitest](https://vitest.dev/), [Playwright](https://playwright.dev/)
- **Package Manager**: [bun](https://bun.sh/)

## クイックスタート

1. **リポジトリをクローン**

   ```bash
   git clone https://gitlab.com/sazanami-notes/sazanami.git
   cd sazanami
   ```

2. **依存関係をインストール**

   ```bash
   bun install
   ```

3. **環境変数を設定**

   `.env.example` をコピーして `.env` を作成します。

   ```bash
   cp .env.example .env
   ```

   ローカル開発では `TURSO_DATABASE_URL="file:local.db"`、`STORAGE_DRIVER=local` のままで動きます。`BETTER_AUTH_SECRET` には任意の文字列を設定してください。その他の変数は `.env.example` のコメントを参照してください。

4. **データベースをマイグレーション**

   ```bash
   bun run db:migrate
   ```

5. **開発サーバーを起動**

   ```bash
   bun run dev
   ```

   ブラウザで `http://localhost:5173` にアクセスします。

## 開発

```bash
bun run lint      # prettier --check + eslint
bun run check     # svelte-check（型）
bun run test      # vitest（unit + integration）
bun run test:e2e  # Playwright（E2E）
bun run build     # 本番ビルド
```

- ユニットテストだけなら `bun run test:unit`、E2E だけなら `bun run test:e2e`。
- Service Worker やオフライン動作の確認は `bun run build` → `bun run preview` で行います（`bun run dev` では SW が登録されません）。

## ブランチとリリース体制

ブランチがそのまま環境に対応します。3環境で DB・ストレージは完全に別（環境ごとに別の Turso DB・別の R2 バケット）で、データは共有されません。

| ブランチ                   | 環境             | 用途                                             |
| -------------------------- | ---------------- | ------------------------------------------------ |
| `main`                     | 安定版（stable） | 一般向けの本番                                   |
| `beta`                     | ベータ           | 昇格前の1週間の慣らし                            |
| `dev`                      | 開発             | 開発の最新。開発者（かえで＋ミズキ）はここを使用 |
| `feat/*` `fix/*` `chore/*` | —                | 機能・修正・雑務。`dev` から切り、MR で `dev` へ |

リリースの流れ:

1. **dev**: `dev` へ push するたびに CI が dev 環境へ自動デプロイします。
2. **beta**: 毎週月曜日（日本時間）に `dev` を凍結して `beta` へ昇格し、1週間ベータで慣らします（昇格時のタグ付け等は CI が行います）。
3. **stable**: 毎月第1月曜日に `beta` をそのまま `main` へ昇格します。条件は、ベータ期間中にブロッカーが0件であること。残った場合は1週延期します。
   - **ブロッカー** = 主要な導線が使えない / データが壊れる恐れがある / セキュリティの問題。
   - UI の粗や軽微なバグはブロッカーにせず、翌月に回します。
4. **ホットフィックス**: `beta` を飛ばして `main` へ直行できます。条件は「変更が小さく再現手順が明確」「CI 通過」「DB マイグレーションを伴わない」「事後に `beta` にも反映する」のすべてを満たすこと。

その他:

- 機能追加や修正は `dev` から `feat/*` `fix/*` `chore/*` を切り、MR で `dev` へ出します。`main` と `beta` へは直接 push しません。
- **DB マイグレーションは追加のみ・後方互換**を基本とします。破壊的変更は「追加 → 移行 → 削除」の2リリースに分けます。

## デプロイ

`.gitlab-ci.yml` がブランチを見て自動でデプロイします。手動デプロイは通常不要です。

- `dev` / `beta` / `main` へ push（または MR のマージ）→ `bun run build` → `wrangler deploy`（環境はブランチで決まる）
- `main` ではテストに加えて DB マイグレーションと、GitHub（`sazanami-notes/sazanami`）への安定版リリースが走ります
- シークレット（`TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` / `BETTER_AUTH_SECRET` / メール・OAuth・Webhook 等）は GitLab CI 変数と Cloudflare Workers の各環境に設定されています。値はリポジトリに含まれません

## ドキュメント

| ドキュメント                                                             | 内容                               |
| ------------------------------------------------------------------------ | ---------------------------------- |
| [`docs/api-v1.md`](docs/api-v1.md)                                       | 公開 API v1 の契約                 |
| [`docs/webhooks.md`](docs/webhooks.md)                                   | Discord Webhook 通知               |
| [`docs/i18n.md`](docs/i18n.md)                                           | 多言語 UI（日本語 / English）      |
| [`docs/abuse-protection.md`](docs/abuse-protection.md)                   | 悪用対策（Turnstile・レート制限）  |
| [`docs/hybrid-search-plan.md`](docs/hybrid-search-plan.md)               | ハイブリッド検索の設計             |
| [`docs/cloudflare-migration-plan.md`](docs/cloudflare-migration-plan.md) | 過去の Cloudflare 移行計画（記録） |
| [`mcp/README.md`](mcp/README.md)                                         | MCP サーバー `sazanami-mcp`        |

## 貢献

Issue や MR を歓迎します。詳しくは [`CONTRIBUTING.md`](CONTRIBUTING.md) を参照してください。

- バグ報告は [Bug テンプレート](.gitlab/issue_templates/Bug.md)、要望は [Feature Request テンプレート](.gitlab/issue_templates/Feature_Request.md) を使ってください。
- MR は [デフォルトテンプレート](.gitlab/merge_request_templates/Default.md) に沿って、概要・確認したこと・チェックリストを埋めてください。向き先は `dev` です。
- アプリの不具合や感想は、アプリ内のフィードバック（設定 → フィードバック）からも送れます。
