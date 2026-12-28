// Notion「エクスポート → Markdown & CSV」ZIPの解析・Markdown変換。
// ZIP展開は既存のObsidianインポートと同じ JSZip を使う（依存追加なし）。
import JSZip from 'jszip';

export const MAX_NOTION_PAGES = 5000;

export class NotionImportError extends Error {}

export type NotionPage = {
	title: string;
	content: string;
	sourcePath: string;
};

export type ParsedNotionZip = {
	pages: NotionPage[];
	/** 取り込まなかったCSV（データベース）の件数 */
	csvCount: number;
	/** 画像など、Markdown/CSV以外のファイル数 */
	otherCount: number;
};

// Notionのエクスポート名末尾のページID: `Page名 0123...abcd.md` 等
const NOTION_HASH_PATTERNS = [
	/\s*\[[0-9a-fA-F]{32}\]$/,
	/\s*\([0-9a-fA-F]{32}\)$/,
	/\s+[0-9a-fA-F]{32}$/,
	/\s+[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/
];

/** ファイル名・ディレクトリ名から Notion の末尾ハッシュを除いた名前を返す */
export function cleanNotionName(name: string): string {
	const withoutExt = name.replace(/\.md$/i, '').trim();
	for (const pattern of NOTION_HASH_PATTERNS) {
		const m = pattern.exec(withoutExt);
		if (m && m.index > 0) {
			const stripped = withoutExt.slice(0, m.index).trim();
			if (stripped) return stripped;
		}
	}
	return withoutExt;
}

/** `Page名 0123...abcd.md` → `Page名`（空なら Untitled） */
export function notionTitleFromFileName(fileName: string): string {
	const base = fileName.split('/').pop() ?? fileName;
	const title = cleanNotionName(base);
	return title || 'Untitled';
}

const ENTITY_MAP: Record<string, string> = {
	nbsp: ' ',
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	mdash: '-',
	ndash: '-',
	hellip: '…',
	copy: '©',
	reg: '®'
};

function decodeEntities(text: string): string {
	return text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (match, body: string) => {
		if (body[0] === '#') {
			const code =
				body[1] === 'x' || body[1] === 'X'
					? Number.parseInt(body.slice(2), 16)
					: Number.parseInt(body.slice(1), 10);
			if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
				try {
					return String.fromCodePoint(code);
				} catch {
					return match;
				}
			}
			return match;
		}
		return ENTITY_MAP[body.toLowerCase()] ?? match;
	});
}

