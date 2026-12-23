/**
 * ノートリンクの入力トリガー判定。
 * - `[[` / `![[` : Obsidian由来のMarkdown記法（後方互換・埋め込み）
 * - `@` : Notion風のメンション入力（表示上は普通のページリンク）
 */

export type NoteLinkTriggerKind = 'wikilink' | 'embed' | 'mention';

export type NoteLinkTrigger = {
	kind: NoteLinkTriggerKind;
	/** 候補検索に使うクエリ（`[` や `@` は含まない） */
	query: string;
	/** カーソル直前からトリガー開始位置までの文字数（選択時に削除する長さ） */
	length: number;
};

/**
 * カーソルまでの文字列（最大50文字程度の窓）から、ノートリンク入力中かを判定する。
 */
export function matchNoteLinkTrigger(textBeforeCursor: string): NoteLinkTrigger | null {
	const wiki = /(!?)\[\[([^\]\n]*)$/.exec(textBeforeCursor);
	if (wiki) {
		return {
			kind: wiki[1] === '!' ? 'embed' : 'wikilink',
			query: wiki[2],
			length: wiki[0].length
		};
	}

	// メールアドレス等（@の直前が文字）では発火させない。行頭か空白の直後の@だけを拾う
	const mention = /(?:^|[\s\u3000])@([^\s@]{0,40})$/.exec(textBeforeCursor);
	if (mention) {
		return {
			kind: 'mention',
			query: mention[1],
			length: mention[1].length + 1
		};
	}

	return null;
}
