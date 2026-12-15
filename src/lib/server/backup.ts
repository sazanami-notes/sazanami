// バックアップ（Sazanami形式）と Obsidian形式エクスポートの整形ユーティリティ。
// API ルートと単体テストから使う。DB接続や環境変数には触らない。
import type { notes } from '$lib/server/db/schema';
import { toMarkdown } from '$lib/server/note-export';

export type NoteRow = typeof notes.$inferSelect;

export const BACKUP_FORMAT = 'sazanami-backup';
export const BACKUP_VERSION = 1;

export type BackupNote = {
	id: string;
	title: string;
	slug: string;
	content: string;
	/** 編集の正本（TiptapのドキュメントJSON文字列）。無いノートもある */
	contentDoc: string | null;
	status: string;
	isPublic: boolean;
	isPinned: boolean;
	parentId: string | null;
	context: string | null;
	createdAt: string;
	updatedAt: string;
	tags: string[];
};

export type BackupTag = {
	name: string;
	pinned: boolean;
};

export type SazanamiBackup = {
	format: typeof BACKUP_FORMAT;
	version: number;
	exportedAt: string;
	tags: BackupTag[];
	notes: BackupNote[];
};

export function toSazanamiBackup(
	rows: NoteRow[],
	tagsMap: Map<string, string[]>,
	pinnedTagNames: string[],
	now: Date = new Date()
): SazanamiBackup {
	const usedTags = new Set<string>();
	for (const row of rows) for (const name of tagsMap.get(row.id) ?? []) usedTags.add(name);
	for (const name of pinnedTagNames) usedTags.add(name);

	return {
		format: BACKUP_FORMAT,
		version: BACKUP_VERSION,
		exportedAt: now.toISOString(),
		tags: [...usedTags].sort().map((name) => ({ name, pinned: pinnedTagNames.includes(name) })),
		notes: rows.map((row) => ({
			id: row.id,
			title: row.title ?? '',
			slug: row.slug ?? '',
			content: row.content ?? '',
			contentDoc: row.contentDoc ?? null,
			status: row.status,
			isPublic: !!row.isPublic,
			isPinned: !!row.isPinned,
			parentId: row.parentId ?? null,
			context: row.context ?? null,
			createdAt: new Date(row.createdAt).toISOString(),
			updatedAt: new Date(row.updatedAt).toISOString(),
			tags: tagsMap.get(row.id) ?? []
		}))
	};
}

export class BackupFormatError extends Error {}

function asString(value: unknown, field: string, fallback: string): string {
	if (value === undefined || value === null) return fallback;
	if (typeof value !== 'string')
		throw new BackupFormatError(`${field} は文字列である必要があります`);
	return value;
}

function asDateString(value: unknown, field: string, fallback: Date): string {
	if (value === undefined || value === null) return fallback.toISOString();
	if (typeof value !== 'string')
		throw new BackupFormatError(`${field} は日時文字列である必要があります`);
	const parsed = new Date(value);
	if (Number.isNaN(parsed.getTime()))
		throw new BackupFormatError(`${field} が日時として読めません（${value}）`);
	return parsed.toISOString();
}

