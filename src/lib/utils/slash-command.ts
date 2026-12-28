/**
 * 「/」で開くブロック挿入メニュー（Notion風スラッシュコマンド）の定義と絞り込み。
 * UIから独立した純粋関数にして単体テストで固定する。
 */

export type SlashCommandId =
	| 'paragraph'
	| 'h1'
	| 'h2'
	| 'h3'
	| 'bulletList'
	| 'orderedList'
	| 'taskList'
	| 'blockquote'
	| 'codeBlock'
	| 'divider'
	| 'table'
	| 'image'
	| 'bookmark';

export type SlashCommand = {
	id: SlashCommandId;
	label: string;
	/** 表示用の i18n キー（表示側で t(cmd.labelKey) する） */
	labelKey: string;
	/** 絞り込み用の別名（英単語・ひらがな・カタカナなど） */
	keywords: string[];
	/** メニューに出すアイコンのパス（24x24のstroke、Heroiconsベース） */
	paths: string[];
};

export const SLASH_COMMANDS: SlashCommand[] = [
	{
		id: 'paragraph',
		label: 'テキスト',
		labelKey: 'editor.slash.paragraph',
		keywords: ['text', 'paragraph', '本文', '段落', 'ぶんしょう'],
		paths: ['M4 6h16M4 12h16M4 18h10']
	},
	{
		id: 'h1',
		label: '見出し1',
		labelKey: 'editor.slash.h1',
		keywords: ['h1', 'heading1', '見出し', 'みだし', 'タイトル'],
		paths: ['M4 5v14M20 5v14M4 12h16']
	},
	{
		id: 'h2',
		label: '見出し2',
		labelKey: 'editor.slash.h2',
		keywords: ['h2', 'heading2', '見出し', 'みだし'],
		paths: ['M4 6v12M20 6v12M4 12h16']
	},
	{
		id: 'h3',
		label: '見出し3',
		labelKey: 'editor.slash.h3',
		keywords: ['h3', 'heading3', '見出し', 'みだし'],
		paths: ['M4 7v10M20 7v10M4 12h16']
	},
	{
		id: 'bulletList',
		label: '箇条書き',
		labelKey: 'editor.slash.bulletList',
		keywords: ['list', 'bullet', '箇条書き', 'かじょうがき', 'リスト'],
		paths: ['M8 6h12M8 12h12M8 18h12', 'M4 6h.01M4 12h.01M4 18h.01']
	},
	{
		id: 'orderedList',
		label: '番号付きリスト',
		labelKey: 'editor.slash.orderedList',
		keywords: ['numbered', 'ordered', '番号', 'ばんごう', 'リスト'],
		paths: ['M10 6h10M10 12h10M10 18h10', 'M4 6h1v4M4 10h2M4 16h2v4H4']
	},
	{
		id: 'taskList',
		label: 'チェックリスト',
		labelKey: 'editor.slash.taskList',
		keywords: ['todo', 'task', 'checkbox', 'チェック', 'タスク', 'やること'],
		paths: ['M9 12.75 11.25 15 15 9.75M4.5 5.25h15v13.5h-15z']
	},
	{
		id: 'blockquote',
		label: '引用',
		labelKey: 'editor.slash.blockquote',
		keywords: ['quote', 'blockquote', 'いんよう'],
		paths: ['M8 7H5v5h3l-2 5M18 7h-3v5h3l-2 5']
	},
	{
		id: 'codeBlock',
		label: 'コード',
		labelKey: 'editor.slash.codeBlock',
		keywords: ['code', 'codeblock', 'コード', 'プログラム'],
		paths: ['M8 8l-4 4 4 4M16 8l4 4-4 4M13 5l-2 14']
	},
	{
		id: 'divider',
		label: '区切り線',
		labelKey: 'editor.slash.divider',
		keywords: ['divider', 'hr', 'line', '区切り', 'くぎり'],
		paths: ['M4 12h16']
	},
	{
		id: 'table',
		label: '表',
		labelKey: 'editor.slash.table',
		keywords: ['table', 'grid', '表', 'テーブル'],
		paths: ['M4 5h16v14H4zM4 10h16M4 15h16M9 5v14M15 5v14']
	},
	{
		id: 'image',
		label: '画像',
		labelKey: 'editor.slash.image',
		keywords: ['image', 'img', 'photo', '画像', '写真'],
		paths: [
			'M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z'
		]
	},
	{
		id: 'bookmark',
		label: 'ブックマーク',
		labelKey: 'editor.slash.bookmark',
		keywords: ['bookmark', 'link', 'url', 'カード', 'ブックマーク', 'リンク'],
		paths: ['M6 4h12a1 1 0 011 1v15l-7-4-7 4V5a1 1 0 011-1z']
	}
];

/**
 * ブロック先頭からカーソルまでの文字列がスラッシュコマンドの入力中かを判定し、
 * 「/」の後ろのクエリを返す。該当しなければ null。
 * 例: "/" → ""、"/見出し" → "見出し"、"/h2" → "h2"、"こんにちは/" → null
 */
export function matchSlashQuery(textBeforeCursor: string): string | null {
	const match = /^\/([^\s/]*)$/.exec(textBeforeCursor);
	return match ? match[1] : null;
}

/** クエリでコマンドを絞り込む（ラベル・別名の部分一致、大文字小文字を無視） */
export function filterSlashCommands(query: string): SlashCommand[] {
	const q = query.trim().toLowerCase();
	if (!q) return SLASH_COMMANDS;
	return SLASH_COMMANDS.filter((cmd) => {
		if (cmd.label.toLowerCase().includes(q)) return true;
		return cmd.keywords.some((k) => k.toLowerCase().includes(q));
	});
}
