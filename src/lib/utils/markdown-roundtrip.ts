// エディタ（Tiptap + @tiptap/markdown）の読み書きで Markdown を壊さないためのユーティリティ群。
// ここは純粋関数だけに保ち、DB や環境変数に依存させない（単体テスト対象）。

const BLOCK_PLACEHOLDER_PREFIX = '@@SZNM_RAW_BLOCK:';
const INLINE_PLACEHOLDER_PREFIX = '@@SZNM_RAW_INLINE:';
const PLACEHOLDER_SUFFIX = '@@';

export const BLOCK_PLACEHOLDER_RE = /@@SZNM_RAW_BLOCK:([A-Za-z0-9+/=]+)@@/;
export const INLINE_PLACEHOLDER_RE = /@@SZNM_RAW_INLINE:([A-Za-z0-9+/=]+)@@/;
export const BLOCK_PLACEHOLDER_START = BLOCK_PLACEHOLDER_PREFIX;
export const INLINE_PLACEHOLDER_START = INLINE_PLACEHOLDER_PREFIX;

/** 任意の文字列を placeholders に埋め込める安全な base64 にする */
export function encodeRaw(text: string): string {
	const bytes = new TextEncoder().encode(text);
	let binary = '';
	for (const b of bytes) binary += String.fromCharCode(b);
	return btoa(binary);
}

/** encodeRaw の逆変換 */
export function decodeRaw(base64: string): string {
	const binary = atob(base64);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	return new TextDecoder().decode(bytes);
}

type FenceState = { fence: string | null; math: boolean };

const FENCE_OPEN_RE = /^\s{0,3}(`{3,}|~{3,})/;
// `$$` で始まるブロック数式（インラインの `$...$` は対象外）
const MATH_BLOCK_LINE_RE = /^\s{0,3}\$\$/;

function updateFence(line: string, state: FenceState): boolean {
	// returns true when this line is part of a protected region (code fence or math block)
	if (state.math) {
		if (line.trim().endsWith('$$')) state.math = false;
		return true;
	}
	if (state.fence) {
		const open = FENCE_OPEN_RE.exec(line);
		if (open && open[1][0] === state.fence[0] && open[1].length >= state.fence.length) {
			const rest = line.slice(open[0].length).trim();
			if (rest === '') state.fence = null;
		}
		return true;
	}
	const open = FENCE_OPEN_RE.exec(line);
	if (open) {
		state.fence = open[1];
		return true;
	}
	if (MATH_BLOCK_LINE_RE.test(line)) {
		const trimmed = line.trim();
		const closesOnSameLine = trimmed.length > 4 && trimmed.endsWith('$$');
		if (!closesOnSameLine) state.math = true;
		return true;
	}
	return false;
}

/**
 * インラインコード（`...`、``...``）とインライン数式（$...$）の外側だけに fn を適用する。
 * 数式は Markdown 上でそのまま保持したいので、&nbsp; 置換や HTML マスクの対象から外す。
 */
function mapOutsideInlineCodeAndMath(line: string, fn: (segment: string) => string): string {
	let out = '';
	let i = 0;
	while (i < line.length) {
		if (line[i] === '`') {
			let ticks = 1;
			while (line[i + ticks] === '`') ticks++;
			const marker = '`'.repeat(ticks);
			const end = line.indexOf(marker, i + ticks);
			if (end !== -1) {
				out += line.slice(i, end + ticks);
				i = end + ticks;
				continue;
			}
			out += line.slice(i);
			return out;
		}
		if (line[i] === '$') {
			const math = /^\$(?!\$)((?:\\.|[^$\n])+?)\$(?!\$)/.exec(line.slice(i));
			if (math) {
				out += math[0];
				i += math[0].length;
				continue;
			}
			out += '$';
			i++;
			continue;
		}
		let next = line.length;
		for (let j = i; j < line.length; j++) {
			if (line[j] === '`' || line[j] === '$') {
				next = j;
				break;
			}
		}
		out += fn(line.slice(i, next));
		i = next;
	}
	return out;
}

/**
 * エディタが出力した Markdown の正規化（読み込み時にも使う）。
 * - NBSP / `&nbsp;` を通常の空白へ戻す
 * - `&nbsp;` だけの行を削除する
 * コード（フェンス・インラインコード）の中は書き換えない。
 */
