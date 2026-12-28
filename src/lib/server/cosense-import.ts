// Cosense（旧Scrapbox）プロジェクトエクスポートJSONの解析・Markdown変換。
// DBや環境変数には触らない純粋モジュール（APIルートと単体テストから使う）。

export const MAX_COSENSE_PAGES = 5000;

export class CosenseImportError extends Error {}

export type CosensePage = {
	title: string;
	content: string;
	createdAt?: Date;
	updatedAt?: Date;
};

export type ParsedCosenseExport = {
	projectName: string;
	pages: CosensePage[];
};

type CosenseRawPage = {
	title: string;
	lines: unknown[];
	created?: unknown;
	updated?: unknown;
};

/** lines の1行は文字列または { text } オブジェクト（テロメア付きエクスポート） */
function extractLineText(line: unknown): string {
	if (typeof line === 'string') return line;
	if (line && typeof line === 'object' && typeof (line as { text?: unknown }).text === 'string') {
		return (line as { text: string }).text;
	}
	return '';
}

/** Cosenseの created / updated は Unix 秒。ミリ秒で来た場合もそのまま扱う */
function toDate(value: unknown): Date | undefined {
	if (typeof value !== 'number' && typeof value !== 'string') return undefined;
	const num = typeof value === 'string' ? Number(value) : value;
	if (!Number.isFinite(num) || num <= 0) return undefined;
	const date = new Date(num > 1e12 ? num : num * 1000);
	return Number.isNaN(date.getTime()) ? undefined : date;
}

const URL_RE = /^https?:\/\/\S+$/i;
const IMAGE_URL_RE = /^https?:\/\/\S+\.(?:png|jpe?g|gif|webp|svg|avif)(?:\?\S*)?$/i;

/** `[...]` の中身をCosense記法からMarkdownへ変換する */
function convertBracket(inner: string, knownTitles?: Set<string>): string {
	const trimmed = inner.trim();
	if (!trimmed) return `[${inner}]`;

	// 文字装飾 [\ 太字] [/ 斜体] [- 打ち消し] [_ 下線]（組み合わせ可）
	const deco = /^([\\/\-_]+)\s+([\s\S]+)$/.exec(trimmed);
	if (deco) {
		const prefix = deco[1];
		let text = deco[2].trim();
		if (!text) return `[${inner}]`;
		if (prefix.includes('/')) text = `*${text}*`;
		if (prefix.includes('-')) text = `~~${text}~~`;
		if (prefix.includes('\\')) text = `**${text}**`;
		// `_`（下線）はMarkdown標準に無いので文字だけを残す
		return text;
	}

	// Markdownのチェックボックス [ ] / [x] をリンクにしない
	if (/^[ xX]$/.test(trimmed)) return `[${inner}]`;

	// タイトルに空白を含むページでも、既知のページ名と完全一致すれば別名として分割しない
	if (knownTitles?.has(trimmed)) return `[[${trimmed}]]`;
	// `[空白を含むページ名 表示名]` も既知のページ名で前方一致すれば別名として扱う
	if (knownTitles && /[\s\u3000]/.test(trimmed)) {
		const tokens = trimmed.split(/[\s\u3000]+/);
		for (let n = tokens.length - 1; n >= 1; n--) {
			const candidate = tokens.slice(0, n).join(' ');
			if (!knownTitles.has(candidate)) continue;
			const label = tokens.slice(n).join(' ');
			return label ? `[[${candidate}|${label}]]` : `[[${candidate}]]`;
		}
	}

	const firstSpace = trimmed.search(/[\s\u3000]/);
	const target = firstSpace === -1 ? trimmed : trimmed.slice(0, firstSpace);
	const label = firstSpace === -1 ? '' : trimmed.slice(firstSpace + 1).trim();

	if (URL_RE.test(target)) {
		if (IMAGE_URL_RE.test(target)) return `![${label}](${target})`;
		return label ? `[${label}](${target})` : `<${target}>`;
	}
	return label ? `[[${target}|${label}]]` : `[[${target}]]`;
}

