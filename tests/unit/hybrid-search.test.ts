import { describe, it, expect } from 'vitest';
import {
	combineHybridResults,
	CONTENT_SCAN_CHARS,
	keywordScore,
	normalizeForMatch,
	rrfFuse,
	TITLE_EXACT_SCORE,
	TITLE_PARTIAL_SCORE,
	TITLE_PREFIX_SCORE,
	CONTENT_PARTIAL_SCORE,
	DEFAULT_KEYWORD_WEIGHT
} from '$lib/server/hybrid-search';

describe('normalizeForMatch', () => {
	it('全角英数字を半角にし、大文字小文字を潰す', () => {
		expect(normalizeForMatch('ＡＢＣ１２３')).toBe('abc123');
		expect(normalizeForMatch('Cafe')).toBe('cafe');
	});

	it('半角カナを全角カナに寄せる', () => {
		expect(normalizeForMatch('ｻｻﾞﾅﾐ')).toBe(normalizeForMatch('サザナミ'));
	});

	it('連続空白（全角スペース含む）を1つに圧縮して前後を落とす', () => {
		expect(normalizeForMatch('  Saza\u3000\u3000 nami \t ')).toBe('saza nami');
	});

	it('空文字は空文字のまま', () => {
		expect(normalizeForMatch('')).toBe('');
		expect(normalizeForMatch('   ')).toBe('');
	});
});

describe('keywordScore', () => {
	const title = 'サザナミのメモ';
	const body = 'これはサザナミのメモです。本文のどこかにキーワードが入っています。';

	it('タイトル完全一致 > 前方一致 > 部分一致 > 本文一致 の順に強い', () => {
		const exact = keywordScore('検索', '本文', '検索');
		const prefix = keywordScore('検索エンジン', '本文', '検索');
		const partial = keywordScore('高速な検索エンジン', '本文', '検索');
		const content = keywordScore('関係ないタイトル', '高速な検索エンジン', '検索');

		expect(exact).toBe(TITLE_EXACT_SCORE);
		expect(prefix).toBe(TITLE_PREFIX_SCORE);
		expect(partial).toBe(TITLE_PARTIAL_SCORE);
		expect(content).toBe(CONTENT_PARTIAL_SCORE);
		expect(exact).toBeGreaterThan(prefix);
		expect(prefix).toBeGreaterThan(partial);
		expect(partial).toBeGreaterThan(content);
	});

	it('タイトルに一致しなければ本文を見る', () => {
		expect(keywordScore('日記', body, 'キーワード')).toBe(CONTENT_PARTIAL_SCORE);
		expect(keywordScore('日記', body, '存在しない語')).toBe(0);
	});

	it('複数語クエリは語ごとに評価して合算する', () => {
		const single = keywordScore(title, body, 'サザナミ');
		const double = keywordScore(title, body, 'サザナミ メモ');
		expect(single).toBe(TITLE_PREFIX_SCORE); // 「サザナミのメモ」は前方一致
		expect(double).toBe(TITLE_PREFIX_SCORE + TITLE_PARTIAL_SCORE); // メモは部分一致
	});

	it('全角/半角・大文字小文字の揺れを吸収する', () => {
		expect(keywordScore('Ｃａｆｅ Ｎｏｔｅ', '本文', 'cafe')).toBe(TITLE_PREFIX_SCORE);
		expect(keywordScore('カフェの話', '本文', 'ｶﾌｪ')).toBe(TITLE_PREFIX_SCORE); // 半角カナも同一視
		expect(keywordScore('ABC', '本文', 'ａｂｃ')).toBe(TITLE_EXACT_SCORE);
	});

	it('全角スペース区切りのクエリも複数語として扱う', () => {
		// 「検索」は前方一致(60)、「テスト」はタイトル途中なので部分一致(40)
		expect(keywordScore('検索 テスト', '本文', '検索\u3000テスト')).toBe(
			TITLE_PREFIX_SCORE + TITLE_PARTIAL_SCORE
		);
	});

	it('空クエリ・空白のみは 0', () => {
		expect(keywordScore(title, body, '')).toBe(0);
		expect(keywordScore(title, body, '   ')).toBe(0);
	});

	it('本文は先頭 20000 文字までしか見ない', () => {
		const far = 'x'.repeat(CONTENT_SCAN_CHARS) + 'キーワード';
		expect(keywordScore('日記', far, 'キーワード')).toBe(0);

		const near = 'キーワード' + 'x'.repeat(CONTENT_SCAN_CHARS * 2);
		expect(keywordScore('日記', near, 'キーワード')).toBe(CONTENT_PARTIAL_SCORE);
	});
});

