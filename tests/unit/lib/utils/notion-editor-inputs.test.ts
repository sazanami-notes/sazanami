import { describe, expect, it } from 'vitest';
import {
	SLASH_COMMANDS,
	filterSlashCommands,
	matchSlashQuery
} from '../../../../src/lib/utils/slash-command';
import { matchNoteLinkTrigger } from '../../../../src/lib/utils/note-link-trigger';

describe('matchSlashQuery', () => {
	it('ブロック先頭の「/」で空クエリになる', () => {
		expect(matchSlashQuery('/')).toBe('');
	});

	it('「/」の後ろをクエリとして返す', () => {
		expect(matchSlashQuery('/見出し')).toBe('見出し');
		expect(matchSlashQuery('/h2')).toBe('h2');
	});

	it('文中のスラッシュや空白を含む入力では発火しない', () => {
		expect(matchSlashQuery('こんにちは/')).toBeNull();
		expect(matchSlashQuery('a/b')).toBeNull();
		expect(matchSlashQuery('/見出し 1')).toBeNull();
		expect(matchSlashQuery('/a/b')).toBeNull();
	});
});

describe('filterSlashCommands', () => {
	it('空クエリは全コマンドを返す', () => {
		expect(filterSlashCommands('')).toHaveLength(SLASH_COMMANDS.length);
	});

	it('ラベルの部分一致で絞り込む', () => {
		const ids = filterSlashCommands('見出し').map((c) => c.id);
		expect(ids).toEqual(['h1', 'h2', 'h3']);
	});

	it('別名（英語・ひらがな）でもヒットする', () => {
		expect(filterSlashCommands('todo').map((c) => c.id)).toContain('taskList');
		expect(filterSlashCommands('table').map((c) => c.id)).toContain('table');
		expect(filterSlashCommands('みだし').map((c) => c.id)).toContain('h1');
	});

	it('大文字小文字を無視する', () => {
		expect(filterSlashCommands('H2').map((c) => c.id)).toEqual(['h2']);
	});

	it('一致しないクエリは空配列', () => {
		expect(filterSlashCommands('存在しないコマンド')).toEqual([]);
	});
});

describe('＋ボタンの挿入メニューと共有するコマンド定義', () => {
	it('必要な項目がすべて揃っている（スラッシュと同じ定義を使い回す）', () => {
		const ids = SLASH_COMMANDS.map((c) => c.id);
		expect(ids).toEqual(
			expect.arrayContaining([
				'paragraph',
				'h1',
				'h2',
				'h3',
				'bulletList',
				'orderedList',
				'taskList',
				'blockquote',
				'codeBlock',
				'divider',
				'table',
				'image',
				'bookmark'
			])
		);
		// 項目の重複が無いこと
		expect(new Set(ids).size).toBe(ids.length);
	});

	it('ブックマークは bookmark / ブックマーク で絞り込める', () => {
		expect(filterSlashCommands('bookmark').map((c) => c.id)).toEqual(['bookmark']);
		expect(filterSlashCommands('ブックマーク').map((c) => c.id)).toEqual(['bookmark']);
	});
});

describe('matchNoteLinkTrigger', () => {
	it('[[ で通常リンクのトリガーになる', () => {
		expect(matchNoteLinkTrigger('[[ツェッ')).toEqual({
			kind: 'wikilink',
			query: 'ツェッ',
			length: 5
		});
	});

	it('![[ で埋め込みトリガーになる', () => {
		expect(matchNoteLinkTrigger('![[ツェッ')).toEqual({
			kind: 'embed',
			query: 'ツェッ',
			length: 6
		});
	});

	it('行頭・空白直後の @ でメンショントリガーになる', () => {
		expect(matchNoteLinkTrigger('@ツェッ')).toEqual({
			kind: 'mention',
			query: 'ツェッ',
			length: 4
		});
		expect(matchNoteLinkTrigger('メモ @ツェッ')).toEqual({
			kind: 'mention',
			query: 'ツェッ',
			length: 4
		});
	});

	it('メールアドレス等の @ では発火しない', () => {
		expect(matchNoteLinkTrigger('test@example')).toBeNull();
	});

	it('空白を含むメンションは終了している', () => {
		expect(matchNoteLinkTrigger('@ツェッ テル')).toBeNull();
	});

	it('トリガーが無ければ null', () => {
		expect(matchNoteLinkTrigger('ただのテキスト')).toBeNull();
	});
});
