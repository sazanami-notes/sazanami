import { Marked, type Renderer, type Tokens } from 'marked';
import { markedHighlight } from 'marked-highlight';
import markedKatex from 'marked-katex-extension';
import hljs from 'highlight.js/lib/common';
import { renderWikiLinks, type WikiLinkRenderOptions } from '$lib/utils/note-utils';
import { protectNoteEmbeds, restoreNoteEmbeds } from '$lib/utils/note-embeds';
import { isBookmarkableUrl, renderBookmarkCardHtml } from '$lib/utils/bookmark-card';
import { sanitizeHtml } from '$lib/utils/sanitize';

export const customMarked = new Marked(
	markedHighlight({
		langPrefix: 'hljs language-',
		highlight(code, lang) {
			const language = hljs.getLanguage(lang) ? lang : 'plaintext';
			return hljs.highlight(code, { language }).value;
		}
	})
);

/** インライントークン（markedの型が緩いので必要な分だけ） */
type InlineToken = {
	type?: string;
	text?: string;
	href?: string;
	tokens?: InlineToken[];
};

/** インライントークンから装飾を落とした素のテキストを取り出す */
function inlinePlainText(tokens: InlineToken[] | undefined): string {
	if (!tokens || tokens.length === 0) return '';
	return tokens
		.map((token) => {
			if (token.type === 'br') return ' ';
			if (Array.isArray(token.tokens) && token.tokens.length > 0) {
				return inlinePlainText(token.tokens);
			}
			return token.text ?? '';
		})
		.join('');
}

/**
 * 段落がリンク1つだけかを見る。
 * 「URLが単独段落のリンクならカード表示」＝本文に専用記法を増やさないための判定。
 * 文中に混ざっているリンク（前後にテキストがある段落）はカードにしない。
 */
function standaloneLinkOf(token: Tokens.Paragraph): { url: string; title: string } | null {
	const tokens = (token.tokens ?? []) as InlineToken[];
	if (tokens.length !== 1) return null;
	const link = tokens[0];
	if (link.type !== 'link' || !link.href) return null;
	if (!isBookmarkableUrl(link.href)) return null;
	return { url: link.href, title: inlinePlainText(link.tokens).trim() };
}

