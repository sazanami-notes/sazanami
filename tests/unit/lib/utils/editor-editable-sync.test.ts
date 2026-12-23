import { describe, expect, it, vi } from 'vitest';

import { syncEditorEditable, type EditableTarget } from '$lib/utils/editor-editable-sync';

function fakeEditor(initialEditable = true) {
	let editable = initialEditable;
	const setEditable = vi.fn((next: boolean, _emitUpdate?: boolean) => {
		editable = next;
	});
	const target: EditableTarget = {
		get isEditable() {
			return editable;
		},
		setEditable
	};
	return { target, setEditable };
}

describe('syncEditorEditable', () => {
	it('編集可否を切り替える時は emitUpdate=false で setEditable を呼ぶ', () => {
		const { target, setEditable } = fakeEditor(true);

		syncEditorEditable(target, false);

		// 第2引数が true（既定）だと onUpdate → onchange が発火し、
		// 保存成功後に空にした入力欄が古い本文で上書きされる。
		expect(setEditable).toHaveBeenCalledTimes(1);
		expect(setEditable).toHaveBeenCalledWith(false, false);
		expect(target.isEditable).toBe(false);
	});

	it('false → true の復帰も emitUpdate=false で呼ぶ', () => {
		const { target, setEditable } = fakeEditor(false);

		syncEditorEditable(target, true);

		expect(setEditable).toHaveBeenCalledWith(true, false);
	});

	it('既に同じ状態なら何もしない', () => {
		const { target, setEditable } = fakeEditor(true);

		syncEditorEditable(target, true);

		expect(setEditable).not.toHaveBeenCalled();
	});

	it('エディタ未生成（null）なら何もしない', () => {
		expect(() => syncEditorEditable(null, true)).not.toThrow();
	});
});