export function normalizeMarkdown(markdown: string): string {
	const state: FenceState = { fence: null, math: false };
	const lines = markdown.replace(/\r\n/g, '\n').split('\n');
	const out: string[] = [];
	for (const line of lines) {
		if (updateFence(line, state)) {
			out.push(line);
			continue;
		}
		// 行全体が nbsp だけなら空行扱い（ProseMirror の空段落表現）
		if (/^[^\S\n]*&nbsp;[^\S\n]*$/.test(line)) continue;
		let next = line.replace(/\u00a0/g, ' ');
		next = mapOutsideInlineCodeAndMath(next, (seg) => seg.replace(/&nbsp;/g, ' '));
		out.push(next);
	}
	return out.join('\n');
}

/**
 * 保存直前に通す後処理（エディタのクォート表現由来の崩れを戻す）。
 * - Obsidian コールアウト記法 `> [!type]` のエスケープを戻す
 * - 3行以上の連続空行を1行に畳む（コードブロック内は触らない）
 * - 末尾の余分な空行を1つの改行に揃える
 */
export function postProcessMarkdown(markdown: string): string {
	const state: FenceState = { fence: null, math: false };
	const lines = markdown.replace(/\r\n/g, '\n').split('\n');
	const out: string[] = [];
	let blankRun = 0;
	for (const line of lines) {
		if (updateFence(line, state)) {
			blankRun = 0;
			out.push(line);
			continue;
		}
		if (line.trim() === '') {
			blankRun++;
			if (blankRun <= 1) out.push('');
			continue;
		}
		blankRun = 0;
		out.push(mapOutsideInlineCodeAndMath(line, unwrapAutolink));
	}
	while (out.length > 0 && out[out.length - 1] === '') out.pop();
	return out.length > 0 ? out.join('\n') + '\n' : '';
}

function unescapeCalloutLine(line: string): string {
	// `> \[!info\] ...` → `> [!info] ...`
	return line.replace(/^((?:>\s*)+)\\\[!([A-Za-z][\w-]*)\\\]/, '$1[!$2]');
}

