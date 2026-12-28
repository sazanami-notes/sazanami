// Notion「エクスポート → Markdown & CSV」ZIPのインポート（セッション認証）。
// ZIP内の .md を1ページ = 1ノート（BOX）として取り込む。CSVはスキップして件数だけ返す。
import type { RequestHandler } from './$types';
import { getSessionCached } from '$lib/server/auth-session';
import { NotionImportError, parseNotionZip } from '$lib/server/notion-import';
import { importNotes } from '$lib/server/import-notes';

const MAX_ZIP_BYTES = 30 * 1024 * 1024;

export const POST: RequestHandler = async ({ request, platform }) => {
	const session = await getSessionCached(request.headers);
	if (!session?.user) return Response.json({ message: 'Unauthorized' }, { status: 401 });

	let formData: FormData;
	try {
		formData = await request.formData();
	} catch {
		return Response.json({ message: 'ZIPファイルをアップロードしてください' }, { status: 400 });
	}
	const uploaded = formData.get('file');
	if (!uploaded || typeof uploaded === 'string') {
		return Response.json({ message: 'ZIPファイルが指定されていません' }, { status: 400 });
	}
	if (uploaded.size === 0) {
		return Response.json({ message: 'ZIPファイルが空です' }, { status: 400 });
	}
	if (uploaded.size > MAX_ZIP_BYTES) {
		return Response.json({ message: 'ZIPファイルが大きすぎます（30MBまでです）' }, { status: 413 });
	}

	let parsed: Awaited<ReturnType<typeof parseNotionZip>>;
	try {
		parsed = await parseNotionZip(await uploaded.arrayBuffer());
	} catch (error) {
		if (error instanceof NotionImportError)
			return Response.json({ message: error.message }, { status: 400 });
		throw error;
	}
	if (parsed.pages.length === 0) {
		return Response.json(
			{
				message:
					'Markdownファイルが見つかりませんでした（NotionのMarkdown & CSVエクスポートZIPを指定してください）'
			},
			{ status: 400 }
		);
	}

	const result = await importNotes(
		session.user.id,
		parsed.pages.map((page) => ({ title: page.title, content: page.content })),
		platform
	);

	return Response.json({
		success: true,
		imported: result.imported,
		skipped: result.skipped,
		failed: result.failed,
		csvCount: parsed.csvCount,
		skippedTitles: result.skippedTitles.slice(0, 20),
		errors: result.errors.slice(0, 20)
	});
};
