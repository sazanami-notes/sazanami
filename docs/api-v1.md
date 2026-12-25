# Sazanami API v1（契約）

最終更新: 2026-12-26

外部クライアント（MCP・スクリプト・将来のモバイルアプリ）向けの公開API。
実装は `src/routes/api/v1/**`。認証は `src/lib/server/api-auth.ts`。

## 認証

```
Authorization: Bearer sznm_xxxxxxxx
```

- 個人アクセストークン（`api_tokens` テーブルにSHA-256で保存）
- スコープ: `read` / `write`（カンマ区切りで複数）
- ブラウザからのセッションCookieでも動く（内部利用・スコープは read+write）
- トークン管理（`/api/tokens`）は**セッションのみ**許可。トークンでは管理できない

## 共通

- ベースパス: `/api/v1`
- エラー: `{ "error": { "code": "not_found", "message": "..." } }`
- CORS: `*`（`access-control-allow-origin: *`）、`OPTIONS` は 204
- 日時: ISO 8601 文字列
- すべての操作は認証ユーザーのノートに限定される（他人のノートは404）

### ノートの形

完全形（`note`）:

```json
{
	"id": "01J...",
	"title": "タイトル",
	"slug": "title-abc123",
	"content": "# Markdown",
	"status": "box",
	"isPublic": false,
	"isPinned": false,
	"parentId": null,
	"context": null,
	"createdAt": "2026-11-09T03:00:00.000Z",
	"updatedAt": "2026-11-09T03:00:00.000Z",
	"resolvedLinks": {},
	"tags": ["tag1"]
}
```

一覧用（`noteSummary`）= `note` から `content` と `context` を除き、`excerpt`（本文先頭200文字・改行は空白化）を足したもの。`context` は単体取得（`GET /api/v1/notes/{id}`）で取得する。

`context` は **AIメモ**（Markdown をそのまま保存するテキスト）。ノート詳細画面では読み取り専用で Markdown として表示され、更新は API / MCP から行う。ノート本文（`content`）とは別枠で、AI にノート全体を書き換えさせずに追記・要約を残したい場合は `context`（AIメモ）を使うのが安全。

## エンドポイント

### `GET /api/v1/health`（認証不要）

`{ "ok": true, "version": "v1" }`

### `GET /api/v1/me`（read）

`{ "user": { "id", "name", "username", "image" } }`

### `GET /api/v1/notes`（read）

クエリ:

- `status`: カンマ区切り（`inbox,box,archived,trash,box-archived,box-deleted`）。既定は **`box-deleted` を除く全部**
- `q`: タイトル・本文の部分一致
- `tag`: タグ名
- `limit`: 既定20・最大100
- `offset`: 既定0
- `sort`: `updated`（既定） | `created` | `title`
- `order`: `desc`（既定） | `asc`
- `include`: `content` を指定した時だけ本文を含む

レスポンス: `{ "notes": [noteSummary], "total": 123, "limit": 20, "offset": 0 }`

### `POST /api/v1/notes`（write）

ボディ:

```json
{
	"title": "任意",
	"content": "任意",
	"status": "inbox|box|...",
	"isPublic": false,
	"parentId": null,
	"tags": ["a"]
}
```

- `title` 省略時 `Untitled Note`、`status` 省略時 `inbox`
- `slug` は自動生成（`$lib/utils/slug` の `generateSlug`）
- 保存後に `updateNoteLinks` でリンク解決
- `parentId` は同一ユーザーのノートのみ許可（違反は400）

レスポンス: 201 `{ "note": note }`

### `GET /api/v1/notes/{id}`（read）

`{ "note": note }`

### `PUT /api/v1/notes/{id}`（write）

ボディ（部分更新・指定したフィールドだけ更新）:
`title` / `content` / `status` / `isPublic` / `isPinned` / `context`

- `title` 変更時は `updateBacklinksOnTitleChange` を呼ぶ
- `title` / `content` 変更時は `updateNoteLinks` を呼ぶ
- `context` は AIメモ。Markdown 文字列をそのまま保存し、`null` でクリアする。ノート詳細の「📝 AIメモ」に Markdown として表示される
- 何も変わらなければ200で現状を返す
- `updatedAt` は更新時のみ更新

> ノート本文（`content`）は API / MCP からも従来どおり更新できる。ただし本文はアプリのエディタで書く想定で、AI にノート全体を書き換えさせず追記・要約を残したい用途では AIメモ（`context`）を使うのが安全。

レスポンス: `{ "note": note }`

### `DELETE /api/v1/notes/{id}`（write）

- 既定: ゴミ箱へ移動（`status = 'trash'`）
- `?permanent=true`: 完全削除（`deleteNote`）

レスポンス: `{ "id": "...", "deleted": true, "permanent": false }`

### `GET /api/v1/search?q=...`（read）

クエリ: `q`（必須）, `limit`（既定20・最大100）, `offset`, `status`（既定は `trash` と `box-deleted` を除外）

