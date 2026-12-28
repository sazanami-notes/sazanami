import type { RequestHandler } from '@sveltejs/kit';

/**
 * /llms.txt — LLM 向けのドキュメント索引（https://llmstxt.org 形式）。
 * 公開ドキュメント・API 仕様・MCP ガイド・ソースコードへのリンクを返す。
 */
export const GET: RequestHandler = ({ url }) => {
	const origin = url.origin;
	const body = `# Sazanami

> Sazanami（さざなみ）は「Markdownで書けるScrapbox」をコンセプトにした、個人用のメモ・ノートテイキングアプリです。ノートは Markdown として保存され、[[Wikiリンク]] と ![[埋め込み]] でつなげます。公開設定にしたノートは ${origin}/p/<id>、プロフィールは ${origin}/<username> で公開できます。

## Documentation

- [API v1 ドキュメント](${origin}/docs): 公開 REST API v1 のリファレンス（Scalar 表示）。エンドポイント・認証・ノートの形を確認できます
- [MCP サーバーガイド](${origin}/docs#mcp): 公開 REST API v1 を MCP（stdio）ツールとして使うための解説。全11ツール・環境変数・設定例
- [OpenAPI 仕様](${origin}/api/v1/openapi.json): API v1 の機械可読な OpenAPI 3.1 JSON
- [llms-full.txt](${origin}/llms-full.txt): API v1 契約（docs/api-v1.md）と MCP ガイド（mcp/README.md）の全文を連結したテキスト

## Source

- [GitLab リポジトリ](https://gitlab.com/sazanami-notes/sazanami): Sazanami のソースコード（AGPL-3.0）
- [MCP サーバーのソース（mcp/）](https://gitlab.com/sazanami-notes/sazanami/-/tree/main/mcp): sazanami-mcp の実装と README
- [API v1 契約（docs/api-v1.md）](https://gitlab.com/sazanami-notes/sazanami/-/blob/main/docs/api-v1.md): API の契約文書
- [Issue 一覧](https://gitlab.com/sazanami-notes/sazanami/-/issues): 不具合報告・機能要望

## Public pages

- [トップ](${origin}/): Sazanami の紹介
- [Sazanamiについて](${origin}/about): アプリの説明と方針
- [利用規約](${origin}/terms)
- [プライバシーポリシー](${origin}/privacy)
- 公開ノート: ${origin}/p/<noteId>
- 公開プロフィール: ${origin}/<username>

## Usage notes for LLMs

- 認証には、Sazanami の「設定 → APIトークン」（${origin}/settings/tokens）で発行した個人アクセストークン（sznm_...）を Authorization: Bearer <token> ヘッダーで送ります。
- スコープは read（読み取り）と write（作成・更新）。読み取りだけなら read のみで動きます。
- API のベースパスは /api/v1 です。認証不要のヘルスチェックは ${origin}/api/v1/health です。
- MCP サーバーはリポジトリの mcp/index.mjs で、環境変数 SAZANAMI_TOKEN（必須）と SAZANAMI_BASE_URL（任意・既定 https://dev.sazanami-note.app）を使います。
`;

	return new Response(body, {
		headers: {
			'content-type': 'text/plain; charset=utf-8',
			'cache-control': 'public, max-age=300'
		}
	});
};