export const renderer = {
	/**
	 * 単独段落のリンクはブックマークカードにする（本文の保存内容は変えない）。
	 * 文中に埋もれているリンクは通常の <a> のまま。
	 */
	paragraph(this: Renderer, token: Tokens.Paragraph) {
		const link = standaloneLinkOf(token);
		if (link) {
			const card = renderBookmarkCardHtml({ url: link.url, title: link.title });
			if (card) return `${card}\n`;
		}
		return `<p>${this.parser.parseInline(token.tokens)}</p>\n`;
	},
	/**
	 * 画像は遅延読み込みにする。
	 * 一覧ページはカードが多いので、画面外の画像（外部URLの死んだリンクを含む）を
	 * 最初から全部取りに行くと404と通信が大量に出る。
	 */
	image({ href, title, text }: Tokens.Image) {
		const escapeAttr = (v: string) =>
			v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
		const alt = escapeAttr(text || '');
		const titleAttr = title ? ` title="${escapeAttr(title)}"` : '';
		return `<img src="${escapeAttr(href)}" alt="${alt}"${titleAttr} loading="lazy" decoding="async" referrerpolicy="no-referrer" class="md-image" />`;
	},
	code(this: Renderer, { text, lang }: Tokens.Code) {
		const language = (lang || '').match(/\S*/)?.[0] || '';
		const codeStr = text;
		const langAttr = language ? ` class="hljs language-${language}"` : ' class="hljs"';

		return `
<div class="code-block-wrapper" style="position: relative; margin: 1.5rem 0;">
	<pre><code${langAttr}>${codeStr}</code></pre>
</div>
`;
	},
	listitem(this: Renderer, token: Tokens.ListItem) {
		const { text, task, checked, tokens } = token;
		if (task) {
			const checkbox = `<input type="checkbox" ${checked ? 'checked="" ' : ''}style="cursor: pointer; width: 1em; height: 1em; accent-color: var(--color-primary); margin: 0;">`;
			const checkedAttr = checked ? 'data-checked="true"' : 'data-checked="false"';
			const content = (text || '').replace(/^\[[ xX]\]\s*/, '');
			return `<li data-type="taskItem" ${checkedAttr} style="display: flex; align-items: flex-start; margin-bottom: 0.25rem; padding-left: 0;"><label style="flex: 0 0 auto; margin-right: 0.5rem; user-select: none; display: flex; align-items: center; height: 1lh; padding-top: 0; margin-top: 0;">${checkbox}</label><div style="flex: 1 1 auto;"><p style="margin: 0 !important;">${content}</p></div></li>\n`;
		}
		const content = tokens && tokens.length > 0 ? customMarked.parser(tokens) : text;
		return `<li>${content}</li>\n`;
	},
	list(this: Renderer, token: Tokens.List) {
		const items = token.items || [];
		const bodyHtml = items.map((item) => this.listitem(item)).join('');
		const isTaskList =
			items.some((item) => item.task) || (token.raw || '').includes('data-type="taskItem"');

		if (isTaskList) {
			return `<ul data-type="taskList" class="contains-task-list" style="list-style: none; padding: 0; margin: 0; list-style-type: none !important; padding-left: 0 !important;">\n${bodyHtml}</ul>\n`;
		}

		const type = token.ordered ? 'ol' : 'ul';
		const startAttr =
			token.ordered && token.start !== 1 && token.start !== undefined
				? ` start="${token.start}"`
				: '';
		return `<${type}${startAttr}>\n${bodyHtml}</${type}>\n`;
	}
};

customMarked.use({ gfm: true, renderer });
// 数式（インライン $...$ / ブロック $$...$$）を KaTeX で描画する。
// nonStandard: 日本語のように $ の前後に空白を置かない本文でも認識させる。
customMarked.use(markedKatex({ throwOnError: false, nonStandard: true }));

/**
 * 本文がTiptap由来のHTMLかどうかの判定。
 * 重要: WikiLink解決（`[[...]]` → `<a>`）や埋め込み復元の「後」に判定すると、
 * 通常のMarkdown本文でもHTML扱いになり `**太字**` が素のまま表示される。
 * 必ず保存されている生の本文に対して判定する。
 */
const HTML_CONTENT_PATTERN = /<p>|<h[1-6]>|<ul|<ol|<blockquote|<pre|<div/i;

export function isHtmlNoteContent(content: string | null | undefined): boolean {
	return HTML_CONTENT_PATTERN.test(content || '');
}

/**
 * ノート本文（Markdown or Tiptap HTML）をカード表示用の安全なHTMLに変換する。
 * タイムライン（TimelinePost）とノート一覧（MemoCard）で同じ見え方になるよう、
 * WikiLink解決・埋め込み保護・Markdown変換・サニタイズをここに集約する。
 *
 * 返す `html` は必ず sanitizeHtml 済み。`isHtml` は生本文に対する判定結果
 * （チェックボックス更新など、保存形式で処理を分ける呼び出し側が使う）。
 */
export function renderNoteHtml(
	content: string | null | undefined,
	resolvedLinks?: string | Record<string, string> | null,
	options?: WikiLinkRenderOptions
): { html: string; isHtml: boolean } {
	const raw = content || '';
	const isHtml = isHtmlNoteContent(raw);

	const { contentHtml, embeds } = protectNoteEmbeds(raw);
	const withWikiLinks = renderWikiLinks(contentHtml, resolvedLinks, options);
	const restored = restoreNoteEmbeds(withWikiLinks, embeds);

	const html = isHtml ? restored : (customMarked.parse(restored, { breaks: true }) as string);
	return { html: sanitizeHtml(html), isHtml };
}

export type { Renderer, Tokens };
