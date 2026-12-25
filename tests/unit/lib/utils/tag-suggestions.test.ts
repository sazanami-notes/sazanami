import { describe, expect, it } from 'vitest';
import {
	canCreateTag,
	getFilteredTagSuggestions,
	getPinnedTagCandidates,
	normalizeTagQuery
} from '$lib/utils/tag-suggestions';

describe('タグ候補の計算', () => {
	it('正規化は前後空白と先頭の#を落とす', () => {
		expect(normalizeTagQuery('  #タグ  ')).toBe('タグ');
		expect(normalizeTagQuery('##a')).toBe('a');
		expect(normalizeTagQuery('   ')).toBe('');
	});

	it('ピン留めタグ候補は付与済みを除き、検索文字列に依存しない', () => {
		expect(getPinnedTagCandidates(['ピンA', 'ピンB'], ['ピンA'])).toEqual(['ピンB']);
		expect(getPinnedTagCandidates(['ピンA', 'ピンB'], [])).toEqual(['ピンA', 'ピンB']);
		expect(getPinnedTagCandidates([], ['ピンA'])).toEqual([]);
	});

	it('通常候補は入力が空なら出さず、入力で絞り込み、付与済み・ピン留めを除く', () => {
		const suggestions = ['ピンA', 'りんご', 'バナナ', 'バナナジュース', 'みかん'];
		const options = { tags: ['りんご'], pinnedTags: ['ピンA'], query: '' };

		expect(getFilteredTagSuggestions(suggestions, options)).toEqual([]);

		expect(getFilteredTagSuggestions(suggestions, { ...options, query: 'バナ' })).toEqual([
			'バナナ',
			'バナナジュース'
		]);

		// 付与済みの「りんご」とピン留めの「ピンA」は通常候補に重複して出さない
		expect(getFilteredTagSuggestions(suggestions, { ...options, query: 'りん' })).toEqual([]);
		expect(getFilteredTagSuggestions(suggestions, { ...options, query: 'ピン' })).toEqual([]);

		// 一致がなくてもピン留めタグは候補計算の外（別グループ）で常設される
		expect(getPinnedTagCandidates(options.pinnedTags, options.tags)).toEqual(['ピンA']);
	});

	it('通常候補は大文字小文字を無視し、上限（既定8件）で切る', () => {
		const many = Array.from({ length: 12 }, (_, i) => `Tag${i + 1}`);
		expect(
			getFilteredTagSuggestions(many, { tags: [], pinnedTags: [], query: 'tag' })
		).toHaveLength(8);
		expect(getFilteredTagSuggestions(['Alpha'], { tags: [], pinnedTags: [], query: 'al' })).toEqual(
			['Alpha']
		);
	});

	it('新規タグ作成は付与済み・既存候補・ピン留め済みのどれにも一致しない時だけ可', () => {
		const options = {
			tags: ['付与済み'],
			suggestions: ['既存候補'],
			pinnedTags: ['ピンA']
		};

		expect(canCreateTag('', options)).toBe(false);
		expect(canCreateTag('付与済み', options)).toBe(false);
		expect(canCreateTag('既存候補', options)).toBe(false);
		expect(canCreateTag('ピンA', options)).toBe(false);
		expect(canCreateTag('#ピンA', options)).toBe(false);
		// ピン留め名は大文字小文字の揺れでも作成扱いにしない
		expect(canCreateTag('pina', { ...options, pinnedTags: ['PINA'] })).toBe(false);
		expect(canCreateTag('新規タグ', options)).toBe(true);
	});
});
