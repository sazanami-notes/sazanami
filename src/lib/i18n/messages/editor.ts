// 名前空間: editor
// ja は現行の日本語文言をそのまま（既定ロケール=ja なので既存の表示・テストを変えない）。
// en は英語 UI の文言。キーは "editor." で始める。
import type { MessageDict } from '../index';

export const editor: { ja: MessageDict; en: MessageDict } = {
	ja: {
		// エディタ全般
		'editor.placeholder': '「/」でコマンド、または入力…',
		'editor.loadFailed': 'エディタの読み込みに失敗しました: {message}',
		'editor.blockHandle.title': 'ドラッグで移動 / クリックで種類変更',
		'editor.common.cancel': 'キャンセル',
		'editor.common.save': '保存',
		'editor.common.close': '閉じる',

		// タグ入力
		'editor.tag.placeholder': 'タグを追加',
		'editor.tag.remove': '{tag} を外す',
		'editor.tag.create': '新規タグ「{name}」を作成',

		// 画像アップロード
		'editor.image.tooLarge': '画像ファイルのサイズは10MB以下にしてください。',
		'editor.image.uploadFailed': '画像のアップロードに失敗しました。',
		'editor.image.networkError': 'ネットワークエラーが発生しました。',

		// スラッシュコマンド
		'editor.slash.ariaLabel': 'ブロックを挿入',
		'editor.slash.paragraph': 'テキスト',
		'editor.slash.h1': '見出し1',
		'editor.slash.h2': '見出し2',
		'editor.slash.h3': '見出し3',
		'editor.slash.bulletList': '箇条書き',
		'editor.slash.orderedList': '番号付きリスト',
		'editor.slash.taskList': 'チェックリスト',
		'editor.slash.blockquote': '引用',
		'editor.slash.codeBlock': 'コード',
		'editor.slash.divider': '区切り線',
		'editor.slash.table': '表',
		'editor.slash.image': '画像',

		// 表の操作バー
		'editor.table.barAria': '表の操作',
		'editor.table.addRowBefore': '行を上に追加',
		'editor.table.addRowAfter': '行を下に追加',
		'editor.table.addColumnBefore': '列を左に追加',
		'editor.table.addColumnAfter': '列を右に追加',
		'editor.table.deleteRow': '行を削除',
		'editor.table.deleteColumn': '列を削除',
		'editor.table.deleteTable': '表を削除',

		// 選択バブルツールバー
		'editor.toolbar.ariaLabel': '文字の書式',
		'editor.toolbar.boldTitle': '太字 (Ctrl+B)',
		'editor.toolbar.bold': '太字',
		'editor.toolbar.italicTitle': '斜体 (Ctrl+I)',
		'editor.toolbar.italic': '斜体',
		'editor.toolbar.strike': '打ち消し線',
		'editor.toolbar.code': 'インラインコード',
		'editor.toolbar.outdentTitle': 'インデントを減らす (Shift+Tab)',
		'editor.toolbar.outdent': 'インデントを減らす',
		'editor.toolbar.indentTitle': 'インデントを増やす (Tab)',
		'editor.toolbar.indent': 'インデントを増やす',
		'editor.toolbar.link': 'リンク',
		'editor.toolbar.extractTitle': '選択範囲を新しいノートに切り出す (Ctrl+Shift+X)',
		'editor.toolbar.extract': '選択範囲を新しいノートに切り出す',
		'editor.toolbar.extractButton': '切り出し',

		// リンク編集ポップオーバー
		'editor.link.notFound': 'リンク先のノートが見つかりませんでした',
		'editor.link.notePlaceholder': 'ノートのタイトル',
		'editor.link.noteAria': 'リンク先のノート',
		'editor.link.urlAria': 'リンク先のURL',
		'editor.link.openTitle': 'リンク先を開く',
		'editor.link.open': '開く',
		'editor.link.removeTitle': 'リンクを解除',
		'editor.link.remove': '解除',
		'editor.link.apply': '適用',

		// ブックマークチップ
		'editor.bookmark.title': 'ブックマークとして貼り付ける',
		'editor.bookmark.action': 'カードにする',

		// 切り出し（ノートコンパイザ）ダイアログ
		'editor.extract.heading': '選択範囲をノートに切り出す',
		'editor.extract.description':
			'新しいノートを作り、元の場所に埋め込み（![[タイトル]]）を差し込みます。',
		'editor.extract.titleLabel': 'ノートのタイトル',
		'editor.extract.titlePlaceholder': '例: ツェッテルカステンの原則',
		'editor.extract.titleAria': '新しいノートのタイトル',
		'editor.extract.submit': '切り出す',
		'editor.extract.defaultTitle': '無題のノート',
		'editor.extract.errorStatus': 'ノートの作成に失敗しました（{status}）',
		'editor.extract.errorNetwork': '通信エラーが発生しました。本文は変更していません。',
		'editor.extract.toastExtracted': '「{title}」を切り出しました',
		'editor.extract.toastCreated':
			'「{title}」を作成しました。本文が変わったため埋め込みは挿入していません',

		// 数式のTeX編集ダイアログ
		'editor.math.inlineHeading': 'インライン数式を編集',
		'editor.math.blockHeading': 'ブロック数式を編集',
		'editor.math.inlineDescription':
			'TeX（LaTeX）で入力します。インラインは $...$、ブロックは $$...$$ として保存されます。',
		'editor.math.blockDescription':
			'TeX（LaTeX）で入力します。ブロック数式は複数行の TeX を書けます。',

		// 拡張ノード（NodeView）
		'editor.embed.label': '埋め込み: {title}',
		'editor.embed.edit': '編集',
		'editor.embed.notFound': 'ノート「{title}」が見つかりませんでした。',
		'editor.rawMarkdown.title': 'この部分は原文のまま保持されます（Markdownとして未対応の記法）',
		'editor.youtube.play': 'YouTube動画を再生'
	},
	en: {
		// エディタ全般
		'editor.placeholder': 'Type “/” for commands, or start writing…',
		'editor.loadFailed': 'Failed to load the editor: {message}',
		'editor.blockHandle.title': 'Drag to move / Click to change type',
		'editor.common.cancel': 'Cancel',
		'editor.common.save': 'Save',
		'editor.common.close': 'Close',

		// タグ入力
		'editor.tag.placeholder': 'Add tags',
		'editor.tag.remove': 'Remove {tag}',
		'editor.tag.create': 'Create new tag “{name}”',

		// 画像アップロード
		'editor.image.tooLarge': 'Image files must be 10 MB or smaller.',
		'editor.image.uploadFailed': 'Failed to upload the image.',
		'editor.image.networkError': 'A network error occurred.',

		// スラッシュコマンド
		'editor.slash.ariaLabel': 'Insert block',
		'editor.slash.paragraph': 'Text',
		'editor.slash.h1': 'Heading 1',
		'editor.slash.h2': 'Heading 2',
		'editor.slash.h3': 'Heading 3',
		'editor.slash.bulletList': 'Bullet List',
		'editor.slash.orderedList': 'Numbered List',
		'editor.slash.taskList': 'Checklist',
		'editor.slash.blockquote': 'Quote',
		'editor.slash.codeBlock': 'Code',
		'editor.slash.divider': 'Divider',
		'editor.slash.table': 'Table',
		'editor.slash.image': 'Image',

		// 表の操作バー
		'editor.table.barAria': 'Table actions',
		'editor.table.addRowBefore': 'Add row above',
		'editor.table.addRowAfter': 'Add row below',
		'editor.table.addColumnBefore': 'Add column left',
		'editor.table.addColumnAfter': 'Add column right',
		'editor.table.deleteRow': 'Delete row',
		'editor.table.deleteColumn': 'Delete column',
		'editor.table.deleteTable': 'Delete table',

		// 選択バブルツールバー
		'editor.toolbar.ariaLabel': 'Text formatting',
		'editor.toolbar.boldTitle': 'Bold (Ctrl+B)',
		'editor.toolbar.bold': 'Bold',
		'editor.toolbar.italicTitle': 'Italic (Ctrl+I)',
		'editor.toolbar.italic': 'Italic',
		'editor.toolbar.strike': 'Strikethrough',
		'editor.toolbar.code': 'Inline Code',
		'editor.toolbar.outdentTitle': 'Decrease indent (Shift+Tab)',
		'editor.toolbar.outdent': 'Decrease indent',
		'editor.toolbar.indentTitle': 'Increase indent (Tab)',
		'editor.toolbar.indent': 'Increase indent',
		'editor.toolbar.link': 'Link',
		'editor.toolbar.extractTitle': 'Extract selection to a new note (Ctrl+Shift+X)',
		'editor.toolbar.extract': 'Extract selection to a new note',
		'editor.toolbar.extractButton': 'Extract',

		// リンク編集ポップオーバー
		'editor.link.notFound': 'Could not find the linked note',
		'editor.link.notePlaceholder': 'Note title',
		'editor.link.noteAria': 'Linked note',
		'editor.link.urlAria': 'Link URL',
		'editor.link.openTitle': 'Open link',
		'editor.link.open': 'Open',
		'editor.link.removeTitle': 'Remove link',
		'editor.link.remove': 'Remove',
		'editor.link.apply': 'Apply',

		// ブックマークチップ
		'editor.bookmark.title': 'Attach as bookmark',
		'editor.bookmark.action': 'Turn into card',

		// 切り出し（ノートコンパイザ）ダイアログ
		'editor.extract.heading': 'Extract selection to a note',
		'editor.extract.description':
			'Creates a new note and inserts an embed (![[Title]]) in its place.',
		'editor.extract.titleLabel': 'Note title',
		'editor.extract.titlePlaceholder': 'e.g. Zettelkasten principles',
		'editor.extract.titleAria': 'New note title',
		'editor.extract.submit': 'Extract',
		'editor.extract.defaultTitle': 'Untitled note',
		'editor.extract.errorStatus': 'Failed to create the note ({status})',
		'editor.extract.errorNetwork': 'A network error occurred. Your note was not changed.',
		'editor.extract.toastExtracted': 'Extracted “{title}”',
		'editor.extract.toastCreated':
			'Created “{title}”. The embed was not inserted because the note changed.',

		// 数式のTeX編集ダイアログ
		'editor.math.inlineHeading': 'Edit Inline Math',
		'editor.math.blockHeading': 'Edit Block Math',
		'editor.math.inlineDescription':
			'Enter TeX (LaTeX). Inline math is saved as $...$ and block math as $$...$$.',
		'editor.math.blockDescription': 'Enter TeX (LaTeX). Block math can span multiple lines.',

		// 拡張ノード（NodeView）
		'editor.embed.label': 'Embed: {title}',
		'editor.embed.edit': 'Edit',
		'editor.embed.notFound': 'Note “{title}” was not found.',
		'editor.rawMarkdown.title': 'This section is kept as-is (unsupported Markdown syntax).',
		'editor.youtube.play': 'Play YouTube video'
	}
};
