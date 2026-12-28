// Cosense（旧Scrapbox）プロジェクトエクスポートJSONのインポート（セッション認証）。
// エクスポートJSONをそのままPOSTする。1ページ = 1ノート（BOX）として取り込む。
import type { RequestHandler } from './$types';
import { getSessionCached } from '$lib/server/auth-session';
import { CosenseImportError, parseCosenseExport } from '$lib/server/cosense-import';
import { importNotes } from '$lib/server/import-notes';

const MAX_BODY_BYTES = 20 * 1024 * 1024;

export const POST: RequestHandler = async ({ request, platform }) => {
	const session = await getSessionCached(request.headers);
	if (!session?.user) return Response.json({ message: 'Unauthorized' }, { status: 401 });

	let text: string;
	try {
		text = await request.text();
	} catch {
		return Response.json({ message: 'リクエストを読み込めませんでした' }, { status: 400 });
	}
	if (!text.trim()) return Response.json({ message: 'JSONボディが必要です' }, { status: 400 });
	if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
		return Response.json({ message: 'ファイルが大きすぎます（20MBまでです）' }, { status: 413 });
	}

	let body: unknown;
	try {
		body = JSON.parse(text);
	} catch {
		return Response.json(
			{ message: 'JSONとして読み込めません。CosenseのエクスポートJSONを指定してください' },
			{ status: 400 }
		);
	}

	let pages: ReturnType<typeof parseCosenseExport>['pages'];
	try {
		pages = parseCosenseExport(body).pages;
	} catch (error) {
		if (error instanceof CosenseImportError)
			return Response.json({ message: error.message }, { status: 400 });
		throw error;
	}
	if (pages.length === 0) {
		return Response.json({ message: 'インポートするページがありません' }, { status: 400 });
	}

	const result = await importNotes(
		session.user.id,
		pages.map((page) => ({
			title: page.title,
			content: page.content,
			createdAt: page.createdAt,
			updatedAt: page.updatedAt
		})),
		platform
	);

	return Response.json({
		success: true,
		imported: result.imported,
		skipped: result.skipped,
		failed: result.failed,
		skippedTitles: result.skippedTitles.slice(0, 20),
		errors: result.errors.slice(0, 20)
	});
};
