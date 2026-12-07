import { describe, expect, it } from 'vitest';

import { isOverQuota, parseQuotaBytes } from '$lib/server/media-quota';

describe('isOverQuota', () => {
	it('上限未設定（null）は無制限', () => {
		expect(isOverQuota(10 * 1024 * 1024, 10 * 1024 * 1024, null)).toBe(false);
	});

	it('上限0以下は無制限', () => {
		expect(isOverQuota(1000, 1000, 0)).toBe(false);
		expect(isOverQuota(1000, 1000, -1)).toBe(false);
	});

	it('ちょうど上限までは許可する', () => {
		expect(isOverQuota(400, 600, 1000)).toBe(false);
		expect(isOverQuota(1000, 0, 1000)).toBe(false);
	});

	it('上限を1バイトでも超えたら超過', () => {
		expect(isOverQuota(400, 601, 1000)).toBe(true);
		expect(isOverQuota(0, 1001, 1000)).toBe(true);
	});

	it('負の使用量・受信量は0として扱う（過剰に拒否しない）', () => {
		expect(isOverQuota(-500, 600, 1000)).toBe(false);
		expect(isOverQuota(400, -500, 1000)).toBe(false);
		// 使用量が壊れていても、受信量だけで超過判定はできる
		expect(isOverQuota(-500, 1200, 1000)).toBe(true);
	});
});

describe('parseQuotaBytes', () => {
	it('未設定・空文字・数値でない値は無制限（null）', () => {
		expect(parseQuotaBytes(undefined)).toBeNull();
		expect(parseQuotaBytes(null)).toBeNull();
		expect(parseQuotaBytes('')).toBeNull();
		expect(parseQuotaBytes('  ')).toBeNull();
		expect(parseQuotaBytes('abc')).toBeNull();
		expect(parseQuotaBytes(Number.NaN)).toBeNull();
	});

	it('0以下は無制限（null）', () => {
		expect(parseQuotaBytes(0)).toBeNull();
		expect(parseQuotaBytes('0')).toBeNull();
		expect(parseQuotaBytes(-100)).toBeNull();
		expect(parseQuotaBytes('-100')).toBeNull();
	});

	it('正の値は数値として返す', () => {
		expect(parseQuotaBytes('1048576')).toBe(1048576);
		expect(parseQuotaBytes(2048)).toBe(2048);
		expect(parseQuotaBytes('1500.9')).toBe(1500);
	});
});