describe('rrfFuse', () => {
	it('2リストの rank1 / rank2 が手計算と一致する（k=60）', () => {
		const fused = rrfFuse(
			[
				[{ id: 'a' }, { id: 'b' }],
				[{ id: 'b' }, { id: 'c' }]
			],
			60
		);

		expect(fused.get('a')).toBeCloseTo(1 / 61, 10); // 1/(60+1)
		expect(fused.get('b')).toBeCloseTo(1 / 62 + 1 / 61, 10); // 1/(60+2) + 1/(60+1)
		expect(fused.get('c')).toBeCloseTo(1 / 62, 10);
	});

	it('k を変えると寄与が変わる', () => {
		const fused = rrfFuse([[{ id: 'a' }]], 0);
		expect(fused.get('a')).toBeCloseTo(1, 10);

		const defaultK = rrfFuse([[{ id: 'a' }]]);
		expect(defaultK.get('a')).toBeCloseTo(1 / 61, 10);
	});

	it('同じリスト内の重複 id は最初の順位だけ数える', () => {
		const fused = rrfFuse([[{ id: 'a' }, { id: 'a' }]], 60);
		expect(fused.get('a')).toBeCloseTo(1 / 61, 10);
	});

	it('空リスト・空配列で落ちない', () => {
		expect(rrfFuse([], 60).size).toBe(0);
		expect(rrfFuse([[], []], 60).size).toBe(0);
	});
});

describe('combineHybridResults', () => {
	it('タイトル一致が本文一致より上位に来る', () => {
		// LIKE では両方 1 件ずつ同点で返ってくる状況を再現する
		const keywordHits = [
			{ id: 'body-only', score: keywordScore('日記', '検索の話を書いた', '検索') },
			{ id: 'title-hit', score: keywordScore('検索の話', '本文', '検索') }
		];
		const semanticHits = [{ id: 'body-only' }, { id: 'title-hit' }];

		const ranked = combineHybridResults({ keywordHits, semanticHits });
		expect(ranked[0].id).toBe('title-hit');
		expect(ranked[1].id).toBe('body-only');
	});

	it('RRF 部分が手計算と一致する（keywordScore なし）', () => {
		const ranked = combineHybridResults({
			keywordHits: [{ id: 'a' }, { id: 'b' }],
			semanticHits: [{ id: 'b' }, { id: 'c' }],
			k: 60,
			keywordWeight: 0
		});
		const byId = new Map(ranked.map((hit) => [hit.id, hit.score]));

		// キーワード側 RRF + 意味側 RRF
		expect(byId.get('a')).toBeCloseTo(1 / 61, 10);
		expect(byId.get('b')).toBeCloseTo(1 / 62 + 1 / 61, 10);
		expect(byId.get('c')).toBeCloseTo(1 / 62, 10);
		expect(ranked.map((hit) => hit.id)).toEqual(['b', 'a', 'c']);
	});

	it('keywordScore の重みがスコアに加算される', () => {
		const ranked = combineHybridResults({
			keywordHits: [{ id: 'a', score: 100 }],
			semanticHits: [],
			k: 60,
			keywordWeight: DEFAULT_KEYWORD_WEIGHT
		});
		expect(ranked).toHaveLength(1);
		expect(ranked[0].score).toBeCloseTo(1 / 61 + DEFAULT_KEYWORD_WEIGHT, 10);
	});

	it('semanticWeight で意味検索側の寄与を調整できる', () => {
		const ranked = combineHybridResults({
			keywordHits: [{ id: 'kw' }],
			semanticHits: [{ id: 'sem' }],
			k: 60,
			semanticWeight: 2,
			keywordWeight: 0
		});
		const byId = new Map(ranked.map((hit) => [hit.id, hit.score]));
		expect(byId.get('kw')).toBeCloseTo(1 / 61, 10);
		expect(byId.get('sem')).toBeCloseTo(2 / 61, 10);
		expect(ranked[0].id).toBe('sem');
	});

	it('同点なら意味検索の順を優先する（安定）', () => {
		const ranked = combineHybridResults({
			keywordHits: [{ id: 'x' }, { id: 'y' }],
			semanticHits: [{ id: 'y' }, { id: 'x' }]
		});
		// x も y も「1位 + 2位」で同点 → semantic 順の y, x
		expect(ranked.map((hit) => hit.id)).toEqual(['y', 'x']);
		expect(ranked[0].score).toBeCloseTo(ranked[1].score, 12);
	});

	it('空クエリ・空リスト・重複 id で落ちない', () => {
		expect(combineHybridResults({ keywordHits: [], semanticHits: [] })).toEqual([]);
		expect(
			combineHybridResults({
				keywordHits: [
					{ id: 'a', score: 0 },
					{ id: 'a', score: 0 }
				],
				semanticHits: [{ id: 'a' }, { id: 'a' }]
			})
		).toHaveLength(1);
	});

	it('id が空文字の候補は無視する', () => {
		const ranked = combineHybridResults({
			keywordHits: [{ id: '' }, { id: 'a' }],
			semanticHits: [{ id: '' }]
		});
		expect(ranked.map((hit) => hit.id)).toEqual(['a']);
	});
});
