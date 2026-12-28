import type { RequestHandler } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { db } from '$lib/server/db/connection';
import { notes, user } from '$lib/server/db/schema';

const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8"?>';
const URLSET_OPEN = '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';

/** XMLのテキスト・属性値に使えない文字を実体参照に置き換える。 */
function escapeXml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;');
}

/** dev 環境のホスト。robots.txt と同じ条件で、検索エンジンにURLを出さない。 */
function isDevHost(host: string): boolean {
	return (
		host.startsWith('sazanami-dev.') ||
		host === 'dev.sznm.f5.si' ||
		host === 'dev.sazanami-note.app' ||
		host === 'beta.sazanami-note.app'
	);
}

type SitemapEntry = {
	loc: string;
	lastmod: Date | null;
};

function buildUrlset(entries: SitemapEntry[]): string {
	const urls = entries
		.map((entry) => {
			const lastmod = entry.lastmod
				? `<lastmod>${escapeXml(entry.lastmod.toISOString())}</lastmod>`
				: '';
			return `\t<url><loc>${escapeXml(entry.loc)}</loc>${lastmod}</url>`;
		})
		.join('\n');
	return urls
		? `${XML_DECLARATION}\n${URLSET_OPEN}\n${urls}\n</urlset>\n`
		: `${XML_DECLARATION}\n${URLSET_OPEN}\n</urlset>\n`;
}

export const GET: RequestHandler = async ({ url }) => {
	let body: string;

	if (isDevHost(url.host)) {
		// dev/beta は robots.txt で Disallow: / にしているので、URLを一切出さない。
		body = buildUrlset([]);
	} else {
		// 公開条件は /p/[id] と /[username] と同じ: is_public=true かつ status='box'。
		const publicNotes = await db
			.select({
				id: notes.id,
				userId: notes.userId,
				updatedAt: notes.updatedAt,
				username: user.username
			})
			.from(notes)
			.innerJoin(user, eq(notes.userId, user.id))
			.where(and(eq(notes.isPublic, true), eq(notes.status, 'box')));

		const entries: SitemapEntry[] = [];

		// 公開ページ（トップ・紹介・規約・プライバシー・API/MCPドキュメント）は公開ノートが0件でも必ず載せる
		// （空の urlset は Search Console で「XML タグが指定されていません」エラーになる）。
		for (const path of ['/', '/about', '/terms', '/privacy', '/docs']) {
			entries.push({ loc: `${url.origin}${path}`, lastmod: null });
		}

		const profiles = new Map<string, { handle: string; lastmod: Date }>();

		for (const note of publicNotes) {
			entries.push({
				loc: `${url.origin}/p/${note.id}`,
				lastmod: note.updatedAt
			});

			// 公開プロフィールは、公開ノートが1件以上あるユーザーだけを含める。
			const handle = note.username || note.userId;
			const profile = profiles.get(note.userId);
			if (!profile || note.updatedAt > profile.lastmod) {
				profiles.set(note.userId, { handle, lastmod: note.updatedAt });
			}
		}

		for (const profile of profiles.values()) {
			entries.push({
				loc: `${url.origin}/${profile.handle}`,
				lastmod: profile.lastmod
			});
		}

		entries.sort((a, b) => a.loc.localeCompare(b.loc));
		body = buildUrlset(entries);
	}

	return new Response(body, {
		headers: {
			'content-type': 'application/xml; charset=utf-8',
			'cache-control': 'public, max-age=3600'
		}
	});
};
