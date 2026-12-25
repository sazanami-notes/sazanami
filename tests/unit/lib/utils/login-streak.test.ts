import { describe, expect, it } from 'vitest';
import { computeLoginStreak } from '$lib/utils/login-streak';

const TODAY = '2026-12-26';

describe('computeLoginStreak（連続ログイン日数）', () => {
	it('今日ログイン済みなら今日までの連続日数を返す', () => {
		expect(computeLoginStreak(['2026-12-24', '2026-12-25', '2026-12-26'], TODAY)).toEqual({
			count: 3,
			loggedInToday: true
		});
		expect(computeLoginStreak(['2026-12-26'], TODAY)).toEqual({
			count: 1,
			loggedInToday: true
		});
	});

	it('今日はまだでも昨日まで連続していれば前日までの連続数（記録は途切れていない）', () => {
		expect(computeLoginStreak(['2026-12-23', '2026-12-24', '2026-12-25'], TODAY)).toEqual({
			count: 3,
			loggedInToday: false
		});
		expect(computeLoginStreak(['2026-12-25'], TODAY)).toEqual({
			count: 1,
			loggedInToday: false
		});
	});

	it('今日も昨日もログインが無ければ0（連続は途切れている）', () => {
		expect(computeLoginStreak(['2026-12-20', '2026-12-21', '2026-12-22'], TODAY)).toEqual({
			count: 0,
			loggedInToday: false
		});
		expect(computeLoginStreak([], TODAY)).toEqual({ count: 0, loggedInToday: false });
	});

	it('途中に空きがあれば直近の連続分だけを数える', () => {
		expect(
			computeLoginStreak(
				['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-20', '2026-12-21'],
				TODAY
			)
		).toEqual({ count: 3, loggedInToday: true });
		expect(
			computeLoginStreak(['2026-12-25', '2026-12-26', '2026-12-23', '2026-12-22'], TODAY)
		).toEqual({ count: 2, loggedInToday: true });
		// 昨日だけ抜けている（今日はログイン済み）→ 今日の1日だけ
		expect(computeLoginStreak(['2026-12-26', '2026-12-24', '2026-12-23'], TODAY)).toEqual({
			count: 1,
			loggedInToday: true
		});
	});

	it('重複・順不同・未来の日付があっても正しく数える', () => {
		expect(
			computeLoginStreak(['2026-12-26', '2026-12-25', '2026-12-25', '2027-01-01'], TODAY)
		).toEqual({ count: 2, loggedInToday: true });
	});

	it('月・年をまたいで数える', () => {
		expect(computeLoginStreak(['2025-12-31', '2026-01-01', '2026-01-02'], '2026-01-02')).toEqual({
			count: 3,
			loggedInToday: true
		});
		expect(computeLoginStreak(['2025-12-30', '2025-12-31'], '2026-01-01')).toEqual({
			count: 2,
			loggedInToday: false
		});
	});
});
