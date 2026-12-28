import type { RequestHandler } from '@sveltejs/kit';
// 契約文書と MCP ガイドの全文をそのまま返す（ビルド時に文字列として取り込む）。
import apiV1Contract from '../../../docs/api-v1.md?raw';
import mcpReadme from '../../../mcp/README.md?raw';

/**
 * /llms-full.txt — /llms.txt から辿れる全文テキスト。
 * docs/api-v1.md と mcp/README.md をそのまま連結する。
 */
export const GET: RequestHandler = ({ url }) => {
	const origin = url.origin;
	const body = `# Sazanami — Full Documentation

> Sazanami の API v1 契約と MCP サーバーガイドの全文です。索引は ${origin}/llms.txt にあります。

## API v1 契約（docs/api-v1.md）

${apiV1Contract.trim()}

## MCP サーバーガイド（mcp/README.md）

${mcpReadme.trim()}
`;

	return new Response(body, {
		headers: {
			'content-type': 'text/plain; charset=utf-8',
			'cache-control': 'public, max-age=300'
		}
	});
};