/** インラインコードを避けつつ `[...]` を変換する */
function convertInline(text: string, knownTitles?: Set<string>): string {
	const parts = text.split(/(`+[^`]*`+)/g);
	return parts
		.map((part, index) => {
			if (index % 2 === 1) return part;
			return part.replace(/(?<!\\)(?<!\[)\[([^[\]\n]+)\](?!\])/g, (_match, inner: string) =>
				convertBracket(inner, knownTitles)
			);
		})
		.join('');
}

function leadingIndent(line: string): number {
	return (/^[ \t]*/.exec(line)?.[0] ?? '').length;
}

function isListLine(text: string): boolean {
	return /^\s*(?:[-*+]|\d+\.)\s/.test(text);
}

function codeFenceLang(spec: string): string {
	const value = spec.trim();
	if (!value) return '';
	const base = value.split('/').pop() ?? value;
	const ext = base.includes('.') ? base.slice(base.lastIndexOf('.') + 1) : base;
	return /^[A-Za-z0-9_+#-]+$/.test(ext) ? ext.toLowerCase() : '';
}

/**
 * Cosenseの lines をMarkdownへ変換する。
 * - 先頭のタイトル行（pageTitleと一致する行）はノート本文では不要なので除く
 * - 行頭スペースは入れ子リスト（2スペース×深さの `- `）へ
 * - `[タイトル]` → `[[タイトル]]`、`[タイトル 表示]` → `[[タイトル|表示]]`
 * - `code:lang` のインデント・コードブロックと ``` フェンスはそのまま保つ
 */
export function cosenseLinesToMarkdown(
	lines: unknown[],
	pageTitle?: string,
	knownTitles?: Set<string>
): string {
	const rawLines = lines.map(extractLineText);
	if (pageTitle !== undefined && rawLines.length > 0) {
		const first = rawLines[0];
		if (!/^\s/.test(first) && first.trim() === pageTitle.trim()) rawLines.shift();
	}

	const out: string[] = [];
	let literalFence = false;

	for (let i = 0; i < rawLines.length; i++) {
		const line = rawLines[i];
		const depth = leadingIndent(line);
		const rest = line.slice(depth);
		const trimmed = rest.trim();

		if (literalFence) {
			out.push(line.replace(/[ \t]+$/, ''));
			if (/^```/.test(trimmed)) literalFence = false;
			continue;
		}

		if (/^```/.test(trimmed)) {
			literalFence = true;
			out.push(depth === 0 ? rest.trimEnd() : `${'  '.repeat(depth)}${trimmed}`);
			continue;
		}

		// Cosenseのコードブロック: `code:言語` / `code:ファイル名` + その下のインデント行
		const codeMatch = /^code:([^\s]*)\s*$/.exec(trimmed);
		if (codeMatch) {
			const lang = codeFenceLang(codeMatch[1]);
			const prefix = '  '.repeat(depth);
			out.push(`${prefix}\`\`\`${lang}`);
			let j = i + 1;
			while (j < rawLines.length) {
				const nextLine = rawLines[j];
				const nextDepth = leadingIndent(nextLine);
				if (nextLine.trim() === '') {
					let k = j + 1;
					while (k < rawLines.length && rawLines[k].trim() === '') k++;
					const afterDepth = k < rawLines.length ? leadingIndent(rawLines[k]) : 0;
					if (k < rawLines.length && afterDepth > depth) {
						out.push('');
						j++;
						continue;
					}
					break;
				}
				if (nextDepth <= depth) break;
				out.push(
					prefix + nextLine.slice(Math.min(nextLine.length, depth + 1)).replace(/[ \t]+$/, '')
				);
				j++;
			}
			out.push(`${prefix}\`\`\``);
			i = j - 1;
			continue;
		}

		if (trimmed === '') {
			out.push('');
			continue;
		}

		const converted = convertInline(rest, knownTitles);

		if (depth > 0) {
			// Cosenseの1スペース = 1階層。Markdownの入れ子リストは2スペース
			const bullet = isListLine(converted)
				? converted.replace(/^\s*(?:[-*+]|\d+\.)\s+/, '')
				: converted;
			out.push(`${'  '.repeat(depth)}- ${bullet}`);
			continue;
		}

		// 直後の行がインデントされていれば親として箇条書きにする（入れ子をMarkdownで保つ）
		const next = i + 1 < rawLines.length ? rawLines[i + 1] : undefined;
		const nextIsChild = next !== undefined && next.trim() !== '' && leadingIndent(next) > 0;
		if (nextIsChild && !isListLine(converted)) {
			out.push(`- ${converted}`);
		} else {
			out.push(converted);
		}
	}

	return out.join('\n').replace(/^\n+/, '').replace(/\n+$/, '');
}

/** CosenseのエクスポートJSONを検証して正規化する。壊れていたら CosenseImportError */
export function parseCosenseExport(input: unknown): ParsedCosenseExport {
	if (!input || typeof input !== 'object' || Array.isArray(input)) {
		throw new CosenseImportError(
			'CosenseのエクスポートJSONではありません（オブジェクトではありません）'
		);
	}
	const obj = input as Record<string, unknown>;
	if (!Array.isArray(obj.pages)) {
		throw new CosenseImportError(
			'CosenseのエクスポートJSONではありません（pages 配列がありません）'
		);
	}
	if (obj.pages.length > MAX_COSENSE_PAGES) {
		throw new CosenseImportError(`ページ数が多すぎます（最大${MAX_COSENSE_PAGES}ページまでです）`);
	}

	const rawPages: CosenseRawPage[] = [];
	for (const [index, raw] of obj.pages.entries()) {
		if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
			throw new CosenseImportError(`pages[${index}] がオブジェクトではありません`);
		}
		const page = raw as Record<string, unknown>;
		const title = typeof page.title === 'string' ? page.title.trim() : '';
		if (!title) throw new CosenseImportError(`pages[${index}].title がありません`);
		if (!Array.isArray(page.lines)) {
			throw new CosenseImportError(`pages[${index}].lines が配列ではありません`);
		}
		rawPages.push({
			title,
			lines: page.lines,
			created: page.created,
			updated: page.updated
		});
	}

	const knownTitles = new Set(rawPages.map((page) => page.title));
	const pages: CosensePage[] = rawPages.map((page) => ({
		title: page.title,
		content: cosenseLinesToMarkdown(page.lines, page.title, knownTitles),
		createdAt: toDate(page.created),
		updatedAt: toDate(page.updated)
	}));

	const projectName =
		typeof obj.name === 'string' && obj.name
			? obj.name
			: typeof obj.displayName === 'string'
				? obj.displayName
				: '';

	return { projectName, pages };
}
