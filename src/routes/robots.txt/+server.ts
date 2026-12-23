import type { RequestHandler } from '@sveltejs/kit';

/**
 * dev 環境は検索エンジンにクロールさせない（公開ノートの誤検知・情報漏れ防止）。
 * 本番は通常どおり許可する。ヘッダーの x-robots-tag と併用する。
 */
export const GET: RequestHandler = ({ url }) => {
	const isDev =
		url.host.startsWith('sazanami-dev.') ||
		url.host === 'dev.sznm.f5.si' ||
		url.host === 'dev.sazanami-note.app' ||
		url.host === 'beta.sazanami-note.app';
	const body = isDev
		? '# dev環境: クロール禁止\nUser-agent: *\nDisallow: /\n'
		: `# 公開ノートは検索対象にする\nUser-agent: *\nAllow: /\nSitemap: ${url.origin}/sitemap.xml\n`;

	return new Response(body, {
		headers: {
			'content-type': 'text/plain; charset=utf-8',
			'cache-control': 'public, max-age=300'
		}
	});
};
