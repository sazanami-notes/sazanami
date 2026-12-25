// src/lib/server/image-alt.ts
// 画像 alt の抽出・判定・置換（DB非依存の純粋関数）。
// API v1 の画像系エンドポイント（src/routes/api/v1/images/**）から使う。
//
// 画像は本文（Markdown）では ![alt](/uploads/<key>) 形式で保存され、
// 編集の正本である content_doc（Tiptap/ProseMirror JSON）では
// type: 'image' ノードの attrs.src / attrs.alt に同じ情報が入る。
// ここでは両方を同じ key に正規化して扱う。

export type MarkdownImage = {
	/** 正規化した `/uploads/<key>` */
	url: string;
	alt: string;
	key: string;
};

const IMAGE_CONTENT_TYPES: Record<string, string> = {
	png: 'image/png',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	gif: 'image/gif',
	webp: 'image/webp',
	avif: 'image/avif'
};

const MAX_ALT_LENGTH = 300;
const UPLOAD_PATH_PREFIX = 'uploads/';

function extensionOf(keyOrPath: string): string {
	const base = keyOrPath.slice(keyOrPath.lastIndexOf('/') + 1);
	const idx = base.lastIndexOf('.');
	return idx === -1 ? '' : base.slice(idx + 1).toLowerCase();
}

/** 許可画像拡張子（png/jpg/jpeg/gif/webp/avif）から Content-Type を返す。未対応は null */
export function imageContentType(keyOrPath: string): string | null {
	return IMAGE_CONTENT_TYPES[extensionOf(keyOrPath)] ?? null;
}

/** 画像キーとして安全か（`..` / スラッシュ / 制御文字・空白を含まない） */
export function isValidImageKey(key: string): boolean {
	if (!key) return false;
	if (key.includes('/') || key.includes('\\')) return false;
	if (key.includes('..')) return false;
	// 制御文字・空白は拒否
	if (/\s/.test(key)) return false;
	for (const ch of key) {
		const code = ch.codePointAt(0) ?? 0;
		if (code < 0x20 || code === 0x7f) return false;
	}
	return true;
}

/**
 * `/uploads/<key>`・`uploads/<key>`・絶対URL（`https://host/uploads/<key>`）を
 * key 部分だけに正規化する。該当しない・不正な key は '' を返す。
 */
