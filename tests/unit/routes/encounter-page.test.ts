import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import type { Component } from 'svelte';

vi.mock('$app/navigation', () => ({
	goto: vi.fn(),
	replaceState: vi.fn(),
	beforeNavigate: vi.fn(),
	afterNavigate: vi.fn()
}));
vi.mock('$app/state', () => ({
	page: { data: {} }
}));

import EncounterPage from '../../../src/routes/(app)/home/encounters/+page.svelte';

type EncounterPageData = {
	encounters: {
		id: string;
		userId: string;
		title: string;
		content: string | null;
		slug: string;
		createdAt: Date;
		updatedAt: Date;
		isPublic: boolean;
		isPinned: boolean;
		status: string;
		tags: string[];
		resolvedLinks: string | null;
	}[];
	user: { id: string };
	session: { id: string };
};

const Page = EncounterPage as unknown as Component<{ data: EncounterPageData }>;

function makeNote(index: number) {
	const now = new Date('2026-01-01T00:00:00Z');
	return {
		id: `note-${index}`,
		userId: 'user-1',
		title: `出会いカード ${index}`,
		content: `本文 ${index}`,
		slug: `encounter-${index}`,
		createdAt: now,
		updatedAt: now,
		isPublic: false,
		isPinned: false,
		status: 'inbox',
		tags: [],
		resolvedLinks: null
	};
}

function ssr(encounters: ReturnType<typeof makeNote>[]) {
	return render(Page, {
		props: { data: { encounters, user: { id: 'user-1' }, session: { id: 's-1' } } }
	}).body;
}

describe('出会いページ: カードグリッドとシャッフルボタン', () => {
	it('複数枚のノートカードをグリッドで表示する', () => {
		const html = ssr([makeNote(1), makeNote(2), makeNote(3), makeNote(4)]);

		expect(html).toContain('grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4');
		for (const index of [1, 2, 3, 4]) {
			expect(html).toContain(`出会いカード ${index}`);
		}
		// MemoCard のカード見出しが4枚分
		expect(html.match(/card-title/g)).toHaveLength(4);
	});

	it('シャッフルボタンを出し、フィードバックボタンは出さない', () => {
		const html = ssr([makeNote(1), makeNote(2)]);

		expect(html).toContain('シャッフル');
		expect(html).not.toContain('スルー');
		expect(html).not.toContain('また会いたい');
	});

	it('候補が無い時はおしまいメッセージを出し、グリッドは出さない', () => {
		const html = ssr([]);

		expect(html).toContain('今日の出会いはおしまい');
		expect(html).not.toContain('grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4');
		// シャッフルボタンは候補が無くても押せる（再取得できる）
		expect(html).toContain('シャッフル');
	});
});