function unescapeMarkdownText(text: string): string {
	return text.replace(/\\([\\`*_[\]~])/g, '$1');
}

/**
 * エディタが裸の URL を `[https://x](https://x)` に書き換えるのを元に戻す
 * （Obsidian は裸 URL をそのままリンクとして扱うので、原文のほうが素直）。
 * 併せてコールアウトのエスケープも戻す。
 */
function unwrapAutolink(line: string): string {
	const withCallout = unescapeCalloutLine(line);
	return withCallout.replace(
		/\[([^[\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
		(whole, text: string, href: string) => {
			const plain = unescapeMarkdownText(text);
			return plain === href ? plain : whole;
		}
	);
}

// --- エスケープ方針 ---

/**
 * @tiptap/markdown の serialize は `[\\`*_[]~]` を無条件でバックスラッシュエスケープする。
 * これが `a_b_c` → `a\_b\_c`、`> [!info]` → `> \[!info\]` のような本文の変化を生む。
 * CommonMark の実際の解釈に合わせ、必要な箇所だけエスケープする。
 */
export function escapeMarkdownText(text: string, options: { brackets?: boolean } = {}): string {
	const escapeBrackets = options.brackets ?? /\]\s*\(|\]\[/.test(text);
	let out = text
		// 常にエスケープ（本文として出したい記号）
		.replace(/[\\`*]/g, '\\$&')
		// アンダースコアは単語境界のときだけ（`a_b_c` はそのまま）
		.replace(/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, '\\_')
		// チルダは `~~` になるときだけ（打ち消し線の誤解釈防止）
		.replace(/(?<=~)~|~(?=~)/g, '\\~');
	// 角括弧はリンクになる文脈だけ（`[archived::true]` のような Dataview 記法を壊さない）
	if (escapeBrackets) out = out.replace(/[[\]]/g, '\\$&');
	return out;
}

type EscapeTarget = {
	escapeMarkdownSyntax?: (text: string) => string;
	encodeTextForMarkdown?: (text: string, node: unknown, parentNode: unknown) => string;
	codeTypes?: Set<string>;
};

/**
 * MarkdownManager のエスケープ実装を差し替える。
 * （本家にオプションが無いためインスタンスのメソッドを上書きする）
 */
export function applyMarkdownEscapePolicy(manager: unknown): void {
	if (!manager || typeof manager !== 'object') return;
	const target = manager as EscapeTarget;
	if (typeof target.escapeMarkdownSyntax !== 'function') return;
	if ((target as { __sznmPatched?: boolean }).__sznmPatched) return;
	target.escapeMarkdownSyntax = (text: string) => escapeMarkdownText(text);
	// HTML エンティティ化（`&` → `&amp;`）もやめる。コード内は素通しする点は本家と同じ判定。
	target.encodeTextForMarkdown = function (
		this: EscapeTarget,
		text: string,
		node: unknown,
		parentNode: unknown
	) {
		const codeTypes = this.codeTypes;
		const marks = ((node as { marks?: { type?: string }[] } | null)?.marks ?? []) as {
			type?: string;
		}[];
		const inCode =
			!!codeTypes &&
			((!!(parentNode as { type?: string } | null)?.type &&
				codeTypes.has((parentNode as { type: string }).type)) ||
				marks.some((m) => !!m.type && codeTypes.has(m.type)));
		if (inCode) return text;
		const inLink = marks.some((m) => m.type === 'link');
		return escapeMarkdownText(text, { brackets: inLink || undefined });
	};
	(target as { __sznmPatched?: boolean }).__sznmPatched = true;
}

// --- 失われる記法の退避（HTML ブロック・インライン HTML・脚注） ---

const HTML_BLOCK_LINE_RE = /^\s{0,3}<\/?(?:[a-zA-Z][a-zA-Z0-9-]*)(?:\s|\/?>|$)/;
const FOOTNOTE_DEF_RE = /^\s{0,3}\[\^[^\]]+\]:/;
const HTML_INLINE_TAG_RE = /<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s[^<>]*)?\/?>/g;
const FOOTNOTE_REF_RE = /\[\^[^\]]+\]/g;

/**
 * Tiptap のスキーマで表現できない Markdown（生 HTML・脚注）を、テキストとして
 * ではなく「原文のまま」保持するためのプレースホルダに置き換える。
 * プレースホルダは RawMarkdownNodes が受け取り、保存時は原文に戻る。
 * 数式（$...$ / $$...$$）は Mathematics 拡張が扱うためマスクしない。
 */
export function maskLossyMarkdown(markdown: string): string {
	if (!markdown) return markdown;
	const state: FenceState = { fence: null, math: false };
	const lines = markdown.replace(/\r\n/g, '\n').split('\n');
	const out: string[] = [];
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		if (updateFence(line, state)) {
			out.push(line);
			continue;
		}
		if (FOOTNOTE_DEF_RE.test(line)) {
			out.push(`${BLOCK_PLACEHOLDER_PREFIX}${encodeRaw(line)}${PLACEHOLDER_SUFFIX}`);
			continue;
		}
		if (HTML_BLOCK_LINE_RE.test(line)) {
			// 空行までを1つの HTML ブロックとして扱う（CommonMark の HTML block と同じ区切り）
			const chunk = [line];
			while (
				i + 1 < lines.length &&
				lines[i + 1].trim() !== '' &&
				!FENCE_OPEN_RE.test(lines[i + 1])
			) {
				i++;
				chunk.push(lines[i]);
			}
			out.push(`${BLOCK_PLACEHOLDER_PREFIX}${encodeRaw(chunk.join('\n'))}${PLACEHOLDER_SUFFIX}`);
			continue;
		}
		out.push(
			mapOutsideInlineCodeAndMath(line, (seg) => {
				let result = seg.replace(
					HTML_INLINE_TAG_RE,
					(m) => `${INLINE_PLACEHOLDER_PREFIX}${encodeRaw(m)}${PLACEHOLDER_SUFFIX}`
				);
				result = result.replace(
					FOOTNOTE_REF_RE,
					(m) => `${INLINE_PLACEHOLDER_PREFIX}${encodeRaw(m)}${PLACEHOLDER_SUFFIX}`
				);
				return result;
			})
		);
	}
	return out.join('\n');
}