/** Sazanami形式のJSONを検証して正規化する。壊れていたら BackupFormatError を投げる */
export function parseSazanamiBackup(input: unknown): { notes: BackupNote[]; tags: BackupTag[] } {
	if (!input || typeof input !== 'object')
		throw new BackupFormatError('JSONオブジェクトではありません');
	const obj = input as Record<string, unknown>;
	if (obj.format !== BACKUP_FORMAT)
		throw new BackupFormatError('Sazanami形式のバックアップではありません（format が不一致）');
	if (typeof obj.version !== 'number' || obj.version > BACKUP_VERSION)
		throw new BackupFormatError(`未対応のバージョンです（${String(obj.version)}）`);
	if (!Array.isArray(obj.notes)) throw new BackupFormatError('notes 配列がありません');

	const ids = new Set<string>();
	const notesOut: BackupNote[] = [];
	const now = new Date();
	for (const [index, raw] of obj.notes.entries()) {
		if (!raw || typeof raw !== 'object')
			throw new BackupFormatError(`notes[${index}] がオブジェクトではありません`);
		const note = raw as Record<string, unknown>;
		const id = asString(note.id, `notes[${index}].id`, '').trim();
		if (!id) throw new BackupFormatError(`notes[${index}].id がありません`);
		if (ids.has(id)) throw new BackupFormatError(`notes[${index}].id が重複しています（${id}）`);
		ids.add(id);
		notesOut.push({
			id,
			title: asString(note.title, `notes[${index}].title`, ''),
			slug: asString(note.slug, `notes[${index}].slug`, ''),
			content: asString(note.content, `notes[${index}].content`, ''),
			contentDoc:
				typeof note.contentDoc === 'string' && note.contentDoc.trim() ? note.contentDoc : null,
			status: asString(note.status, `notes[${index}].status`, 'inbox'),
			isPublic: note.isPublic === true,
			isPinned: note.isPinned === true,
			parentId: typeof note.parentId === 'string' && note.parentId ? note.parentId : null,
			context: typeof note.context === 'string' ? note.context : null,
			createdAt: asDateString(note.createdAt, `notes[${index}].createdAt`, now),
			updatedAt: asDateString(note.updatedAt, `notes[${index}].updatedAt`, now),
			tags: Array.isArray(note.tags)
				? note.tags.filter((t): t is string => typeof t === 'string' && t.trim() !== '')
				: []
		});
	}

	const tagOut: BackupTag[] = [];
	if (Array.isArray(obj.tags)) {
		for (const raw of obj.tags) {
			if (typeof raw === 'string') {
				if (raw.trim()) tagOut.push({ name: raw.trim(), pinned: false });
			} else if (raw && typeof raw === 'object') {
				const t = raw as Record<string, unknown>;
				if (typeof t.name === 'string' && t.name.trim())
					tagOut.push({ name: t.name.trim(), pinned: t.pinned === true });
			}
		}
	}

	return { notes: notesOut, tags: tagOut };
}

/** Obsidian用のファイル名（重複したら -<id末尾4> を付ける） */
export function uniqueObsidianFileName(title: string, fallback: string, used: Set<string>): string {
	let name = safeFileName(title, fallback);
	if (used.has(name.toLowerCase())) name = `${name}-${fallback.slice(-4)}`;
	let n = 2;
	while (used.has(name.toLowerCase())) {
		name = `${safeFileName(title, fallback)}-${fallback.slice(-4)}-${n++}`;
	}
	used.add(name.toLowerCase());
	return `${name}.md`;
}

function safeFileName(title: string, fallback: string): string {
	const base = (title || fallback)
		.replace(/[\\/:*?"<>|]/g, '_')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, 120);
	return base || fallback;
}

/** Obsidian形式（frontmatter付きMarkdown配列）を作る */
export function toObsidianFiles(
	rows: NoteRow[],
	tagsMap: Map<string, string[]>
): { name: string; content: string }[] {
	const used = new Set<string>();
	return rows.map((row) => ({
		name: uniqueObsidianFileName(row.title ?? '', row.id, used),
		content: toMarkdown(row, tagsMap.get(row.id) ?? [])
	}));
}

const UPLOAD_PATH_RE = /\/uploads\/([0-9A-HJKMNP-TV-Z]{26}\.(?:png|jpe?g|gif|webp|avif))/gi;

/** 本文が参照しているアップロード画像のキー一覧（例: abc.png） */
export function referencedUploadKeys(contents: string[]): string[] {
	const keys = new Set<string>();
	for (const content of contents) {
		for (const m of content.matchAll(UPLOAD_PATH_RE)) keys.add(m[1]);
	}
	return [...keys];
}

/** Obsidian向けに画像パスを _attachments/ へ書き換える */
export function rewriteUploadPaths(content: string): string {
	return content.replace(UPLOAD_PATH_RE, `_attachments/$1`);
}