レスポンス: `{ "notes": [noteSummary], "total": 1, "q": "..." }`

### `GET /api/v1/notes/{id}/links`（read）

`{ "oneHopLinks": [noteSummary], "backlinks": [noteSummary], "twoHopLinks": [noteSummary] }`

### `GET /api/v1/export`（read）

全ノートを吸い出す。`format=json`（既定）はJSON、`format=md` は frontmatter 付き Markdown の ZIP。

- クエリ: `format`（`json`|`md`）, `limit`（既定5000・最大20000）, `cursor`（前回の `nextCursor`）
- レスポンス（json）: `{ "version": 1, "exportedAt": "...", "count": 12, "nextCursor": null, "notes": [exportNote] }`
- `exportNote` = `{ id, title, content, status, isPublic, isPinned, tags[], createdAt, updatedAt, parentId }`

### `POST /api/v1/import`（write）

`{ "notes": [exportNote], "skipExistingTitles": true }` を投入する。1回500件まで。
`skipExistingTitles` は既定 `true` で、同名タイトルのノートはスキップ（Boxのタイトル一意制約を踏まない）。

- レスポンス: `{ "imported": 3, "skipped": 1, "failed": 0, "errors": [] }`
- Markdown/ZIP のインポートは Web UI（`/settings/import`）側の担当

### `GET /api/v1/images`（read）

自ユーザーのノート本文に含まれる画像（`/uploads/<key>`）を一覧する。
`attachments` に本人所有の行がある画像だけを対象にする（他人の添付や存在しないキーは含めない）。

クエリ:

- `missingAlt`: `1` または `true` で alt 未設定の画像だけに絞る。未設定扱いは「空」「ファイル名と一致（拡張子あり・なし・大文字小文字無視）」「key やその basename と一致」
- `limit`: 1〜100・既定50
- `offset`: 既定0

並びはノートの `updatedAt` 降順（同一ノート内は本文出現順）。`url` は `/uploads/<key>` に正規化する。

レスポンス:

```json
{
	"images": [
		{
			"noteId": "01J...",
			"noteTitle": "タイトル",
			"url": "/uploads/01JABC.png",
			"key": "01JABC.png",
			"alt": "photo.png",
			"missingAlt": true,
			"updatedAt": "2026-12-26T03:00:00.000Z"
		}
	],
	"total": 1,
	"limit": 50,
	"offset": 0
}
```

### `GET /api/v1/images/{key}`（read）

所有者本人の画像バイトを返す（Bearer の read トークンでも取得できる配信エンドポイント）。
`attachments` に本人所有の行が無い場合は **404**（他人の画像・存在しないキーは同じ404）。

- `key` は `/uploads/<key>` の `<key>` 部分（例: `01JABC.png`）
- `..` やスラッシュを含む不正なキーは **400**（`invalid_key`）
- 拡張子は `png` / `jpg` / `jpeg` / `gif` / `webp` / `avif` のみ。Content-Type は拡張子から決定する
- `x-content-type-options: nosniff` と `content-security-policy: default-src 'none'; sandbox` を付ける
- `cache-control: private, max-age=60`、CORSヘッダー（`access-control-allow-origin: *`）付き
- R2未設定時は404

レスポンス: 画像バイト（`image/png` など）

### `PUT /api/v1/images/alt`（write）

ノート本文（Markdown）と `content_doc`（Tiptap JSON）の該当画像すべての `alt` だけを書き換える。
他の本文・タイトル・ステータス・リンク・埋め込み・通知には触れない。

ボディ:

```json
{
	"noteId": "01J...",
	"url": "/uploads/01JABC.png",
	"alt": "夕焼けに染まる海辺の写真"
}
```

- `url` は `/uploads/<key>` でも絶対URLでも可（key に正規化する）
- `alt` は文字列（空文字OK＝装飾画像として alt を消す）。`]`・改行・制御文字は除去、前後空白は trim、最大300字
- ノートは認証ユーザー本人のもののみ（他人のノート・存在しないノートは404）
- ノート本文に該当画像が無ければ **422**（`image_not_found`）
- `content_doc` が null のままなら null のままで保存する（消さない）
- 本文が変わらない（同じ alt 等）ときは `updatedAt` を更新しない

レスポンス:

```json
{ "ok": true, "noteId": "01J...", "url": "/uploads/01JABC.png", "alt": "夕景", "updated": 1 }
```

`updated` は本文中で一致した画像の数。

## レート制限

未実装（TODO）。トークン単位の `lastUsedAt` のみ記録している。
外部公開時はCloudflareのRate Limitingバインディングを付ける。

## 実装メモ

- 認証: `getPrincipal(request)` → `{ userId, scopes, tokenId? }`
- スコープ判定: `hasScope(principal, 'write')`
- レスポンス: `apiJson` / `apiError` / `preflight`（`$lib/server/api-response`）
- 既存のセッション用API（`/api/notes`）はそのまま残す。v1は別実装（内部UIを壊さない）
