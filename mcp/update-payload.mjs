// update_note ツールの入力スキーマと PUT /api/v1/notes/{id} のボディ組み立て。
// index.mjs から使い、単体テスト（tests/unit/mcp-update-payload.test.ts）でも検証する。
// zod は createRequire で読む: `import { z } from 'zod'` は vitest の変換下で ESM 解決が崩れ、
// 環境によって z が undefined になる（CIのコンテナ実行で再現）。zod は CJS ビルドも持つので require で安定する。
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { z } = require('zod');

export const NOTE_STATUSES = ['inbox', 'box', 'archived', 'trash', 'box-archived', 'box-deleted'];

/**
 * @typedef {{
 *   id?: string,
 *   title?: string,
 *   content?: string,
 *   status?: 'inbox' | 'box' | 'archived' | 'trash' | 'box-archived' | 'box-deleted',
 *   isPublic?: boolean,
 *   context?: string | null
 * }} UpdateNoteArgs
 */

/** update_note で受け付けるフィールド（id は URL パスに使うので含めない）。 */
/** @type {(keyof UpdateNoteArgs)[]} */
export const UPDATE_NOTE_FIELDS = ['title', 'content', 'status', 'isPublic', 'context'];

export const updateNoteInputShape = {
	id: z.string().min(1).describe('ノートID'),
	title: z.string().optional().describe('新しいタイトル'),
	content: z.string().optional().describe('新しい本文（Markdown）'),
	status: z.enum(NOTE_STATUSES).optional().describe('新しいステータス'),
	isPublic: z.boolean().optional().describe('公開するかどうか'),
	context: z
		.string()
		.nullable()
		.optional()
		.describe(
			'AIメモ（Markdownをそのまま保存・UIでは読み取り専用でMarkdown表示）。null を渡すとクリア。本文とは別枠なので、AIにノート全体を書き換えさせず追記・要約を残したい時に使う'
		)
};

export const updateNoteArgsSchema = z.object(updateNoteInputShape);

/**
 * update_note の引数から API の PUT ボディを作る（未指定のフィールドは送らない）。
 * context は文字列をそのまま渡し、null はクリアとして送る（undefined は未指定）。
 * @param {UpdateNoteArgs | undefined} args
 * @returns {Record<string, string | boolean | null>}
 */
export function buildUpdateNoteBody(args) {
	/** @type {Record<string, string | boolean | null>} */
	const body = {};
	for (const field of UPDATE_NOTE_FIELDS) {
		const value = args?.[field];
		if (value !== undefined) body[field] = value;
	}
	return body;
}
