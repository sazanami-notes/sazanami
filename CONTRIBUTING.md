# 貢献ガイドライン

Sazanami への Issue・MR を歓迎します。このドキュメントは開発に参加するときの最小限のルールです。サービスや環境の説明は [README.md](README.md) を参照してください。

## 前提

- パッケージマネージャは **bun** を使います（npm / yarn は使いません）。
- 開発環境のセットアップは README の「クイックスタート」と同じです。

  ```bash
  git clone https://gitlab.com/sazanami-notes/sazanami.git
  cd sazanami
  bun install
  cp .env.example .env   # ローカルは既定値のままで動く
  bun run db:migrate
  bun run dev
  ```

## ブランチ

- `dev` が開発の基点です。機能追加・修正は **`dev` から** ブランチを切ります。
- 接頭辞は次の3つを使います。
  - `feat/<内容>` — 新機能
  - `fix/<内容>` — バグ修正
  - `chore/<内容>` — 依存更新・設定・ドキュメントなど
- `main`（安定版）と `beta`（ベータ）へは直接 push しません。昇格はリリース手順で行います（[README.md](README.md) の「ブランチとリリース体制」）。
- スキーマを変える変更は、`drizzle/` にマイグレーションを追加し、後方互換な「追加のみ」にしてください。破壊的変更は「追加 → 移行 → 削除」の2リリースに分けます。

## 変更を出す前に

CI と同じ順で検証してください。

```bash
bun run lint      # prettier --check + eslint
bun run check     # svelte-check（型）
bun run test      # vitest（unit + integration）
bun run build
```

- UI を変えたら、`dev` 環境またはローカルのスクリーンショットを MR に添付してください。

## コミット

- コミットメッセージは**日本語**で書きます。
- 接頭辞を推奨します: `feat:` / `fix:` / `docs:` / `chore:` / `refactor:` / `test:`（例: `feat(note): ノートの切り出しに対応`）。
- 1トピック1コミットを目安に、関係ない変更を混ぜないでください。

## マージリクエスト（MR）

- 向き先は **`dev`** です（`main` / `beta` へは出しません）。
- [デフォルトテンプレート](.gitlab/merge_request_templates/Default.md) に沿って、概要・確認したこと・チェックリストを埋めてください。関連する Issue があれば `Closes #<番号>` で紐づけます。
- CI の `test` ジョブ（check / eslint / test）が通っていることを確認してください。
- `dev` にマージされると、CI が自動で dev 環境（<https://dev.sazanami-note.app>）へデプロイします。

## Issue・フィードバック

- バグ報告は [Bug テンプレート](.gitlab/issue_templates/Bug.md)、要望は [Feature Request テンプレート](.gitlab/issue_templates/Feature_Request.md) を使います。
- アプリの不具合や感想は、アプリ内の「設定 → フィードバック」からも送れます。
- **秘密情報（トークン・パスワード・個人情報）を Issue / MR に書かないでください。**
- セキュリティの脆弱性は公開の Issue に書かず、[.github/SECURITY.md](.github/SECURITY.md) の連絡先までご報告ください。

## 行動規範

[.github/CODE_OF_CONDUCT.md](.github/CODE_OF_CONDUCT.md) に従ってください。
