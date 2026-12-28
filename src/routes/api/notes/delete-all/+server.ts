// POST /api/notes/delete-all
// 認証済み本人の全ノート（ゴミ箱・アーカイブ含む）を完全削除する。
// 誤操作防止のため JSON ボディで `{ "confirm": true, "confirmText": "DELETE" }` を必須にする。
import { json, type RequestHandler } from '@sveltejs/kit';
import { getSessionCached } from '$lib/server/auth-session';
import { deleteAllNotes } from '$lib/server/note-deletion';
import type { R2Bucket } from '$lib/server/storage';

/** モーダルで入力させる確認フレーズ（ロケールに依存しない固定文字列） */
const CONFIRM_TEXT = 'DELETE';

export const POST: RequestHandler = async ({ request, platform }) => {
	const session = await getSessionCached(request.headers);
	if (!session?.user || !session.session) {
		return json({ ok: false, error: 'unauthorized' }, { status: 401 });
	}

	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ ok: false, error: 'confirmation_required' }, { status: 400 });
	}
	if (typeof body !== 'object' || body === null) {
		return json({ ok: false, error: 'confirmation_required' }, { status: 400 });
	}
	const { confirm, confirmText } = body as { confirm?: unknown; confirmText?: unknown };
	if (confirm !== true || typeof confirmText !== 'string' || confirmText.trim() !== CONFIRM_TEXT) {
		return json({ ok: false, error: 'confirmation_required' }, { status: 400 });
	}

	try {
		const result = await deleteAllNotes({
			userId: session.user.id,
			r2: (platform?.env as { R2?: R2Bucket } | undefined)?.R2
		});
		return json({ ok: true, deletedNotes: result.deletedNotes });
	} catch (error) {
		console.error('Delete all notes failed:', error);
		return json({ ok: false, error: 'internal_error' }, { status: 500 });
	}
};
