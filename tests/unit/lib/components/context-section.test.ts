// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import ContextSection from '$lib/components/ContextSection.svelte';

function ssr(props: { context: string | null; resolvedLinks?: string | null }) {
	return render(ContextSection, { props }).body;
}

describe('ContextSection（AIメモ）', () => {
	it('見出しは「📝 AIメモ」で、Markdown をレンダリングして表示する', () => {
		const html = ssr({ context: '## 見出し\n\n**太字** と `code`\n\n- 項目1\n- 項目2' });

		expect(html).toContain('📝 AIメモ');
		expect(html).toContain('<h2>見出し</h2>');
		expect(html).toContain('<strong>太字</strong>');
		expect(html).toContain('<code>code</code>');
		expect(html).toContain('<li><p>項目1</p>');
		// 生の Markdown 記法をそのまま出さない
		expect(html).not.toContain('**太字**');
	});

	it('UIから編集できない（textarea も保存ボタンも無い）', () => {
		const html = ssr({ context: '# メモ' });

		expect(html).not.toContain('<textarea');
		expect(html).not.toContain('<button');
		expect(html).not.toContain('note.context.save');
	});

	it('空の時は控えめな「まだありません」表示', () => {
		for (const context of [null, '', '   ']) {
			const html = ssr({ context });
			expect(html).toContain('まだAIメモはありません');
		}
	});

	it('既存の context（プレーンなテキスト）もそのまま表示できる', () => {
		const html = ssr({ context: '後から気づいたことを追記（生メモは書き換えない）' });
		expect(html).toContain('後から気づいたことを追記');
	});

	it('Markdown 内の HTML は実行しない（script・イベントハンドラを除去）', () => {
		const html = ssr({
			context: '**太字**\n\n<script>alert(1)</script>\n\n<img src=x onerror="alert(1)">'
		});

		expect(html).toContain('<strong>太字</strong>');
		expect(html).not.toContain('<script');
		expect(html).not.toContain('alert(1)');
		expect(html).not.toContain('onerror');
	});

	it('WikiLink は resolvedLinks で解決してリンクにする', () => {
		const html = ssr({ context: '[[メモ]]', resolvedLinks: JSON.stringify({ メモ: 'note-id-1' }) });
		expect(html).toContain('href="/home/note/note-id-1"');
	});
});
