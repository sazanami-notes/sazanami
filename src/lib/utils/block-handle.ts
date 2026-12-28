/**
 * ブロックハンドルの本体（＋ボタン ＋ 6点ドラッグハンドル）を組み立てる。
 * @tiptap/extension-drag-handle の render() が返す要素で、hover したブロックの左に追従する。
 * DOM生成をここに切り出して、＋ボタンの描画とクリックの振り分けを単体テストできるようにする。
 */

export type BlockHandleElements = {
	element: HTMLElement;
	addButton: HTMLButtonElement;
	grip: HTMLElement;
};

export type BlockHandleOptions = {
	/** ＋ボタンの title / aria-label */
	addLabel: string;
	/** ハンドル本体の title（ドラッグで移動 / クリックで種類変更） */
	dragLabel: string;
	/** ＋ボタンが押された時（挿入メニューを開く） */
	onAdd: (handleEl: HTMLElement) => void;
	/** グリップが押された時（種類変更メニューを開く） */
	onOpenMenu: (handleEl: HTMLElement) => void;
};

const PLUS_SVG =
	'<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

const GRIP_SVG =
	'<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.7"/><circle cx="15" cy="6" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="18" r="1.7"/><circle cx="15" cy="18" r="1.7"/></svg>';

export function createBlockHandleElement(options: BlockHandleOptions): BlockHandleElements {
	const element = document.createElement('div');
	element.className = 'block-drag-handle';
	element.setAttribute('title', options.dragLabel);

	const addButton = document.createElement('button');
	addButton.type = 'button';
	addButton.className = 'block-add-button';
	addButton.setAttribute('title', options.addLabel);
	addButton.setAttribute('aria-label', options.addLabel);
	addButton.setAttribute('data-testid', 'block-add-button');
	addButton.innerHTML = PLUS_SVG;

	const grip = document.createElement('span');
	grip.className = 'block-drag-grip';
	grip.setAttribute('role', 'button');
	grip.setAttribute('aria-hidden', 'false');
	grip.innerHTML = GRIP_SVG;

	// Cloudflare Workersの型環境では append() が使えないため appendChild を使う
	element.appendChild(addButton);
	element.appendChild(grip);

	// ＋ボタンからドラッグが始まらないようにする（誤ってブロックを動かさない）
	addButton.addEventListener('mousedown', () => {
		element.draggable = false;
	});
	const restoreDraggable = () => {
		element.draggable = true;
	};
	addButton.addEventListener('mouseup', restoreDraggable);
	addButton.addEventListener('mouseleave', restoreDraggable);

	element.addEventListener('click', (e) => {
		e.preventDefault();
		e.stopPropagation();
		const target = e.target as Element | null;
		if (target?.closest('.block-add-button') === addButton) {
			options.onAdd(element);
			return;
		}
		options.onOpenMenu(element);
	});

	return { element, addButton, grip };
}
