// 取得対象URLの検証（SSRF対策の「文字列・リテラル」層）。
//
// ここで見るのは URL そのものから判定できる情報だけ:
// - スキームは http/https のみ
// - ポートは許可リストのみ
// - ホスト名のサフィックス（localhost / .local / .internal 等）
// - IPリテラル（IPv4 / IPv6）が内部アドレスでないか
//
// ホスト名が「何に解決されるか」はここでは分からないため、名前解決後の判定は
// dns-check.ts（DoHプリフライト）が担当する。

/** 取得を許可するポート（URL.port は既定ポートのとき空文字になるため空文字も許可） */
export const ALLOWED_PORTS = new Set(['', '80', '443', '8080', '8443']);

/** 内部ネットワーク扱いにするホスト名のサフィックス */
const BLOCKED_SUFFIXES = ['.localhost', '.local', '.internal'];

export type ValidationError = 'invalid_url' | 'blocked_host' | 'blocked_port';
export type ValidationResult = { ok: true; url: URL } | { ok: false; error: ValidationError };

/** IPv4リテラルを octet 配列に変換する（リテラルでなければ null） */
export function parseIpv4(host: string): number[] | null {
	const parts = host.split('.');
	if (parts.length !== 4) return null;
	const octets: number[] = [];
	for (const part of parts) {
		if (!/^\d{1,3}$/.test(part)) return null;
		const value = Number(part);
		if (value > 255) return null;
		octets.push(value);
	}
	return octets;
}

/** プライベート・ループバック・リンクローカル等のIPv4か */
export function isBlockedIpv4(octets: number[]): boolean {
	const [a, b] = octets;
	// 0.0.0.0/8（このネットワーク）・10.0.0.0/8・127.0.0.0/8（ループバック）
	if (a === 0 || a === 10 || a === 127) return true;
	// 169.254.0.0/16（リンクローカル。クラウドのメタデータAPIを含む）
	if (a === 169 && b === 254) return true;
	// 172.16.0.0/12
	if (a === 172 && b >= 16 && b <= 31) return true;
	// 192.168.0.0/16
	if (a === 192 && b === 168) return true;
	// 100.64.0.0/10（CGNAT）・198.18.0.0/15（ベンチマーク用）も内部扱いにする
	if (a === 100 && b >= 64 && b <= 127) return true;
	if (a === 198 && (b === 18 || b === 19)) return true;
	// 224.0.0.0/4（マルチキャスト）・240.0.0.0/4（予約域。255.255.255.255 を含む）
	if (a >= 224) return true;
	return false;
}

/** IPv4射影IPv6（::ffff:127.0.0.1 / ::ffff:7f00:1）をIPv4のoctet配列に変換する */
function mappedIpv4(rest: string): number[] | null {
	if (/^\d{1,3}(\.\d{1,3}){3}$/.test(rest)) return parseIpv4(rest);
	const groups = rest.split(':');
	if (groups.length !== 2) return null;
	const values = groups.map((group) =>
		/^[0-9a-f]{1,4}$/i.test(group) ? parseInt(group, 16) : NaN
	);
	if (values.some((value) => Number.isNaN(value))) return null;
	return [values[0] >> 8, values[0] & 0xff, values[1] >> 8, values[1] & 0xff];
}

/** ループバック・ULA(fc00::/7)・リンクローカル(fe80::/10)等のIPv6か。host は [ ] 付きでも素でも可 */
export function isBlockedIpv6(host: string): boolean {
	const bare = host.replace(/^\[/, '').replace(/\]$/, '').toLowerCase();
	// 未指定アドレス・ループバック（::1 / 0:0:0:0:0:0:0:1）
	if (bare === '::' || bare === '::1' || bare === '0:0:0:0:0:0:0:0' || bare === '0:0:0:0:0:0:0:1') {
		return true;
	}
	// IPv4射影アドレスはIPv4の判定に委譲する
	const mapped = /^::ffff:(.+)$/.exec(bare);
	if (mapped) {
		const octets = mappedIpv4(mapped[1]);
		if (octets && isBlockedIpv4(octets)) return true;
	}
	const firstHextet = bare.split(':')[0];
	const first = firstHextet ? parseInt(firstHextet, 16) : 0;
	if (Number.isNaN(first)) return true;
	// fc00::/7（ユニークローカルアドレス）
	if (first >= 0xfc00 && first <= 0xfdff) return true;
	// fe80::/10（リンクローカル）
	if (first >= 0xfe80 && first <= 0xfebf) return true;
	// ff00::/8（マルチキャスト）
	if (first >= 0xff00 && first <= 0xffff) return true;
	return false;
}

/** ホスト名がIPリテラルか（IPv6は [ ] 付きで来る） */
export function isIpLiteralHost(hostname: string): boolean {
	if (hostname.startsWith('[')) return true;
	return parseIpv4(hostname) !== null;
}

/**
 * IPアドレス文字列が内部・予約域か。DoHの応答（括弧なしのIPv6を含む）にも使う。
 * 解釈できない文字列は安全側（拒否）に倒す。
 */
export function isBlockedIp(address: string): boolean {
	const value = address.trim().toLowerCase();
	if (!value) return true;
	if (value.includes(':')) return isBlockedIpv6(value);
	const octets = parseIpv4(value);
	if (!octets) return true;
	return isBlockedIpv4(octets);
}

/** 取得対象URLの検証。成功時は正規化済みの URL を返す */
export function validateTarget(raw: string): ValidationResult {
	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		return { ok: false, error: 'invalid_url' };
	}

	// http/https 以外（file: / javascript: / data: 等）は拒否
	if (url.protocol !== 'http:' && url.protocol !== 'https:') {
		return { ok: false, error: 'invalid_url' };
	}
	if (!url.hostname) {
		return { ok: false, error: 'invalid_url' };
	}

	// ポート制限（既定ポートは url.port が空文字になるのでプロトコル既定値を補う）
	const port = url.port || (url.protocol === 'https:' ? '443' : '80');
	if (!ALLOWED_PORTS.has(port)) {
		return { ok: false, error: 'blocked_port' };
	}

	// 末尾ドット（localhost. 等）を落としてからホスト名を判定する
	const host = url.hostname.toLowerCase().replace(/\.$/, '');
	if (!host) {
		return { ok: false, error: 'invalid_url' };
	}
	if (host === 'localhost' || BLOCKED_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
		return { ok: false, error: 'blocked_host' };
	}

	if (host.startsWith('[')) {
		if (isBlockedIpv6(host)) return { ok: false, error: 'blocked_host' };
	} else {
		const octets = parseIpv4(host);
		if (octets && isBlockedIpv4(octets)) return { ok: false, error: 'blocked_host' };
	}

	return { ok: true, url };
}
