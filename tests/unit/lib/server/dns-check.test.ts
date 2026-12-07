import { describe, it, expect, beforeEach, vi } from 'vitest';

import { clearDnsCheckCache, parseDohAnswers, resolveHostAddresses } from '$lib/server/dns-check';
import { isBlockedIp, validateTarget } from '$lib/server/url-guard';

/** DoHのJSON応答を作る */
const dohResponse = (body: unknown, status = 200): Response =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/dns-json' }
	});

/** レコード種別ごとの応答を返す fetch の代役 */
const dohFetch = (
	records: { A?: string[]; AAAA?: string[] },
	options: { ttl?: number; status?: number } = {}
): typeof fetch => {
	const ttl = options.ttl ?? 60;
	const status = options.status ?? 200;
	return vi.fn(async (input: RequestInfo | URL) => {
		const url = new URL(String(input));
		const type = url.searchParams.get('type');
		const key = type === 'AAAA' ? 'AAAA' : 'A';
		const recordType = type === 'AAAA' ? 28 : 1;
		const answer = (records[key] ?? []).map((address) => ({
			name: `${url.searchParams.get('name')}.`,
			type: recordType,
			TTL: ttl,
			data: address
		}));
		return dohResponse({ Status: 0, Answer: answer }, status);
	}) as unknown as typeof fetch;
};

beforeEach(() => {
	clearDnsCheckCache();
});

describe('parseDohAnswers', () => {
	it('指定した種別のレコードだけ取り出し、CNAMEは無視する', () => {
		const data = {
			Status: 0,
			Answer: [
				{ name: 'www.example.com.', type: 5, TTL: 300, data: 'example.com.' },
				{ name: 'example.com.', type: 1, TTL: 60, data: '93.184.216.34' },
				{ name: 'example.com.', type: 1, TTL: 30, data: '93.184.216.35' }
			]
		};

		const result = parseDohAnswers(data, 'A');

		expect(result.addresses).toEqual(['93.184.216.34', '93.184.216.35']);
		// 最小のTTLを採用する
		expect(result.ttlSeconds).toBe(30);
	});

	it('AAAAレコードも取り出せる', () => {
		const data = {
			Status: 0,
			Answer: [{ name: 'example.com.', type: 28, TTL: 60, data: '2606:2800:220:1::1' }]
		};
		expect(parseDohAnswers(data, 'AAAA').addresses).toEqual(['2606:2800:220:1::1']);
	});

	it('NXDOMAIN（Status 3）はアドレス無し', () => {
		const data = { Status: 3, Answer: [] };
		expect(parseDohAnswers(data, 'A').addresses).toEqual([]);
	});

	it('Answerが無い・型が違う場合はアドレス無し', () => {
		expect(parseDohAnswers({ Status: 0 }, 'A').addresses).toEqual([]);
		expect(parseDohAnswers(null, 'A').addresses).toEqual([]);
		expect(parseDohAnswers('oops', 'AAAA').addresses).toEqual([]);
	});
});

describe('isBlockedIp', () => {
	it.each([
		'127.0.0.1',
		'10.1.2.3',
		'172.16.0.1',
		'192.168.0.1',
		'169.254.169.254',
		'100.64.0.1',
		'0.0.0.0',
		'::1',
		'::',
		'fc00::1',
		'fd12:3456::1',
		'fe80::1',
		'::ffff:127.0.0.1'
	])('内部アドレス %s は拒否する', (address) => {
		expect(isBlockedIp(address)).toBe(true);
	});

	it.each(['93.184.216.34', '2606:2800:220:1::1', '8.8.8.8'])(
		'公開アドレス %s は許可する',
		(address) => {
			expect(isBlockedIp(address)).toBe(false);
		}
	);

	it('解釈できない文字列は安全側で拒否する', () => {
		expect(isBlockedIp('not-an-ip')).toBe(true);
		expect(isBlockedIp('')).toBe(true);
	});
});

describe('resolveHostAddresses', () => {
	it('AとAAAAの両方を引き、公開アドレスなら通す', async () => {
		const fetchImpl = dohFetch({ A: ['93.184.216.34'], AAAA: ['2606:2800:220:1::1'] });

		const result = await resolveHostAddresses('example.com', { fetchImpl });

		expect(result).toEqual({
			ok: true,
			addresses: ['93.184.216.34', '2606:2800:220:1::1']
		});
		expect(fetchImpl).toHaveBeenCalledTimes(2);
		const urls = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls.map((call) =>
			String(call[0])
		);
		expect(urls.some((url) => url.includes('type=A'))).toBe(true);
		expect(urls.some((url) => url.includes('type=AAAA'))).toBe(true);
	});

	it('AAAAだけが内部アドレスでも拒否する（Aレコードだけ見ない）', async () => {
		const fetchImpl = dohFetch({ A: ['93.184.216.34'], AAAA: ['fd00::1'] });

		const result = await resolveHostAddresses('rebind.example.com', { fetchImpl });

		expect(result).toEqual({ ok: false, reason: 'blocked_host' });
	});

	it('解決できないホストは resolve_failed', async () => {
		const fetchImpl = dohFetch({});

		const result = await resolveHostAddresses('nxdomain.example.com', { fetchImpl });

		expect(result).toEqual({ ok: false, reason: 'resolve_failed' });
	});

	it('DoHが失敗したら resolve_failed', async () => {
		const fetchImpl = vi.fn(() =>
			Promise.reject(new Error('network error'))
		) as unknown as typeof fetch;

		const result = await resolveHostAddresses('example.com', { fetchImpl });

		expect(result).toEqual({ ok: false, reason: 'resolve_failed' });
	});

	it('公開IPリテラルはDoHを呼ばずに通し、内部IPリテラルは拒否する', async () => {
		const fetchImpl = dohFetch({});

		await expect(resolveHostAddresses('93.184.216.34', { fetchImpl })).resolves.toEqual({
			ok: true,
			addresses: ['93.184.216.34']
		});
		await expect(resolveHostAddresses('127.0.0.1', { fetchImpl })).resolves.toEqual({
			ok: false,
			reason: 'blocked_host'
		});
		await expect(resolveHostAddresses('[::1]', { fetchImpl })).resolves.toEqual({
			ok: false,
			reason: 'blocked_host'
		});
		expect(fetchImpl).not.toHaveBeenCalled();
	});

	it('解決結果をキャッシュする（2回目はDoHを呼ばない）', async () => {
		const fetchImpl = dohFetch({ A: ['93.184.216.34'] });

		await resolveHostAddresses('example.com', { fetchImpl });
		await resolveHostAddresses('example.com', { fetchImpl });

		expect(fetchImpl).toHaveBeenCalledTimes(2);
	});

	it('末尾ドット付きのホスト名も同じホストとして扱う', async () => {
		const fetchImpl = dohFetch({ A: ['93.184.216.34'] });

		await resolveHostAddresses('example.com.', { fetchImpl });

		const first = String((fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0]);
		expect(first).toContain('name=example.com&');
	});
});

describe('validateTarget（リテラル判定）', () => {
	it('内部アドレスのリテラルURLは blocked_host', () => {
		expect(validateTarget('http://169.254.169.254/latest/meta-data/')).toEqual({
			ok: false,
			error: 'blocked_host'
		});
		expect(validateTarget('http://[::ffff:127.0.0.1]/')).toEqual({
			ok: false,
			error: 'blocked_host'
		});
	});

	it('公開アドレスのリテラルURLは通る', () => {
		const result = validateTarget('https://93.184.216.34/page');
		expect(result.ok).toBe(true);
	});
});
