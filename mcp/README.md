# sazanami-mcp

Sazanami（個人用メモアプリ）の公開 REST API **v1** を [MCP](https://modelcontextprotocol.io) ツールとして公開する stdio サーバーです。
Claude Desktop / Hermes Agent などの MCP クライアントから、ノートの一覧・検索・取得・作成・更新・リンク取得、画像の一覧・取得・alt 更新ができます。

- API 契約: [`../docs/api-v1.md`](../docs/api-v1.md)
- ベースURL: `https://sazanami-note.app`（`/api/v1` 配下。ベータは `https://beta.sazanami-note.app`、開発は `https://dev.sazanami-note.app`）
- 認証: `Authorization: Bearer sznm_...`（個人アクセストークン）

## セットアップ

```bash
cd mcp
npm install
```

Sazanami の **設定 → APIトークン** でトークンを発行してください（スコープ `read` / `write`）。
読み取りだけなら `read`、作成・更新まで使うなら `write` が必要です。

### 環境変数

| 変数                | 必須     | 既定値                          | 説明                                                                                     |
| ------------------- | -------- | ------------------------------- | ---------------------------------------------------------------------------------------- |
| `SAZANAMI_TOKEN`    | **必須** | —                               | 個人アクセストークン（`sznm_...`）。未設定なら起動時に stderr へエラーを出して終了します |
| `SAZANAMI_BASE_URL` | 任意     | `https://dev.sazanami-note.app` | API のベースURL（末尾スラッシュ不要）                                                    |

```bash
export SAZANAMI_TOKEN="sznm_xxxxxxxxxxxx"
export SAZANAMI_BASE_URL="https://dev.sazanami-note.app"   # 省略可

node index.mjs        # または npm start
```

stdio サーバーなので単体起動してもプロンプトは出ません（クライアントがパイプで繋ぐ想定）。
ログはすべて stderr に出ます。

## MCP クライアント設定例

### Hermes Agent（`~/.hermes/config.yaml`）

```yaml
mcp_servers:
  sazanami:
    command: node
    args:
      - /home/mizuki/workspace/sazanami/mcp/index.mjs
    env:
      SAZANAMI_TOKEN: sznm_xxxxxxxxxxxx
      SAZANAMI_BASE_URL: https://dev.sazanami-note.app
```

### Claude Desktop（`claude_desktop_config.json`）

```json
{
	"mcpServers": {
		"sazanami": {
			"command": "node",
			"args": ["/home/mizuki/workspace/sazanami/mcp/index.mjs"],
			"env": {
				"SAZANAMI_TOKEN": "sznm_xxxxxxxxxxxx",
				"SAZANAMI_BASE_URL": "https://dev.sazanami-note.app"
			}
		}
	}
}
```

`npm link`（または `npm install -g .`）すれば `command: "sazanami-mcp"` だけでも起動できます。

## ツール一覧

| ツール          | 引数                                                       | 説明                                                                                                                      |
| --------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `list_notes`    | `status?` `q?` `limit?` `offset?`                          | ノートを更新順に一覧する（`status` はカンマ区切り可、既定は `box-deleted` 以外すべて）                                    |
| `get_note`      | `id`                                                       | ノート1件を本文・タグ込みで取得する                                                                                       |
| `search_notes`  | `q`, `semantic?`, `limit?`                                 | キーワード全文検索。`semantic: true` で意味検索（類似度スコア順）                                                         |
| `create_note`   | `title?` `content?` `status?` `tags?`                      | ノートを新規作成する（結果に `id` とタイトルを含む）                                                                      |
| `update_note`   | `id`, `title?` `content?` `status?` `isPublic?` `context?` | ノートを部分更新する（結果に `id` とタイトルを含む）                                                                      |
| `get_links`     | `id`                                                       | 1ホップ / 2ホップリンクとバックリンクを取得する                                                                           |
| `export_notes`  | `limit?` `cursor?`                                         | ノートを JSON でまとめて吸い出す（バックアップ・移行用。`limit` は1〜500、既定100）                                       |
| `import_notes`  | `notes`, `skipExistingTitles?`                             | `export_notes` が返したノート配列を投入する（同名タイトルは既定でスキップ）                                               |
| `list_images`   | `missingAlt?` `limit?` `offset?`                           | 自ユーザーのノート本文に含まれる画像（`/uploads/<key>`）を更新順に一覧する。`missingAlt: true` で alt 未設定の画像だけ    |
| `get_image`     | `key`                                                      | 所有者本人の画像バイトを取得し、MCP の image コンテンツとして返す（`key` は `<ULID>.<ext>` でも `/uploads/<key>` でも可） |
| `set_image_alt` | `noteId`, `url`, `alt`                                     | ノート内の該当画像すべての alt を書き換える（本文と content_doc の両方。`alt` は空文字可）                                |

- `status` の値: `inbox` / `box` / `archived` / `trash` / `box-archived` / `box-deleted`
- **AIメモ（`context`）**: ノート詳細画面の「📝 AIメモ」に Markdown をそのまま保存・表示する領域。UI からは編集できず、`update_note` の `context` に Markdown 文字列を渡して設定する（`null` でクリア）。ノート本文（`content`）とは別枠なので、AI にノート全体を書き換えさせず追記・要約を残したい時は `context` を使うのが安全。`content` の更新も従来どおり可能。
- 成功時は API の JSON をそのまま整形して返します。
- HTTP エラーは例外で落とさず、`Sazanami API エラー: HTTP 404 / error.code=not_found / <message>` の形式で `isError: true` として返します。

## 動作確認（stdio スモークテスト）

```bash
SAZANAMI_TOKEN=dummy node -e '
const { spawn } = require("node:child_process");
const p = spawn("node", ["index.mjs"], { stdio: ["pipe", "pipe", "inherit"] });
let buf = "";
p.stdout.on("data", (d) => {
  buf += d;
  for (const line of buf.split("\n").slice(0, -1)) {
    const msg = JSON.parse(line);
    if (msg.id === 2) { console.log(msg.result.tools.map((t) => t.name).join(",")); p.kill(); }
  }
});
p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "smoke", version: "0" } } }) + "\n");
setTimeout(() => p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }) + "\n"), 300);
'
```
