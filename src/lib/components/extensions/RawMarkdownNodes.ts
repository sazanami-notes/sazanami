import { Node, mergeAttributes } from '@tiptap/core';
import { t } from '$lib/i18n/t.svelte';
import { translate } from '$lib/i18n';

/** UI文言を現在のロケールで返す（Svelte の文脈外では ja にフォールバック）。 */
function ui(key: string, params?: Record<string, string | number>): string {
	try {
		return t(key, params);
	} catch {
		return translate('ja', key, params);
	}
}
import {
	BLOCK_PLACEHOLDER_RE,
	BLOCK_PLACEHOLDER_START,
	INLINE_PLACEHOLDER_RE,
	INLINE_PLACEHOLDER_START,
	decodeRaw
} from '$lib/utils/markdown-roundtrip';

/**
 * 生 HTML ブロック（iframe/div など）と、脚注定義を「原文のまま」保持するノード。
 * Tiptap のスキーマには無い記法なので、通常のパースに任せると中身ごと消える。
 * maskLossyMarkdown() が該当箇所をプレースホルダに置き換え、このノードが受け取る。
 * 保存時は renderMarkdown が原文をそのまま返す。
 */
export const RawMarkdownBlock = Node.create({
	name: 'rawBlock',
	group: 'block',
	atom: true,
	selectable: true,
	draggable: false,

	addAttributes() {
		return {
			raw: { default: '' }
		};
	},

	parseHTML() {
		return [{ tag: 'pre[data-raw-markdown]' }];
	},

	renderHTML({ HTMLAttributes, node }) {
		return [
			'pre',
			mergeAttributes(HTMLAttributes, {
				class: 'raw-markdown-block',
				'data-raw-markdown': 'true',
				title: ui('editor.rawMarkdown.title')
			}),
			node.attrs.raw ?? ''
		];
	},

	// --- @tiptap/markdown integration ---

	markdownTokenizer: {
		name: 'rawBlock',
		level: 'block' as const,
		start: (src: string) => src.indexOf(BLOCK_PLACEHOLDER_START),
		tokenize: (src: string) => {
			const match = BLOCK_PLACEHOLDER_RE.exec(src);
			if (!match || match.index !== 0) return undefined;
			return { type: 'rawBlock', raw: match[0], data: match[1] };
		}
	},

	parseMarkdown(token, helpers) {
		return helpers.createNode('rawBlock', { raw: decodeRaw(token.data || '') });
	},

	renderMarkdown(node) {
		return `${node.attrs?.raw || ''}\n\n`;
	}
});

/**
 * インライン HTML（`<br>` など）と脚注参照（`[^1]`）を原文のまま保持するインラインノード。
 */
export const RawMarkdownInline = Node.create({
	name: 'rawInline',
	inline: true,
	group: 'inline',
	atom: true,
	selectable: true,

	addAttributes() {
		return {
			raw: { default: '' }
		};
	},

	parseHTML() {
		return [{ tag: 'span[data-raw-markdown-inline]' }];
	},

	renderHTML({ HTMLAttributes, node }) {
		return [
			'span',
			mergeAttributes(HTMLAttributes, {
				class: 'raw-markdown-inline',
				'data-raw-markdown-inline': 'true'
			}),
			node.attrs.raw ?? ''
		];
	},

	markdownTokenizer: {
		name: 'rawInline',
		level: 'inline' as const,
		start: (src: string) => src.indexOf(INLINE_PLACEHOLDER_START),
		tokenize: (src: string) => {
			const match = INLINE_PLACEHOLDER_RE.exec(src);
			if (!match || match.index !== 0) return undefined;
			return { type: 'rawInline', raw: match[0], data: match[1] };
		}
	},

	parseMarkdown(token, helpers) {
		return helpers.createNode('rawInline', { raw: decodeRaw(token.data || '') });
	},

	renderMarkdown(node) {
		return node.attrs?.raw || '';
	}
});
