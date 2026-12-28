import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { createRawSnippet } from 'svelte';
import type { Component } from 'svelte';
// 公開 /docs と LLM 向けテキストを直接 SSR / ハンドラ実行して検証する。
import DocsPage from '../../../src/routes/(docs)/docs/+page.svelte';
import DocsLayout from '../../../src/routes/(docs)/+layout.svelte';
import TokensPage from '../../../src/routes/(app)/settings/tokens/+page.svelte';
import { GET as getLlmsTxt } from '../../../src/routes/llms.txt/+server';
import { GET as getLlmsFullTxt } from '../../../src/routes/llms-full.txt/+server';

const Page = DocsPage as unknown as Component<{ data: Record<string, unknown> }>;
const Layout = DocsLayout as unknown as Component<{
	data: Record<string, unknown>;
	children: import('svelte').Snippet;
}>;
const Tokens = TokensPage as unknown as Component<{
	data: Record<string, unknown>;
	form: Record<string, unknown> | null;
}>;

const children = createRawSnippet(() => ({
	render: () => '<p>本文</p>'
}));

const ORIGIN = 'https://sazanami.example';

describe('公開ドキュメントページ /docs', () => {
	it('API v1 と MCP の見出し・主要な内容を出す', () => {
		const html = render(Page, { props: { data: {} } }).body;

		expect(html).toContain('Sazanami API v1');
		expect(html).toContain('MCP サーバー（sazanami-mcp）');
		expect(html).toContain('id="api"');
		expect(html).toContain('id="mcp"');
		expect(html).toContain('href="#mcp"');
		// API 仕様への導線（Scalar が読み込む OpenAPI JSON）
		expect(html).toContain('href="/api/v1/openapi.json"');
		// トークン発行画面への導線
		expect(html).toContain('href="/settings/tokens"');
	});

	it('MCP の環境変数・設定例・全11ツール・GitLab リンクを出す', () => {
		const html = render(Page, { props: { data: {} } }).body;

		expect(html).toContain('SAZANAMI_TOKEN');
		expect(html).toContain('SAZANAMI_BASE_URL');
		expect(html).toContain('https://dev.sazanami-note.app');
		expect(html).toContain('mcp_servers:');
		expect(html).toContain('mcpServers');
		for (const tool of [
			'list_notes',
			'get_note',
			'search_notes',
			'create_note',
			'update_note',
			'get_links',
			'export_notes',
			'import_notes',
			'list_images',
			'get_image',
			'set_image_alt'
		]) {
			expect(html, tool).toContain(tool);
		}
		expect(html).toContain('href="https://gitlab.com/sazanami-notes/sazanami/-/tree/main/mcp"');
		expect(html).toContain('rel="noopener noreferrer"');
	});

	it('レイアウトはアプリのサイドバーを出さず、公開ページとして幅広で表示する', () => {
		const html = render(Layout, {
			props: { data: { session: null }, children }
		}).body;

		expect(html).toContain('max-w-6xl');
		expect(html).toContain('本文');
		expect(html).not.toContain('drawer');
		expect(html).not.toContain('main-menu-drawer');
		// 未ログインはトップへ戻る導線
		expect(html).toContain('href="/"');
		expect(html).not.toContain('href="/home"');
	});

	it('ログイン済みならヘッダーに「アプリに戻る」(/home) を出す', () => {
		const html = render(Layout, {
			props: { data: { session: { id: 'session-1' } }, children }
		}).body;

		expect(html).toContain('href="/home"');
		expect(html).toContain('アプリに戻る');
		expect(html).not.toContain('drawer');
	});
});

describe('トークン画面の /docs 導線', () => {
	it('発行ボタンの近くに API・MCP の使い方へのリンクを出す', () => {
		const html = render(Tokens, {
			props: { data: { tokens: [] }, form: null }
		}).body;

		expect(html).toContain('href="/docs"');
		expect(html).toContain('API・MCPの使い方');
	});
});

describe('GET /llms.txt', () => {
	it('text/plain で主要なリンクを持つ llms.txt を返す', async () => {
		const response = await getLlmsTxt({
			url: new URL(`${ORIGIN}/llms.txt`)
		} as unknown as Parameters<typeof getLlmsTxt>[0]);
		const body = await response.text();

		expect(response.status).toBe(200);
		expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
		expect(body.startsWith('# Sazanami\n')).toBe(true);
		expect(body).toContain('\n> ');
		expect(body).toContain(`](${ORIGIN}/docs)`);
		expect(body).toContain(`](${ORIGIN}/docs#mcp)`);
		expect(body).toContain(`](${ORIGIN}/api/v1/openapi.json)`);
		expect(body).toContain('https://gitlab.com/sazanami-notes/sazanami');
		expect(body).toContain('https://gitlab.com/sazanami-notes/sazanami/-/tree/main/mcp');
		expect(body).toContain(`](${ORIGIN}/llms-full.txt)`);
	});
});

describe('GET /llms-full.txt', () => {
	it('API 契約と MCP ガイドの本文を連結して text/plain で返す', async () => {
		const response = await getLlmsFullTxt({
			url: new URL(`${ORIGIN}/llms-full.txt`)
		} as unknown as Parameters<typeof getLlmsFullTxt>[0]);
		const body = await response.text();

		expect(response.status).toBe(200);
		expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
		expect(body).toContain('# Sazanami — Full Documentation');
		expect(body).toContain('Sazanami API v1（契約）');
		expect(body).toContain('GET /api/v1/notes');
		expect(body).toContain('sazanami-mcp');
		expect(body).toContain('list_notes');
		expect(body).toContain(`索引は ${ORIGIN}/llms.txt`);
	});
});
