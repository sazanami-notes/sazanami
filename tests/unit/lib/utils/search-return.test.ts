import { describe, expect, it } from 'vitest';

import { encounterReturnUrl, resolveNoteBackUrl, searchReturnUrl } from '$lib/utils/search-return';

describe('search-return: 検索画面への戻り先', () => {
	it('検索ページのURLならクエリ（q/mode/page）を保ったまま戻り先にする', () => {
		expect(searchReturnUrl('http://localhost/home/search?q=メモ&mode=hybrid&page=2')).toBe(
			'/home/search?q=%E3%83%A1%E3%83%A2&mode=hybrid&page=2'
		);
	});

	it('検索ページ以外のURLは null（一覧・ノート詳細）', () => {
		expect(searchReturnUrl('http://localhost/home/box?sort=title_asc')).toBeNull();
		expect(searchReturnUrl('http://localhost/home/note/abc')).toBeNull();
		expect(searchReturnUrl('')).toBeNull();
		expect(searchReturnUrl(null)).toBeNull();
		expect(searchReturnUrl(undefined)).toBeNull();
	});

	it('絶対URLでもオリジンは捨ててパスとクエリだけ返す', () => {
		expect(searchReturnUrl('https://example.com/home/search?q=x')).toBe('/home/search?q=x');
	});

	it('検索から開いたノートは検索URLへ戻る', () => {
		expect(
			resolveNoteBackUrl({
				from: new URL('http://localhost/home/search?q=foo&mode=semantic'),
				boxReturnUrl: '/home/box?sort=updatedAt_asc'
			})
		).toBe('/home/search?q=foo&mode=semantic');
	});

	it('一覧から開いたノートは従来どおり一覧（クエリ付き）へ戻る', () => {
		expect(
			resolveNoteBackUrl({
				from: new URL('http://localhost/home/box?sort=updatedAt_asc&tag=a'),
				boxReturnUrl: '/home/box?sort=updatedAt_asc&tag=a'
			})
		).toBe('/home/box?sort=updatedAt_asc&tag=a');
	});

	it('別のノートから開いた時は一覧へ戻る（検索のreferrerが残っていても使わない）', () => {
		expect(
			resolveNoteBackUrl({
				from: new URL('http://localhost/home/note/prev'),
				referrer: 'http://localhost/home/search?q=foo',
				boxReturnUrl: '/home/box'
			})
		).toBe('/home/box');
	});

	it('初回表示（fromが無い）時は referrer が検索ページなら検索へ戻る', () => {
		expect(
			resolveNoteBackUrl({
				from: null,
				referrer: 'http://localhost/home/search?q=foo&mode=keyword',
				boxReturnUrl: '/home/box'
			})
		).toBe('/home/search?q=foo&mode=keyword');
	});

	it('初回表示で referrer も無ければ一覧へ戻る', () => {
		expect(
			resolveNoteBackUrl({ from: null, referrer: '', boxReturnUrl: '/home/box?vis=public' })
		).toBe('/home/box?vis=public');
	});
});

describe('search-return: 出会いページへの戻り先', () => {
	it('出会いページのURLなら ids クエリを保ったまま戻り先にする', () => {
		expect(encounterReturnUrl('http://localhost/home/encounters?ids=a1,b2')).toBe(
			'/home/encounters?ids=a1,b2'
		);
	});

	it('出会いページ以外のURLは null', () => {
		expect(encounterReturnUrl('http://localhost/home/box')).toBeNull();
		expect(encounterReturnUrl('http://localhost/home/note/abc')).toBeNull();
		expect(encounterReturnUrl('')).toBeNull();
		expect(encounterReturnUrl(null)).toBeNull();
		expect(encounterReturnUrl(undefined)).toBeNull();
	});

	it('出会いから開いたノートは出会いURL（ids付き）へ戻る', () => {
		expect(
			resolveNoteBackUrl({
				from: new URL('http://localhost/home/encounters?ids=a1,b2'),
				boxReturnUrl: '/home/box'
			})
		).toBe('/home/encounters?ids=a1,b2');
	});

	it('初回表示（fromが無い）時は referrer が出会いページなら出会いへ戻る', () => {
		expect(
			resolveNoteBackUrl({
				from: null,
				referrer: 'http://localhost/home/encounters?ids=a1,b2',
				boxReturnUrl: '/home/box'
			})
		).toBe('/home/encounters?ids=a1,b2');
	});

	it('別のノートから開いた時は出会いのreferrerが残っていても使わない', () => {
		expect(
			resolveNoteBackUrl({
				from: new URL('http://localhost/home/note/prev'),
				referrer: 'http://localhost/home/encounters?ids=a1,b2',
				boxReturnUrl: '/home/box'
			})
		).toBe('/home/box');
	});
});
