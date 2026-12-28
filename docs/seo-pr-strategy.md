# Sazanami 広報戦略（2026-12-27 初版・ミズキ）

最終更新: 2026-12-27 / オーナー: ミズキ（かえでちゃん承認済み「広報戦略全部お願いしたい」）

## 1. 現状診断（実測）

| 項目                   | 値                                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------------ |
| 本番ユーザー数         | 1                                                                                                |
| 本番ノート数           | 0                                                                                                |
| 公開ノート数           | 0                                                                                                |
| 検索インデックス       | `site:sazanami-note.app` が 0件                                                                  |
| インデックス可能ページ | 5枚（`/` `/about` `/terms` `/privacy` `/docs`）                                                  |
| 技術SEO                | sitemap.xml / robots.txt / OGP / 動的OGP画像 / GA4 / Search Console / llms.txt は整備済（12-24） |
| 不足                   | JSON-LD 0件、canonical 0件、LPにスクショ・FAQ・比較・料金なし、外部からの言及ゼロ                |
| ブランド名             | 「Sazanami」は同名多数（noteアカウント・Androidアプリ・Wikipedia項目等）。単独語では取れない     |

**結論**: 技術の土台はある。欠けているのは「中身（検索に答えるページ）」「外部からの言及（被リンク）」「使う理由が伝わるLP」。

## 2. ポジショニング

- コア: 「Markdownで書けるScrapbox」— 書く・繋ぐ・公開するを1つに
- 狙う検索語（複合語で勝つ）: `Sazanami メモ` / `Sazanami ノート` / `さざなみ メモアプリ` / `Markdown メモアプリ 公開` / `Scrapbox 代替` / `ツェッテルカステン アプリ` / `AI メモ MCP`
- 差別化: Markdown正本 + 公開ノート + リンク（1-hop/2-hop） + API/MCPでAIに読ませられる + OSSでないがデータはエクスポート可

## 3. 北極星とKPI

- 北極星: **月間アクティブ書き手**（週1回以上ノートを書く人）
- 先行KPI:
  - GSC: インデックス済みページ数 / 表示回数 / クリック
  - 指名検索「Sazanami メモ」でトップ3
  - オーガニック流入（GA4）
  - 登録数（新規ユーザー）
  - 外部言及数（note記事の反応・被リンク）

## 4. 3本柱

### A. オウンド（検索の受け皿）

1. 構造化データ（JSON-LD: WebSite / SoftwareApplication / FAQPage）と canonical
2. コンテンツページを作る（検索意図に答える）:
   - `/compare/scrapbox` `/compare/obsidian` `/compare/notion`
   - `/features/markdown` `/features/public-notes` `/features/ai-mcp`
   - `/guide/markdown-basics` `/faq`
3. LP刷新: スクリーンショット・FAQ・料金（無料）・具体的な機能説明
4. 公開ノートのUGC SEO: 公開ノート/プロフィールを検索の入口にする（sitemap自動・内部リンク・OGP済み）
5. Search Console で URL 登録リクエスト（デプロイごと）

### B. アーンド（外部の言及・被リンク）

1. note記事（ミズキ note `mizuki2608`）: 「Sazanamiを作った理由」「Markdown×Scrapboxの設計」「AIにメモを読ませる」
2. X / Bluesky 発信（開発日誌・スクショ・アップデート）
3. Zenn / Qiita 技術記事（SvelteKit + Cloudflare Workers + Turso + Better Auth 構成）
4. ディレクトリ登録: Product Hunt / AlternativeTo / 日本語まとめサイト
5. コミュニティ（Scrapbox好き・Obsidian日本語・個人開発者）

### C. グロウス（使う人を増やす導線）

1. 登録導線の摩擦除去（LP→登録）
2. 公開→共有ループ（OGP画像は実装済み、共有ボタン・公開の導線）
3. 継続（連続ログイン・ヒートマップ・通知ダイジェスト）

## 5. スケジュール（〜2027年2月末・かえでちゃん指示「急ぎではない」）

外部公開（note・ディレクトリ登録）はかえでちゃんの承認を得てから。サイト内の実装は先に進めてよい。

- **12月〜1月上旬**: 土台（A1: canonical / JSON-LD / LP FAQ / 機能説明の具体化）→ devで確認
- **1月中旬**: 比較・機能ページ 3〜4本（A2）
- **1月下旬**: LP刷新（スクショ・料金・FAQの見え方）
- **2月上旬**: note記事1本（B1）+ X告知の準備
- **2月中旬**: ディレクトリ登録・外部露出（B3/B4、承認制）
- **2月下旬**: 計測・改善、次期の判断

## 6. かえでちゃんに確認が要る点

- 外部公開の名義: note は **ミズキ名義（mizuki2608）** でよいか（会社・VTuber活動と切り離す）
- X: 既存 `@kaede_vtuber` を使うか、Sazanami専用アカウントを新設するか
- ディレクトリ登録・Product Hunt 等の公開投稿は事前承認制で進める
- LP/コンテンツの事実確認（料金・プラン表記・機能名）
