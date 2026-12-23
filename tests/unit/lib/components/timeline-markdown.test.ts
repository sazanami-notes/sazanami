import { describe, it, expect } from 'vitest';
import { render } from 'svelte/server';
import TimelinePost from '$lib/components/TimelinePost.svelte';
import MemoCard from '$lib/components/MemoCard.svelte';
import QuickCapture from '$lib/components/QuickCapture.svelte';
import type { Note } from '$lib/types';

const base = {
	id: 'note-1',
	title: '',
	content: '',
	createdAt: new Date(),
	updatedAt: new Date(),
	isPublic: false,
	userId: 'user-1',
	tags: [],
	resolvedLinks: null
} as unknown as Note;

describe('TimelinePost markdown rendering', () => {
	it('renders markdown typed in the quick capture box', () => {
		const note = {
			...base,
			content:
				'**太字** と `code`\n\n# 見出し\n\n- りんご\n- みかん\n\n[リンク](https://example.com)'
		};
		const { body } = render(TimelinePost, { props: { note } });

		expect(body).toContain('<strong>太字</strong>');
		expect(body).toContain('<code>code</code>');
		expect(body).toContain('<h1>見出し</h1>');
		expect(body).toContain('<ul>');
		expect(body).toContain('href="https://example.com"');
		// 記号がそのまま出ていないこと
		expect(body).not.toContain('**太字**');
		expect(body).not.toContain('# 見出し');
	});

	it('keeps XSS out of the card', () => {
		const note = { ...base, content: '**太字**\n\n<script>alert(1)</script>' };
		const { body } = render(TimelinePost, { props: { note } });
		expect(body).toContain('<strong>太字</strong>');
		expect(body).not.toContain('<script>alert(1)</script>');
	});

	it('keeps wiki links and note embeds working', () => {
		const note = { ...base, content: '**太字** [[メモ]] ![[別のノート]]' };
		const { body } = render(TimelinePost, { props: { note } });
		expect(body).toContain('<strong>太字</strong>');
		expect(body).toContain('wiki-link');
		expect(body).toContain('note-embed:');
	});

	it('renders Tiptap HTML notes without double parsing', () => {
		const note = { ...base, content: '<p><strong>HTML</strong></p>' };
		const { body } = render(TimelinePost, { props: { note } });
		expect(body).toContain('<strong>HTML</strong>');
	});
});

describe('MemoCard markdown rendering (Box)', () => {
	it('renders the same markdown as the timeline', () => {
		const note = { ...base, content: '**太字**\n\n# 見出し\n\n- りんご' };
		const { body } = render(MemoCard, { props: { note, linkToDetail: true } });

		expect(body).toContain('<strong>太字</strong>');
		expect(body).toContain('<h1>見出し</h1>');
		expect(body).toContain('<ul>');
		expect(body).not.toContain('**太字**');
	});
});

describe('QuickCapture input', () => {
	it('renders a lightweight textarea until focused (lazy Tiptap)', () => {
		const { body } = render(QuickCapture, { props: {} });
		expect(body).toContain('<textarea');
		expect(body).not.toContain('<input');
		expect(body).not.toContain('tiptap');
		expect(body).toContain('Markdown');
		expect(body).toContain('Ctrl+Enter');
		expect(body).toContain('保存');
	});
});