function stripHtmlTags(text: string): string {
	return text
		.replace(/<br\s*\/?>/gi, '\n')
		.replace(
			/<a\s+[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi,
			(_m, href: string, label: string) => `[${stripHtmlTags(label).trim()}](${href})`
		)
		.replace(/<(?:b|strong)(?:\s[^>]*)?>/gi, '**')
		.replace(/<\/(?:b|strong)>/gi, '**')
		.replace(/<(?:i|em)(?:\s[^>]*)?>/gi, '*')
		.replace(/<\/(?:i|em)>/gi, '*')
		.replace(/<(?:s|del|strike)(?:\s[^>]*)?>/gi, '~~')
		.replace(/<\/(?:s|del|strike)>/gi, '~~')
		.replace(/<code(?:\s[^>]*)?>/gi, '`')
		.replace(/<\/code>/gi, '`')
		.replace(/<hr\s*\/?>/gi, '---')
		.replace(
			/<\/?(?:span|div|p|u|mark|small|sub|sup|figure|figcaption|details|summary|section|article|header|footer|center|aside)(?:\s[^>]*)?>/gi,
			''
		);
}

function transformNotionSegment(segment: string): string {
	let s = stripHtmlTags(segment);
	s = decodeEntities(s);
	// Notion独特のダッシュ・空白を軽く整形
	s = s.replace(/\u2014/g, '-').replace(/\u00a0/g, ' ');
	return s;
}

/** インラインコードの内側を除いてHTMLタグ・実体参照・ダッシュをMarkdown寄りにする */
function transformNotionInlineText(line: string): string {
	const parts = line.split(/(`+[^`]*`+)/g);
	return parts
		.map((part, index) => (index % 2 === 1 ? part : transformNotionSegment(part)))
		.join('');
}

function normalizeCheckboxLine(line: string): string {
	return line
		.replace(
			/^(\s*)[-*]\s+\[([ xX])\]\s?/,
			(_m, indent: string, mark: string) =>
				`${indent}- [${mark.toLowerCase() === 'x' ? 'x' : ' '}] `
		)
		.replace(/^(\s*)[-*]\s+[☐□]\s*/, '$1- [ ] ')
		.replace(/^(\s*)[-*]\s+[☑☒✅]\s*/, '$1- [x] ')
		.replace(/^(\s*)[☐□]\s*/, '$1- [ ] ')
		.replace(/^(\s*)[☑☒✅]\s*/, '$1- [x] ');
}

/**
 * NotionのMarkdownエクスポートを軽く整形する。
 * - `<aside>...</aside>`（コールアウト）→ 引用（`> `）
 * - `<br>` や装飾タグ・実体参照・`—` をMarkdown/自然なテキストへ
 * - チェックボックス（`- [ ]` / `☐` 等）をMarkdownのタスクリストへ
 * - コードフェンスの内側はそのまま保つ
 */
export function notionMarkdownToMarkdown(raw: string): string {
	const lines = raw.replace(/\r\n?/g, '\n').split('\n');
	const out: string[] = [];
	let inFence = false;

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		const trimmed = line.trimStart();

		if (inFence) {
			out.push(line.replace(/[ \t]+$/, ''));
			if (/^(```+|~~~)/.test(trimmed)) inFence = false;
			continue;
		}

		if (/^(```+|~~~)/.test(trimmed)) {
			inFence = true;
			out.push(line.replace(/[ \t]+$/, ''));
			continue;
		}

		if (/^<aside(?:\s[^>]*)?>/i.test(trimmed)) {
			let block = line;
			let cursor = i;
			while (!/<\/aside>/i.test(block) && cursor + 1 < lines.length) {
				cursor++;
				block += '\n' + lines[cursor];
			}
			i = cursor;
			const innerMatch = /<aside(?:\s[^>]*)?>([\s\S]*?)<\/aside>/i.exec(block);
			const inner = innerMatch ? innerMatch[1] : block.replace(/^.*?<aside(?:\s[^>]*)?>/i, '');
			const quoteLines: string[] = [];
			for (const innerLine of inner.split('\n')) {
				const pieces = transformNotionInlineText(innerLine).split('\n');
				for (const piece of pieces) {
					quoteLines.push(normalizeCheckboxLine(piece).replace(/[ \t]+$/, ''));
				}
			}
			while (quoteLines.length > 0 && quoteLines[0].trim() === '') quoteLines.shift();
			while (quoteLines.length > 0 && quoteLines[quoteLines.length - 1].trim() === '') {
				quoteLines.pop();
			}
			for (const q of quoteLines) out.push(q === '' ? '>' : `> ${q}`);
			continue;
		}

		const pieces = transformNotionInlineText(line).split('\n');
		for (const piece of pieces) {
			out.push(normalizeCheckboxLine(piece).replace(/[ \t]+$/, ''));
		}
	}

	return out.join('\n').replace(/^\n+/, '').replace(/\n+$/, '');
}

/** NotionのMarkdown & CSVエクスポートZIPを解析する */
export async function parseNotionZip(data: ArrayBuffer | Uint8Array): Promise<ParsedNotionZip> {
	let zip: JSZip;
	try {
		zip = await JSZip.loadAsync(data);
	} catch {
		throw new NotionImportError(
			'ZIPファイルを読み込めませんでした（Notionの「Markdown & CSV」エクスポートZIPを指定してください）'
		);
	}

	const paths = Object.keys(zip.files).sort();
	const mdPaths: string[] = [];
	let csvCount = 0;
	let otherCount = 0;

	for (const path of paths) {
		const entry = zip.files[path];
		if (!entry || entry.dir) continue;
		const normalized = path.replace(/\\/g, '/');
		if (normalized.startsWith('__MACOSX/') || normalized.includes('/__MACOSX/')) continue;
		const base = normalized.split('/').pop() ?? normalized;
		if (!base || base.startsWith('.')) continue;
		const lower = normalized.toLowerCase();
		if (lower.endsWith('.md')) mdPaths.push(path);
		else if (lower.endsWith('.csv')) csvCount++;
		else otherCount++;
	}

	if (mdPaths.length > MAX_NOTION_PAGES) {
		throw new NotionImportError(`ページ数が多すぎます（最大${MAX_NOTION_PAGES}ページまでです）`);
	}

	const pages: NotionPage[] = [];
	for (const path of mdPaths) {
		const entry = zip.files[path];
		const content = await entry.async('string');
		const base = path.replace(/\\/g, '/').split('/').pop() ?? path;
		pages.push({
			title: notionTitleFromFileName(base),
			content: notionMarkdownToMarkdown(content),
			sourcePath: path
		});
	}

	return { pages, csvCount, otherCount };
}
