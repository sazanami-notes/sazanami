// 名前解決のプリフライト（DNSリバインディング対策）。
//
// Workers では node:dns が使えないため、DNS-over-HTTPS（Cloudflare の DoH JSON API）で
// A / AAAA を引いてから実際の取得を行う。ホスト名が内部アドレスに解決される場合は
// そのURLを取得しない。
//
// 残る穴: DoH での解決と fetch() 内部の解決は別のクエリになるため、TTL 0 の
// DNSリバインディングで「プリフライトは公開IP・接続時は内部IP」を返させる攻撃は
// 原理的に塞げない。ただし Workers の外向き通信は RFC1918 等へは到達できず、
// クラウドのメタデータAPIも固定アドレスでは存在しないため、影響は限定的。
// そのため「各ホップでプリフライト＋許可ポート制限＋本文サイズ上限」でリスクを
// 抑える方針を取る（完全な防御ではない点を明示しておく）。

import { isBlockedIp, isIpLiteralHost } from './url-guard';

/** DoH の JSON API エンドポイント */
const DOH_ENDPOINT = 'https://cloudflare-dns.com/dns-query';
/** 1ホストあたりのキャッシュ有効期間の下限・上限 */
const CACHE_MIN_TTL_MS = 10_000;
const CACHE_MAX_TTL_MS = 300_000;
/** キャッシュするホスト数の上限（超えたら古い順に捨てる） */
const CACHE_MAX_ENTRIES = 256;
/** 1ホストで受け入れるアドレス数の上限（過剰な応答対策） */
const MAX_ADDRESSES = 32;

export type DnsCheckResult =
	| { ok: true; addresses: string[] }
	| { ok: false; reason: 'blocked_host' | 'resolve_failed' };

type DohAnswer = { addresses: string[]; ttlSeconds: number };

type CacheEntry = { result: DnsCheckResult; expiresAt: number };

const cache = new Map<string, CacheEntry>();

/** DoH の JSON 応答から指定レコード種別のアドレスを取り出す（純粋関数） */
export function parseDohAnswers(data: unknown, type: 'A' | 'AAAA'): DohAnswer {
	const empty: DohAnswer = { addresses: [], ttlSeconds: 0 };
	if (!data || typeof data !== 'object') return empty;

	const status = (data as { Status?: unknown }).Status;
	// Status 0 = NOERROR。NXDOMAIN(3) 等はアドレス無しとして扱う
	if (typeof status === 'number' && status !== 0) return empty;

	const answers = (data as { Answer?: unknown }).Answer;
	if (!Array.isArray(answers)) return empty;

	const wanted = type === 'A' ? 1 : 28;
	const addresses: string[] = [];
	let ttlSeconds = 0;

	for (const entry of answers) {
		if (!entry || typeof entry !== 'object') continue;
		const record = entry as { type?: unknown; data?: unknown; TTL?: unknown };
		if (record.type !== wanted) continue;
		if (typeof record.data !== 'string') continue;
		const address = record.data.trim();
		if (!address) continue;
		addresses.push(address);
		const ttl = typeof record.TTL === 'number' && record.TTL > 0 ? record.TTL : 0;
		if (ttl > 0 && (ttlSeconds === 0 || ttl < ttlSeconds)) ttlSeconds = ttl;
	}

	return { addresses: addresses.slice(0, MAX_ADDRESSES), ttlSeconds };
}

async function queryDoh(
	fetchImpl: typeof fetch,
	host: string,
	type: 'A' | 'AAAA',
	signal?: AbortSignal
): Promise<DohAnswer> {
	const endpoint = `${DOH_ENDPOINT}?name=${encodeURIComponent(host)}&type=${type}`;
	const res = await fetchImpl(endpoint, {
		headers: { accept: 'application/dns-json' },
		signal
	});
	if (!res.ok) return { addresses: [], ttlSeconds: 0 };
	const data: unknown = await res.json().catch(() => null);
	return parseDohAnswers(data, type);
}

function readCache(host: string): DnsCheckResult | null {
	const hit = cache.get(host);
	if (!hit) return null;
	if (hit.expiresAt <= Date.now()) {
		cache.delete(host);
		return null;
	}
	return hit.result;
}

function writeCache(host: string, result: DnsCheckResult, ttlSeconds: number): void {
	const ttlMs = Math.min(Math.max(ttlSeconds * 1000, CACHE_MIN_TTL_MS), CACHE_MAX_TTL_MS);
	if (cache.size >= CACHE_MAX_ENTRIES) {
		const oldest = cache.keys().next().value;
		if (oldest !== undefined) cache.delete(oldest);
	}
	cache.set(host, { result, expiresAt: Date.now() + ttlMs });
}

/**
 * ホスト名を解決し、内部アドレスを含まないことを確かめる。
 * - IPリテラルはそのまま判定する（DoHは呼ばない）
 * - A / AAAA の両方を引き、1つでも内部アドレスがあれば blocked_host
 * - 解決できなければ resolve_failed（安全側に倒して取得しない）
 */
export async function resolveHostAddresses(
	hostname: string,
	options: { signal?: AbortSignal; fetchImpl?: typeof fetch } = {}
): Promise<DnsCheckResult> {
	const host = hostname.toLowerCase().replace(/\.$/, '');
	if (!host) return { ok: false, reason: 'resolve_failed' };

	// IPリテラルは名前解決が発生しない（URL検証側で内部アドレスは既に弾いている）
	if (isIpLiteralHost(host)) {
		const literal = host.startsWith('[') ? host.slice(1, -1) : host;
		if (isBlockedIp(literal)) return { ok: false, reason: 'blocked_host' };
		return { ok: true, addresses: [literal] };
	}

	const cached = readCache(host);
	if (cached) return cached;

	const doFetch = options.fetchImpl ?? fetch;

	let answers: [DohAnswer, DohAnswer];
	try {
		answers = await Promise.all([
			queryDoh(doFetch, host, 'A', options.signal),
			queryDoh(doFetch, host, 'AAAA', options.signal)
		]);
	} catch {
		return { ok: false, reason: 'resolve_failed' };
	}

	const addresses = [...answers[0].addresses, ...answers[1].addresses];
	if (addresses.length === 0) return { ok: false, reason: 'resolve_failed' };

	// 1つでも内部アドレスが混ざっていれば、そのホストは取得しない
	const result: DnsCheckResult = addresses.some((address) => isBlockedIp(address))
		? { ok: false, reason: 'blocked_host' }
		: { ok: true, addresses };

	const ttlSeconds = Math.min(
		...answers.filter((answer) => answer.ttlSeconds > 0).map((answer) => answer.ttlSeconds)
	);
	writeCache(host, result, Number.isFinite(ttlSeconds) ? ttlSeconds : 0);

	return result;
}

/** テスト用: キャッシュを空にする */
export function clearDnsCheckCache(): void {
	cache.clear();
}
