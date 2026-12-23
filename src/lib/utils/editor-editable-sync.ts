/** 編集可否の切替対象（TiptapのEditor、またはテスト用の代替オブジェクト） */
export type EditableTarget = {
	readonly isEditable: boolean;
	setEditable: (editable: boolean, emitUpdate?: boolean) => void;
};

/**
 * `editable` プロパティの変更をエディタへ反映する。
 *
 * Tiptap の `setEditable(editable, emitUpdate = true)` は第2引数の既定が true で、
 * 編集可否を切り替えるだけで `update` イベント（＝`onUpdate` → `onchange`）を発火する。
 * クイックキャプチャは保存中に `disabled` で `editable=false`、保存後に `true` へ戻すため、
 * この発火が「切替前（保存前）の本文」を `onchange` で親へ戻してしまい、
 * 保存成功後に空にした入力欄が元の文章で上書きされて残る。
 *
 * 編集可否は本文の変更ではないので、常に `emitUpdate=false` で反映する。
 * 既に同じ状態なら何もしない。
 */
export function syncEditorEditable(target: EditableTarget | null, editable: boolean): void {
	if (!target || target.isEditable === editable) return;
	target.setEditable(editable, false);
}
