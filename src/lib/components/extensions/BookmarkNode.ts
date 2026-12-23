import { Node } from '@tiptap/core';

import {
	getBookmarkDomain,
	isBookmarkableUrl,
	renderBookmarkCardHtml,
	toBookmarkMarkdown,
	type BookmarkCardData
} from '$lib/utils/bookmark-card';
import { fetchLinkPreview, peekLinkPreview } from '$lib/utils/link-preview';

/**
 * Webブックマークカード（Notionのブックマーク相当）。
 *
 * - 本文（Markdown）には `[タイトル](URL)` だけを保存する。専用記法は増やさないので
 *   Obsidian等で開いても普通のリンクとして読める。
 * - 表示はカード。OGPはノードビューが /api/link-preview から遅延取得する
 *   （サーバー側に24時間キャッシュがあるので再表示はほぼDB読み取りだけ）。
 * - 取得できなければタイトル＋ドメインだけのコンパクトカードにフォールバックする。
 */
export const BookmarkNode = Node.create({
	name: 'bookmark',
	group: 'block',
	atom: true,
	draggable: true,
	selectable: true,

	addAttributes() {
		return {
			url: {
				default: null,
				parseHTML: (element) => element.getAttribute('data-url')
			},
			title: {
				default: null,
				parseHTML: (element) => element.getAttribute('data-title')
			}
		};
	},

	parseHTML() {
		return [{ tag: 'div[data-bookmark-card]' }, { tag: 'a[data-bookmark-card]' }];
	},

	// HTMLとして保存された場合（TiptapのgetHTML）でもカードに見えるようにしておく。
	// OGPは取得できないので、タイトル＋ドメインのコンパクトカードになる。
	renderHTML({ node }) {
		const url: string = node.attrs.url ?? '';
		const title: string = node.attrs.title ?? '';
		const domain = getBookmarkDomain(url);
		const label = title || domain || url;

		return [
			'a',
			{
				class: 'md-bookmark-card md-bookmark-card--compact',
				href: url,
				target: '_blank',
				rel: 'noopener noreferrer',
				'data-bookmark-card': 'true',
				'data-url': url,
				'data-title': title || null
			},
			[
				'span',
				{ class: 'md-bookmark-card__badge', 'aria-hidden': 'true' },
				(domain || '?').slice(0, 1).toUpperCase()
			],
			[
				'span',
				{ class: 'md-bookmark-card__body' },
				['span', { class: 'md-bookmark-card__site' }, domain],
				['span', { class: 'md-bookmark-card__title' }, label]
			]
		];
	},

	addNodeView() {
		return ({ node }) => {
			const dom = document.createElement('div');
			dom.className = 'bookmark-card-node';
			dom.setAttribute('data-bookmark-card', 'true');
			dom.setAttribute('contenteditable', 'false');

			let url: string = node.attrs.url ?? '';
			let title: string = node.attrs.title ?? '';
			let disposed = false;

			const paint = (data: BookmarkCardData) => {
				const html = renderBookmarkCardHtml(data);
				// URLが壊れている場合はカードにせず、素のテキストにしておく（本文は壊さない）
				dom.innerHTML =
					html || `<span class="md-bookmark-card__fallback">${escapeText(url)}</span>`;
			};

			const paintFromCache = () => {
				const data: BookmarkCardData = {
					url,
					title: title || null,
					description: null,
					imageUrl: null,
					siteName: getBookmarkDomain(url) || null
				};
				const cached = peekLinkPreview(url);
				if (cached) {
					paint({
						url,
						title: title || cached.title,
						description: cached.description,
						imageUrl: cached.imageUrl,
						siteName: cached.siteName
					});
					return true;
				}
				paint(data);
				return false;
			};

			paintFromCache();

			// OGPの遅延取得（キャッシュ済みなら即返る）。失敗したらコンパクトカードのまま。
			void fetchLinkPreview(url).then((preview) => {
				if (disposed || !preview) return;
				paint({
					url,
					title: title || preview.title,
					description: preview.description,
					imageUrl: preview.imageUrl,
					siteName: preview.siteName
				});
			});

			// クリックで新しいタブ（編集中に本文へフォーカスを移さない）
			dom.addEventListener('click', (event) => {
				const target = event.target as HTMLElement | null;
				if (!target?.closest('a')) return;
				event.preventDefault();
				event.stopPropagation();
				if (isBookmarkableUrl(url)) {
					window.open(url, '_blank', 'noopener,noreferrer');
				}
			});

			return {
				dom,
				// ノードの属性が変わったら（タイトル取得後など）描き直す
				update: (updated) => {
					if (updated.type.name !== 'bookmark') return false;
					const nextUrl: string = updated.attrs.url ?? '';
					const nextTitle: string = updated.attrs.title ?? '';
					if (nextUrl === url && nextTitle === title) return true;
					url = nextUrl;
					title = nextTitle;
					dom.setAttribute('data-url', url);
					if (paintFromCache()) return true;
					void fetchLinkPreview(url).then((preview) => {
						if (disposed || !preview) return;
						paint({
							url,
							title: title || preview.title,
							description: preview.description,
							imageUrl: preview.imageUrl,
							siteName: preview.siteName
						});
					});
					return true;
				},
				destroy: () => {
					disposed = true;
				}
			};
		};
	},

	// 保存するMarkdownは普通のリンク（専用記法を増やさない）
	renderMarkdown(node) {
		return toBookmarkMarkdown(node.attrs?.url ?? '', node.attrs?.title ?? '');
	}
});

/** フォールバック表示用のエスケープ */
function escapeText(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}
