/**
 * クイックキャプチャの送信前正規化。
 * エディタのMarkdownは末尾に改行を含むため、送信前に末尾の空白だけ落とす。
 * trim() で先頭のインデントまで落とすとコードブロックが壊れるため、前後の空行だけを落とす。
 */
export function normalizeQuickCaptureInput(value: string): string {
	return value.replace(/\r\n/g, '\n').replace(/^\n+/, '').replace(/\s+$/, '');
}

/**
 * 保存結果を受けた後の入力欄の値。
 * 成功時のみ空にする。失敗時（POSTがエラー）は書いた内容を残して再送できるようにする。
 */
export function quickCaptureTextAfterSave(current: string, ok: boolean): string {
	return ok ? '' : current;
}
