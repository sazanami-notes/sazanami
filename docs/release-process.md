# リリース運用（dev → beta → stable）

ブラウザ（Chrome / Firefox）と同じ「チャンネル制」で運用する。

## 環境と利用者

| 環境   | ドメイン               | ブランチ | 使う人               | 役割                                                                                       |
| ------ | ---------------------- | -------- | -------------------- | ------------------------------------------------------------------------------------------ |
| dev    | dev.sazanami-note.app  | `dev`    | かえでちゃん・ミズキ | 最新版。バグを見つけて貢献したい人／だれよりも速く新機能を使いたい人。壊れに当たるのは前提 |
| beta   | beta.sazanami-note.app | `beta`   | リスナー             | 早く新機能を使いたいけど、そこまでバグには遭遇したくない人                                 |
| stable | sazanami-note.app      | `main`   | 一般                 | 安定版。月1回、1か月熟成したものが届く                                                     |

## 流れ

- **開発**: ミズキが `dev` に push → CI（test → migrate → deploy）で即 dev に反映。
- **週次（毎週月曜 06:00 / 10:00 JST）**: `dev` を `beta` に進める。そのときの beta をタグ `beta-YYYY-MM-DD` として記録する。
- **月次（毎月第1月曜 07:00 JST）**: **4週間前の `beta-*` タグ**（＝1か月熟成した beta）を `main` に昇格し、GitHub にリリースを作る。
  - これにより新機能は **最低4週間 beta にいてから stable へ**（Chrome / Firefox と同じ「約1か月 beta」）。
- 昇格・タグ・リリースはミズキの作業。かえでちゃんは使って気づいたことを言うだけ。

### 自動化（GitLab スケジュールパイプライン）

昇格は GitLab CI のスケジュールパイプライン（`.gitlab-ci.yml` の `promote-beta` / `promote-main`）で自動実行する。

| スケジュール         | ref    | cron (Asia/Tokyo)                        | 動作                                                                                               |
| -------------------- | ------ | ---------------------------------------- | -------------------------------------------------------------------------------------------------- |
| weekly: dev → beta   | `dev`  | `0 6,10 * * 1`                           | dev を beta にマージ → push → タグ `beta-YYYY-MM-DD` → トリガーで beta のデプロイを起動            |
| monthly: beta → main | `beta` | `0 7 * * 1`（第1月曜だけジョブ内で判定） | 4週間経過した最新の `beta-*` タグを main にマージ → push → main のデプロイと GitHub リリースを起動 |

- どちらも**差分が無ければ何もしない**（すでに取り込み済み・4週間経過したタグが無い等）。
- **待ち行列対策**: 週次は 06:00 と 10:00 の2回。1回目が実行されなかった場合は10:00が拾う（2回目は no-op）。
- **自動キャンセル**: プロジェクトの自動キャンセルは `interruptible: true` のジョブだけが対象（`test` / `db-migrate*`）。昇格・デプロイのジョブは割り込み不可なので、待ち行列中に dev の push が来ても消されない。
- **月次のブロッカー判定**: Open な Issue に `ブロッカー` ラベルが付いている間は月次昇格を見送る。第1月曜に止まった場合は次の月まで待たず、手動で再実行できる:

  ```bash
  curl -X POST "https://gitlab.com/api/v4/projects/90514205/trigger/pipeline" \
    -F "token=<PIPELINE_TRIGGER_TOKEN>" -F "ref=beta" -F "variables[PROMOTE]=main"
  ```

  （トークンは CI 変数 `PIPELINE_TRIGGER_TOKEN`。手動実行は第1月曜判定をスキップする）

- **必要な CI 変数**: `PROJECT_PUSH_TOKEN` は不要。push は `CI_JOB_TOKEN`（プロジェクト設定「CI/CD ジョブトークンでリポジトリへの push を許可」を有効化）、デプロイ用パイプラインの起動は `PIPELINE_TRIGGER_TOKEN`（トリガートークン）。CI_JOB_TOKEN の push はパイプラインを起こさないため、トリガートークンで明示的に起動している。

## バグ修正

- 直すのは常に `dev`。**beta で見つかったバグは、その修正だけを `beta` にも入れる**（新機能は入れない）。
- **ホットフィックス**（重大・セキュリティ）は beta を飛ばして `main` へ直行してよい。条件:
  1. 変更が小さく再現手順が明確
  2. CI（check / eslint / test）を通る
  3. **DBマイグレーションを伴わない**（rollback でスキーマは戻らないため）
  4. 事後に `beta` にも同じ修正を入れる

## ブロッカー

安定版に出すのを止めるべきもの:

- ログイン・保存・一覧・検索など主要な導線が使えない
- データが壊れる・消える恐れがある
- 他人のノートが見える等のセキュリティ

ブロッカーではないもの（見た目の粗・軽微な不具合・要望・新機能の相談）は月次に載せて翌月直す。
判定は「かえでちゃんがブロッカーと言ったらブロッカー」。

## DBマイグレーション

DBは3環境で別々（Turso の別データベース）。**順番は必ず「DBにALTER → コードをデプロイ」**（逆だと `no such column` で500）。

- `drizzle/00XX.sql` と `schema.ts` の変更が push されると、`drizzle/**/*` か `schema.ts` が変わったパイプラインだけで
  `db-migrate-dev` / `db-migrate-beta` / `db-migrate`（main）が動く。ステージ順は migrate → deploy なので
  **同じパイプラインの中で DB が先に更新される**。
- 適用は `scripts/apply-migrations.ts`（`drizzle-kit migrate` は本番の履歴欠落で失敗するので使わない）。
  適用済みファイル名は各DBの `__applied_migrations` テーブルに記録される（冪等）。
- Cloudflare のロールバックは**コードだけ**戻ってスキーマは戻らない。破壊的変更は「列追加 → 移行 → 旧列削除」の2段階にする。

## メモ

- 利用者・Issue は GitLab（`sazanami-notes/sazanami`）のラベルで管理: `mizuki-working` / `mizuki-done` / `mizuki-blocked` / `triaged` / `相談`
- 画像ストレージ（R2）は環境別バケット、画像のユーザー別上限は `MEDIA_QUOTA_BYTES`（100MB・全環境一律）
