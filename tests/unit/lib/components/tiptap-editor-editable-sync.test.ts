// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { Markdown } from '@tiptap/markdown';
import { syncEditorEditable } from '$lib/utils/editor-editable-sync';

const editors: Editor[] = [];

function createEditor(onUpdate: () => void, content = '保存前の本文') {
	const element = document.createElement('div');
	document.body.appendChild(element);

	const editor = new Editor({
		element,
		content,
		contentType: 'markdown',
		extensions: [StarterKit.configure({ codeBlock: false }), Markdown],
		onUpdate
	});
	editors.push(editor);
	return editor;
}

afterEach(() => {
	while (editors.length > 0) editors.pop()?.destroy();
	document.body.innerHTML = '';
});

// クイックキャプチャは保存中に disabled → editable=false、保存後に editable=true へ戻す。
// この切替で onUpdate が発火すると onchange が「保存前の本文」を親へ戻してしまい、
// 保存成功後に空にした入力欄が元の文章で上書きされて残る（Issue #9）。
describe('TiptapEditorの編集可否切替で本文が巻き戻らないこと', () => {
	it('setEditableの既定(emitUpdate=true)は update を発火する（仕様確認）', () => {
		const onUpdate = vi.fn();
		const editor = createEditor(onUpdate);

		editor.setEditable(false);

		expect(onUpdate).toHaveBeenCalledTimes(1);
	});

	it('syncEditorEditable は update を発火させず、本文も変えない', () => {
		const onUpdate = vi.fn();
		const editor = createEditor(onUpdate);

		syncEditorEditable(editor, false);
		expect(editor.isEditable).toBe(false);
		syncEditorEditable(editor, true);
		expect(editor.isEditable).toBe(true);

		expect(onUpdate).not.toHaveBeenCalled();
		expect(editor.getMarkdown()).toContain('保存前の本文');
	});
});
