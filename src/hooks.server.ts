import { createAuth } from '$lib/server/auth';
import { getSessionCached } from '$lib/server/auth-session';
import { building } from '$app/environment';
import { redirect } from '@sveltejs/kit';

import type { Handle } from '@sveltejs/kit';

/** 認証不要の静的アセット。ここで早期リターンしないと、画像やJSの1リクエストごとに
 *  セッションDB照会が走る（Workers + リモートTursoでは実測で大きな遅延になる）。 */
const STATIC_PREFIXES = ['/_app/', '/favicon', '/robots.txt', '/sitemap.xml'];
const STATIC_EXTENSIONS =
	/\.(?:js|mjs|css|map|json|txt|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf)$/i;

/** セッション解決をスキップする公開エンドポイント（認証不要） */
const PUBLIC_API = new Set(['/api/v1/health', '/api/v1/openapi.json']);

function isStaticAsset(pathname: string): boolean {
	return STATIC_PREFIXES.some((p) => pathname.startsWith(p)) || STATIC_EXTENSIONS.test(pathname);
}

/** dev 環境のホスト。検索エンジンに載せない（誤検知の材料を作らない・情報漏れ防止）。 */
function isDevHost(host: string): boolean {
	return (
		host.startsWith('sazanami-dev.') ||
		host === 'dev.sznm.f5.si' ||
		host === 'dev.sazanami-note.app' ||
		host === 'beta.sazanami-note.app'
	);
}

function securityHeaders(url: URL): Record<string, string> {
	const headers: Record<string, string> = {
		// MIMEスニッフィング禁止（アップロードされた画像を別種として解釈させない）
		'x-content-type-options': 'nosniff',
		// 参照元URLを外部に漏らさない
		'referrer-policy': 'strict-origin-when-cross-origin',
		// iframe埋め込み禁止（クリックジャッキング対策）
		'x-frame-options': 'DENY',
		// 不要なブラウザ機能を無効化
		'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()'
		// CSPは svelte.config.js の kit.csp（nonce方式）で付与する
	};

	// dev 環境は検索結果に出さない（公開URLの誤検知・クロールによる判定を避ける）
	if (isDevHost(url.host)) {
		headers['x-robots-tag'] = 'noindex, nofollow, noarchive';
	}

	if (url.protocol === 'https:') {
		headers['strict-transport-security'] = 'max-age=31536000; includeSubDomains';
	}

	return headers;
}

/** 旧ホスト・workers.dev のエイリアス。（cookieはホスト単位なので、
 *  別ホストでログインすると本体ホストにセッションが引き継がれず「毎回ログイン」になる。
 *  そのため正規ホストへ308で寄せる。PWAをエイリアスから入れている場合もここで救済される。） */
const ALIAS_HOSTS = new Set([
	'sazanami-dev.214kaedesato.workers.dev',
	'sazanami.214kaedesato.workers.dev',
	'dev.sznm.f5.si',
	'app.sznm.f5.si',
	'sazanami.kaedesato.work',
	'sazanami-dev.kaedesato.work'
]);

/** 計測用: Server-Timing ヘッダーに各段階の所要msを載せる（実機の数字で詰めるため） */
type Timing = { name: string; dur: number };
function withServerTiming(headers: Headers, timings: Timing[]): void {
	if (headers.has('server-timing')) return;
	const value = timings
		.filter((t) => Number.isFinite(t.dur) && t.dur >= 0)
		.map((t) => `${t.name};dur=${t.dur.toFixed(1)}`)
		.join(', ');
	if (value) headers.set('server-timing', value);
}

export const handle: Handle = async ({ event, resolve }) => {
	// どの段階が重いかを実機で測るための起点（Worker内のCPU時間ではなく経過時間）
	const start = performance.now();
	let sessionMs = 0;
	// During build/analysis, environment variables are unavailable.
	// Defer auth initialization to runtime.
	if (building) {
		return resolve(event);
	}

	// エイリアスホストは正規ホストへ寄せる（セッションcookieのホスト不一致対策）
	const canonical = (event.platform?.env as Record<string, string> | undefined)?.BETTER_AUTH_URL;
	if (canonical && ALIAS_HOSTS.has(event.url.host)) {
		const target = new URL(canonical);
		if (target.host !== event.url.host) {
			throw redirect(308, target.origin + event.url.pathname + event.url.search);
		}
	}

	const pathname = event.url.pathname;

	// 静的アセットはセッション解決もCSPも不要（レスポンスヘッダーは静的配信側の設定に従う）
	if (isStaticAsset(pathname)) {
		return resolve(event);
	}

	if (!PUBLIC_API.has(pathname)) {
		const auth = createAuth(event.platform?.env as Record<string, string> | undefined);

		const sessionStart = performance.now();
		try {
			const result = await getSessionCached(event.request.headers);

			if (result) {
				event.locals.session = result.session ?? null;
				event.locals.user = result.user ?? null;
			}
		} catch (error) {
			console.error('Error getting session:', error);
		}
		sessionMs = performance.now() - sessionStart;

		// /api/auth/* は better-auth に完全委譲する。
		// 標準の svelteKitHandler は「リクエストのオリジン == BETTER_AUTH_URLのオリジン」を要求し、
		// 一致しないオリジン（カスタムドメインと workers.dev の併用時など）からの /api/auth/* が
		// 404 になる。ここではパスのみで委譲し、オリジン検証は better-auth 本体（trustedOrigins）に任せる。
		const authOptions = auth?.options as { basePath?: string } | undefined;
		const basePath = authOptions?.basePath ?? '/api/auth';
		if (pathname === basePath || pathname.startsWith(`${basePath}/`)) {
			const response = await auth.handler(event.request);
			return withSecurityHeaders(response, event.url, [
				{ name: 'auth', dur: sessionMs },
				{ name: 'total', dur: performance.now() - start }
			]);
		}
	}

	const resolved = await resolve(event);
	return withSecurityHeaders(resolved, event.url, [
		{ name: 'auth', dur: sessionMs },
		{ name: 'load', dur: performance.now() - start - sessionMs },
		{ name: 'total', dur: performance.now() - start }
	]);
};

function withSecurityHeaders(response: Response, url: URL, timings: Timing[] = []): Response {
	if (!response || typeof response !== 'object') return response;
	const headers = new Headers(response.headers);
	withServerTiming(headers, timings);
	for (const [key, value] of Object.entries(securityHeaders(url))) {
		// エンドポイント側が明示したヘッダーを優先する
		if (!headers.has(key)) headers.set(key, value);
	}
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers
	});
}
