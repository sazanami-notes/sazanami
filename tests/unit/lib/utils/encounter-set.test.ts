import { describe, expect, it } from 'vitest';

import {
	buildEncounterUrl,
	ENCOUNTER_PAGE_PATH,
	MAX_ENCOUNTER_SET_SIZE,
	parseEncounterIds
} from '$lib/utils/encounter-set';

describe('encounter-set: 出会いセットのURLクエリ', () => {
	it('カンマ区切りのIDを配列にする（前後の空白は落とす）', () => {
		expect(parseEncounterIds('a1, b2 ,c3')).toEqual(['a1', 'b2', 'c3']);
	});

	it('空・重複・不正な文字・長すぎるIDを落とす', () => {
		expect(parseEncounterIds('a,,a,b b,c\n,<script>,a_b-c')).toEqual(['a', 'c', 'a_b-c']);
		expect(parseEncounterIds(`${'x'.repeat(65)},ok`)).toEqual(['ok']);
	});

	it('上限件数で打ち切る', () => {
		const raw = Array.from({ length: MAX_ENCOUNTER_SET_SIZE + 5 }, (_, i) => `id${i}`).join(',');
		expect(parseEncounterIds(raw)).toHaveLength(MAX_ENCOUNTER_SET_SIZE);
	});

	it('未指定・空文字は空配列', () => {
		expect(parseEncounterIds(null)).toEqual([]);
		expect(parseEncounterIds(undefined)).toEqual([]);
		expect(parseEncounterIds('')).toEqual([]);
		expect(parseEncounterIds(' , , ')).toEqual([]);
	});

	it('IDから出会いページのURLを組み立てる（重複はまとめる）', () => {
		expect(buildEncounterUrl(['a1', 'b2', 'a1'])).toBe(`${ENCOUNTER_PAGE_PATH}?ids=a1,b2`);
	});

	it('IDが無ければクエリなしの出会いページURL', () => {
		expect(buildEncounterUrl([])).toBe(ENCOUNTER_PAGE_PATH);
		expect(buildEncounterUrl([''])).toBe(ENCOUNTER_PAGE_PATH);
	});

	it('build → parse で同じID列に戻る', () => {
		const ids = ['01ABC', '02DEF'];
		const url = new URL(buildEncounterUrl(ids), 'http://localhost');
		expect(parseEncounterIds(url.searchParams.get('ids'))).toEqual(ids);
	});
});
