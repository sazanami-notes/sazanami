// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest';
import { createBlockHandleElement } from '../../../../src/lib/utils/block-handle';

// ブロックハンドルの＋ボタン（ハンドルの左隣）の描画とクリックの振り分けを固定する。
describe('createBlockHandleElement（＋ボタン付きハンドル）', () => {
	const base = {
		addLabel: 'ブロックを追加',
		dragLabel: 'ドラッグで移動 / クリックで種類変更'
	};

	it('6点ハンドルの左隣に＋ボタンを描画する', () => {
		const { element, addButton, grip } = createBlockHandleElement({
			...base,
			onAdd: () => {},
			onOpenMenu: () => {}
		});

		expect(element.classList.contains('block-drag-handle')).toBe(true);
		expect(element.children).toHaveLength(2);
		expect(element.children[0]).toBe(addButton);
		expect(element.children[1]).toBe(grip);
		expect(addButton.classList.contains('block-add-button')).toBe(true);
		expect(addButton.getAttribute('aria-label')).toBe('ブロックを追加');
		expect(addButton.getAttribute('title')).toBe('ブロックを追加');
		expect(addButton.getAttribute('data-testid')).toBe('block-add-button');
		expect(addButton.querySelector('svg')).not.toBeNull();
		expect(grip.classList.contains('block-drag-grip')).toBe(true);
		expect(grip.querySelectorAll('circle')).toHaveLength(6);
	});

	it('＋ボタンのクリックで onAdd、グリップのクリックで onOpenMenu を呼ぶ', () => {
		const onAdd = vi.fn();
		const onOpenMenu = vi.fn();
		const { addButton, grip } = createBlockHandleElement({ ...base, onAdd, onOpenMenu });

		addButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		expect(onAdd).toHaveBeenCalledTimes(1);
		expect(onOpenMenu).not.toHaveBeenCalled();

		grip.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		expect(onOpenMenu).toHaveBeenCalledTimes(1);
		expect(onAdd).toHaveBeenCalledTimes(1);
	});
});
