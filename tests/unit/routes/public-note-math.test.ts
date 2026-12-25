import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import type { Component } from 'svelte';
import PublicNotePage from '../../../src/routes/p/[id]/+page.svelte';

const Page = PublicNotePage as unknown as Component<{ data: Record<string, unknown> }>;

describe('公開ノートページ /p/[id] の数式描画', () => {
	function renderPage(content: string) {
		return render(Page, {
			props: {
				data: {
					note: {
						id: 'note-1',
						title: '数式のノート',
						content,
						updatedAt: new Date('2026-01-01T00:00:00Z')
					},
					author: {
						id: 'user-1',
						name: 'みずき',
						username: 'mizuki',
						image: null
					},
					related: {
						linked: [],
						backlinks: [],
						twoHop: [],
						sameAuthor: [],
						otherAuthors: []
					},
					ogp: {
						type: 'article',
						siteName: 'Sazanami',
						title: '数式のノート | Sazanami',
						description: '説明',
						url: 'https://sazanami.example/p/note-1',
						image: 'https://sazanami.example/ogp-default.png',
						imageAlt: '数式のノート',
						twitterCard: 'summary',
						hasImage: false
					}
				}
			}
		}).body;
	}

	it('インライン数式とブロック数式を KaTeX として出力する', () => {
		const body = renderPage('式 $E=mc^2$ です\n\n$$\n\\frac{a}{b}\n$$');

		expect(body).toContain('class="katex"');
		expect(body).toContain('class="katex-display"');
		expect(body).toContain('<math');
		expect(body).toContain('<mfrac>');
	});

	it('数式出力をサニタイズで消していない（script は消す）', () => {
		const body = renderPage('$\\sqrt{x^2}$\n\n<script>alert(1)</script>');

		expect(body).toContain('<svg');
		expect(body).toContain('viewbox="');
		expect(body).not.toContain('<script>alert(1)</script>');
	});
});