export function normalizeImageKey(urlOrKey: string | null | undefined): string {
	if (typeof urlOrKey !== 'string') return '';
	let value = urlOrKey.trim();
	if (!value) return '';
	// クエリ・フラグメントはキーに含めない
	value = value.split(/[?#]/, 1)[0];

	const marker = '/uploads/';
	const idx = value.lastIndexOf(marker);
	if (idx !== -1) {
		value = value.slice(idx + marker.length);
	} else if (value.startsWith(UPLOAD_PATH_PREFIX)) {
		value = value.slice(UPLOAD_PATH_PREFIX.length);
	}
	value = value.replace(/^\/+/, '');
	if (!value || !isValidImageKey(value)) return '';
	return value;
}

/**
 * alt テキストを保存できる形に整える。
 * `]`（Markdown画像を壊す）・改行・制御文字を除去し、前後空白をtrim、最大300字。
 */
export function normalizeImageAlt(newAlt: string | null | undefined): string {
	if (typeof newAlt !== 'string') return '';
	let cleaned = '';
	for (const ch of newAlt) {
		const code = ch.codePointAt(0) ?? 0;
		if (code < 0x20 || code === 0x7f) continue;
		if (code === 0x2028 || code === 0x2029) continue;
		if (ch === ']') continue;
		cleaned += ch;
	}
	cleaned = cleaned.trim();
	const chars = Array.from(cleaned);
	if (chars.length > MAX_ALT_LENGTH) {
		cleaned = chars.slice(0, MAX_ALT_LENGTH).join('').trim();
	}
	return cleaned;
}

type ParsedImage = {
	/** `!` の位置 */
	start: number;
	/** `)` の直後 */
	end: number;
	altStart: number;
	altEnd: number;
	alt: string;
	rawUrl: string;
	key: string;
};

/** alt 内の `\[` `\]` エスケープを表示用に戻す */
function unescapeAlt(value: string): string {
	return value.replace(/\\([\\[\]])/g, '$1');
}

/** `![alt](url "title")` の括弧内から URL 部分だけを取り出す */
function extractUrlFromInner(inner: string): string {
	const trimmed = inner.trim();
	if (!trimmed) return '';
	if (trimmed.startsWith('<')) {
		const close = trimmed.indexOf('>');
		if (close !== -1) return trimmed.slice(1, close).trim();
	}
	const match = trimmed.match(/^(\S+)/);
	return match ? match[1] : '';
}

/**
 * `![alt](url)` を走査する。
 * alt は入れ子の角括弧（`![a [b] c](url)`）と空 alt を扱い、
 * URL は括弧の入れ子を許容する。key が `/uploads/` に解決できない画像は含めない。
 */
function parseMarkdownImages(content: string): ParsedImage[] {
	const images: ParsedImage[] = [];
	let cursor = 0;
	while (cursor < content.length) {
		const start = content.indexOf('![', cursor);
		if (start === -1) break;

		// alt 部分: `![` の次の `]` まで（角括弧の入れ子を数える）
		let j = start + 2;
		let depth = 1;
		let escaped = false;
		let altEnd = -1;
		for (; j < content.length; j++) {
			const ch = content[j];
			if (escaped) {
				escaped = false;
				continue;
			}
			if (ch === '\\') {
				escaped = true;
				continue;
			}
			if (ch === '[') depth++;
			else if (ch === ']') {
				depth--;
				if (depth === 0) {
					altEnd = j;
					break;
				}
			}
		}
		if (altEnd === -1) {
			cursor = start + 2;
			continue;
		}
		if (content[altEnd + 1] !== '(') {
			cursor = start + 2;
			continue;
		}

		// URL 部分: `(` の次の `)` まで（丸括弧の入れ子を数える）
		let k = altEnd + 2;
		let parenDepth = 1;
		let urlEscaped = false;
		let urlEnd = -1;
		for (; k < content.length; k++) {
			const ch = content[k];
			if (urlEscaped) {
				urlEscaped = false;
				continue;
			}
			if (ch === '\\') {
				urlEscaped = true;
				continue;
			}
			if (ch === '(') parenDepth++;
			else if (ch === ')') {
				parenDepth--;
				if (parenDepth === 0) {
					urlEnd = k;
					break;
				}
			}
		}
		if (urlEnd === -1) {
			cursor = start + 2;
			continue;
		}

		const altRaw = content.slice(start + 2, altEnd);
		const rawUrl = extractUrlFromInner(content.slice(altEnd + 2, urlEnd));
		const key = normalizeImageKey(rawUrl);
		if (key) {
			images.push({
				start,
				end: urlEnd + 1,
				altStart: start + 2,
				altEnd,
				alt: unescapeAlt(altRaw),
				rawUrl,
				key
			});
		}
		cursor = urlEnd + 1;
	}
	return images;
}

/** 本文（Markdown）から `/uploads/` 画像を本文出現順に抽出する */
export function extractMarkdownImages(content: string | null | undefined): MarkdownImage[] {
	if (typeof content !== 'string' || !content) return [];
	return parseMarkdownImages(content).map((image) => ({
		url: `/uploads/${image.key}`,
		alt: image.alt,
		key: image.key
	}));
}

export type MissingAltOptions = {
	fileName?: string | null;
	key?: string | null;
};

function compareKey(value: string): string {
	return value.trim().toLowerCase();
}

function stripExtension(value: string): string {
	const base = value.slice(value.lastIndexOf('/') + 1);
	const idx = base.lastIndexOf('.');
	return idx > 0 ? base.slice(0, idx) : base;
}

/**
 * alt が「未設定扱い」か。
 * 空 / ファイル名と一致（拡張子あり・なし・大文字小文字無視） / key やその basename と一致 なら true。
 */
export function isMissingAlt(
	alt: string | null | undefined,
	{ fileName, key }: MissingAltOptions = {}
): boolean {
	const normalizedAlt = compareKey(typeof alt === 'string' ? alt : '');
	if (!normalizedAlt) return true;

	const candidates = new Set<string>();
	const add = (value: string | null | undefined) => {
		if (typeof value !== 'string') return;
		const trimmed = value.trim();
		if (!trimmed) return;
		candidates.add(compareKey(trimmed));
		const baseName = trimmed.slice(trimmed.lastIndexOf('/') + 1);
		if (baseName) candidates.add(compareKey(baseName));
		const withoutExt = stripExtension(trimmed);
		if (withoutExt) candidates.add(compareKey(withoutExt));
	};
	add(fileName);
	add(key);
	return candidates.has(normalizedAlt);
}

/**
 * Markdown 本文中の該当画像すべての alt だけを置換する。
 * 他の本文（画像以外のテキスト・URL・タイトル等）は一切変えない。
 */
export function setImageAltInMarkdown(
	content: string,
	urlOrKey: string,
	newAlt: string
): { content: string; replaced: number } {
	const targetKey = normalizeImageKey(urlOrKey);
	if (!targetKey || typeof content !== 'string') return { content, replaced: 0 };

	const matched = parseMarkdownImages(content).filter((image) => image.key === targetKey);
	if (matched.length === 0) return { content, replaced: 0 };

	const cleanedAlt = normalizeImageAlt(newAlt);
	let out = '';
	let cursor = 0;
	for (const image of matched) {
		out += content.slice(cursor, image.altStart);
		out += cleanedAlt;
		cursor = image.altEnd;
	}
	out += content.slice(cursor);
	return { content: out, replaced: matched.length };
}

/**
 * content_doc（Tiptap/ProseMirror JSON文字列）内の image ノードの attrs.alt を書き換える。
 * 該当なし・doc null・壊れたJSONはそのまま返す（null は null）。
 */
export function setImageAltInContentDoc(
	docJson: string | null,
	urlOrKey: string,
	newAlt: string
): string | null {
	if (docJson === null || docJson === undefined) return null;
	const targetKey = normalizeImageKey(urlOrKey);
	if (!targetKey) return docJson;

	let parsed: unknown;
	try {
		parsed = JSON.parse(docJson);
	} catch {
		return docJson;
	}
	if (!parsed || typeof parsed !== 'object') return docJson;

	const cleanedAlt = normalizeImageAlt(newAlt);
	let changed = false;

	const visit = (node: unknown): void => {
		if (Array.isArray(node)) {
			for (const item of node) visit(item);
			return;
		}
		if (!node || typeof node !== 'object') return;
		const record = node as Record<string, unknown>;
		if (record.type === 'image') {
			const attrs = record.attrs;
			if (attrs && typeof attrs === 'object') {
				const attrRecord = attrs as Record<string, unknown>;
				const src = attrRecord.src;
				if (typeof src === 'string' && normalizeImageKey(src) === targetKey) {
					if (attrRecord.alt !== cleanedAlt) {
						attrRecord.alt = cleanedAlt;
						changed = true;
					}
				}
			}
		}
		for (const value of Object.values(record)) {
			if (value && typeof value === 'object') visit(value);
		}
	};
	visit(parsed);

	return changed ? JSON.stringify(parsed) : docJson;
}
