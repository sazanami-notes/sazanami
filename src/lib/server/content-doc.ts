// ノート本文の正本（編集用）: Tiptap/ProseMirror のドキュメントJSON。
// 文字列として notes.content_doc に保存し、Markdown（notes.content）はそこから生成する派生として持つ。
// 検索・埋め込み・リンク解決・公開ページ・API/エクスポートは従来どおりMarkdown（content）を使う。

const MAX_CONTENT_DOC_LENGTH = 5_000_000;

/** 送られてきた contentDoc を検証する。JSONオブジェクト（doc）でなければ null */
export function sanitizeContentDoc(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	if (!trimmed || trimmed.length > MAX_CONTENT_DOC_LENGTH) return null;
	try {
		const parsed = JSON.parse(trimmed) as unknown;
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
		if (!('type' in (parsed as Record<string, unknown>))) return null;
		return trimmed;
	} catch {
		return null;
	}
}

/** DBの content_doc 文字列をオブジェクトに戻す（読めなければ null） */
export function parseStoredContentDoc(
	raw: string | null | undefined
): Record<string, unknown> | null {
	if (!raw) return null;
	try {
		const parsed = JSON.parse(raw) as unknown;
		return parsed && typeof parsed === 'object' && 'type' in (parsed as object)
			? (parsed as Record<string, unknown>)
			: null;
	} catch {
		return null;
	}
}
