// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest';

import { computeSuggestionPosition, suggestionContainerOrigin } from '$lib/utils/suggest-position';

function mockRect(
	el: HTMLElement,
	rect: { top: number; left: number; width: number; height: number }
) {
	el.getBoundingClientRect = () =>
		({
			...rect,
			x: rect.left,
			y: rect.top,
			right: rect.left + rect.width,
			bottom: rect.top + rect.height,
			toJSON: () => rect
		}) as DOMRect;
}

afterEach(() => {
	document.body.innerHTML = '';
});

describe('suggest-position', () => {
	it('offsetParent の relative ラッパー基準でカーソルの下に置く（editor要素基準にしない）', () => {
		const wrapper = document.createElement('div');
		const editorEl = document.createElement('div');
		wrapper.appendChild(editorEl);
		document.body.appendChild(wrapper);

		// 実測相当: relative ラッパー top=238 / editor要素 top=280（ツールバー42px分下）
		mockRect(wrapper, { top: 238, left: 10, width: 600, height: 200 });
		mockRect(editorEl, { top: 280, left: 10, width: 600, height: 158 });

		const container = suggestionContainerOrigin(editorEl);
		expect(container).toEqual({ top: 238, left: 10 });

		const pos = computeSuggestionPosition({
			cursor: { left: 60, bottom: 321 },
			container,
			viewportWidth: 1200
		});

		// top = カーソル下端 + 4px（editor要素基準なら 45 になるはずのケース）
		expect(pos).toEqual({ top: 87, left: 50 });
	});

	it('画面右端からはみ出す場合は左へ寄せる', () => {
		const pos = computeSuggestionPosition({
			cursor: { left: 300, bottom: 120 },
			container: { top: 40, left: 16 },
			viewportWidth: 390
		});

		// 幅 256 を引いた位置（390 - 256 - 16 = 118）まで戻す
		expect(pos).toEqual({ top: 84, left: 118 });
	});

	it('通常幅に収まる場合はカーソル左端のまま', () => {
		const pos = computeSuggestionPosition({
			cursor: { left: 100, bottom: 200 },
			container: { top: 50, left: 20 },
			viewportWidth: 1024
		});

		expect(pos).toEqual({ top: 154, left: 80 });
	});
});
