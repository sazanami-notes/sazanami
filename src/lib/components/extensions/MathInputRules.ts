import { Extension, InputRule } from '@tiptap/core';

// 数式として扱う手掛かり（通貨 `$100` などの誤変換を避ける）
const MATH_HINT_RE = /[\\^_={}+\-*/<>]|[A-Za-z]/;

type InlineMathMatch = { index: number; text: string; data: { latex: string } };

/** カーソル直前が `$...$` のときだけ inlineMath に変換する */
function findInlineMath(text: string): InlineMathMatch | null {
	const match = /(?:^|[^\\$])(\$([^\s$\n](?:[^$\n]*?[^\s$\n])?)\$)$/.exec(text);
	if (!match) return null;
	const latex = match[2];
	if (!MATH_HINT_RE.test(latex)) return null;
	const matched = `$${latex}$`;
	const start = match.index + match[0].length - matched.length;
	return { index: start, text: matched, data: { latex } };
}

/**
 * エディタで入力した `$...$`（インライン）と `$$...$$`（ブロック）を数式ノードにする。
 * @tiptap/extension-mathematics 標準の入力ルールは `$$...$$` インライン / `$$$...$$$` ブロック
 * のため、Markdown の標準記法に合わせたルールを追加する。
 */
export const MathInputRules = Extension.create({
	name: 'mathInputRules',
	priority: 200,

	addInputRules() {
		return [
			new InputRule({
				find: findInlineMath,
				handler: ({ state, range, match }) => {
					const latex = match.data?.latex;
					if (typeof latex !== 'string' || !latex) return null;
					const node = this.editor.schema.nodes.inlineMath?.create({ latex });
					if (!node) return null;
					state.tr.replaceWith(range.from, range.to, node);
				}
			}),
			new InputRule({
				find: /^\$\$([^\s$](?:[^$\n]*?[^\s$])?)\$\$$/,
				handler: ({ state, range, match }) => {
					const latex = match[1];
					const node = this.editor.schema.nodes.blockMath?.create({ latex });
					if (!node) return null;
					const { tr } = state;
					const $from = tr.doc.resolve(range.from);
					const consumesHostTextblock =
						$from.depth > 0 &&
						$from.parent.isTextblock &&
						range.from === $from.start() &&
						range.to === $from.end();
					const canReplaceHostTextblock =
						consumesHostTextblock &&
						$from.node(-1).canReplaceWith($from.index(-1), $from.indexAfter(-1), node.type);
					const from = canReplaceHostTextblock ? $from.before() : range.from;
					const to = canReplaceHostTextblock ? $from.after() : range.to;
					tr.replaceWith(from, to, node);
				}
			})
		];
	}
});
