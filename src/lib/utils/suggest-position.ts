export type Point = { left: number; bottom: number };
export type Origin = { top: number; left: number };

/**
 * サジェストのポップアップは absolute なので、カーソル座標（ビューポート基準）を
 * 実際の containing block（relative ラッパー = ポップアップの offsetParent）基準へ変換する。
 * CSS の absolute は border の内側（padding box）が基準なので border 幅を足す。
 */
export function suggestionContainerOrigin(editorElement: HTMLElement): Origin {
	const container = editorElement.parentElement ?? editorElement;
	const rect = container.getBoundingClientRect();
	return {
		top: rect.top + container.clientTop,
		left: rect.left + container.clientLeft
	};
}

/**
 * カーソルの下に出すためのポップアップ位置。
 * top = カーソル下端 + gap、left = カーソル左端。
 * 画面右端からはみ出す分だけ左へ寄せる（最小限のクランプ）。
 */
export function computeSuggestionPosition(options: {
	cursor: Point;
	container: Origin;
	viewportWidth: number;
	dropdownWidth?: number;
	gap?: number;
}): { top: number; left: number } {
	const { cursor, container, viewportWidth, dropdownWidth = 256, gap = 4 } = options;
	const top = cursor.bottom - container.top + gap;
	const desiredLeft = cursor.left - container.left;
	const maxLeft = Math.max(0, viewportWidth - dropdownWidth - container.left);
	const left = Math.min(Math.max(0, desiredLeft), maxLeft);
	return { top, left };
}
