import { describe, expect, it } from 'vitest';
import {
	buildUpdateNoteBody,
	updateNoteArgsSchema,
	UPDATE_NOTE_FIELDS
} from '../../mcp/update-payload.mjs';

describe('MCP update_note の入力とボディ', () => {
	it('AIメモ(context) を文字列・null の両方で受け付ける', () => {
		expect(
			updateNoteArgsSchema.parse({
				id: 'note-1',
				context: '## AIメモ\n\n- 追記'
			}).context
		).toBe('## AIメモ\n\n- 追記');

		expect(updateNoteArgsSchema.parse({ id: 'note-1', context: null }).context).toBeNull();
		expect(updateNoteArgsSchema.parse({ id: 'note-1' }).context).toBeUndefined();
	});

	it('context に文字列以外/null を渡すとスキーマエラーになる', () => {
		expect(() => updateNoteArgsSchema.parse({ id: 'note-1', context: 123 })).toThrow();
		expect(() => updateNoteArgsSchema.parse({ id: 'note-1', context: { text: 'x' } })).toThrow();
	});

	it('context を PUT ボディに含める（Markdown をそのまま渡す）', () => {
		const markdown = '# 見出し\n\n**太字**';
		expect(buildUpdateNoteBody({ context: markdown })).toEqual({ context: markdown });
		expect(buildUpdateNoteBody({ context: null })).toEqual({ context: null });
	});

	it('未指定のフィールドは送らず、id はボディに含めない', () => {
		expect(buildUpdateNoteBody({ id: 'note-1' })).toEqual({});
		expect(
			buildUpdateNoteBody({
				id: 'note-1',
				title: '新しいタイトル',
				content: '本文も従来どおり更新できる',
				context: 'AIメモ',
				isPublic: true
			})
		).toEqual({
			title: '新しいタイトル',
			content: '本文も従来どおり更新できる',
			context: 'AIメモ',
			isPublic: true
		});
	});

	it('content も含めて従来どおり更新フィールドとして扱う', () => {
		expect(UPDATE_NOTE_FIELDS).toContain('content');
		expect(UPDATE_NOTE_FIELDS).toContain('context');
		expect(UPDATE_NOTE_FIELDS).not.toContain('id');
	});
});
