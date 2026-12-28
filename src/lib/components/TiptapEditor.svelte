<script lang="ts">
	import { onMount, onDestroy, tick } from 'svelte';
	import { Editor, type Extensions } from '@tiptap/core';
	import StarterKit from '@tiptap/starter-kit';
	import Placeholder from '@tiptap/extension-placeholder';
	import Link from '@tiptap/extension-link';
	import Image from '@tiptap/extension-image';
	import { Table } from '@tiptap/extension-table';
	import { TableRow } from '@tiptap/extension-table-row';
	import { TableCell } from '@tiptap/extension-table-cell';
	import { TableHeader } from '@tiptap/extension-table-header';
	import TaskItem from '@tiptap/extension-task-item';
	import TaskList from '@tiptap/extension-task-list';
	import { createLowlight, all } from 'lowlight';
	import { CodeBlockWithLanguage } from './extensions/CodeBlockWithLanguage';
	import { WikiLinkMark } from './extensions/WikiLinkMark';
	import { NoteEmbedNode } from './extensions/NoteEmbedNode';
	import { YoutubeNode, isYoutubeUrl } from './extensions/YoutubeNode';
	import { BookmarkNode } from './extensions/BookmarkNode';
	import { RawMarkdownBlock, RawMarkdownInline } from './extensions/RawMarkdownNodes';
	import { Mathematics } from '@tiptap/extension-mathematics';
	import { MathInputRules } from './extensions/MathInputRules';
	import { AutoJoinList } from './extensions/AutoJoinList';
	import { Markdown } from '@tiptap/markdown';
	import {
		applyMarkdownEscapePolicy,
		maskLossyMarkdown,
		normalizeMarkdown,
		postProcessMarkdown
	} from '$lib/utils/markdown-roundtrip';
	import type { Node as PMNode } from '@tiptap/pm/model';
	import { TextSelection } from '@tiptap/pm/state';
	import DragHandle from '@tiptap/extension-drag-handle';
	import { goto } from '$app/navigation';
	import { toAvifOrOriginal } from '$lib/utils/image-convert';
	import { fetchLinkTitle } from '$lib/utils/link-title';
	import { fetchLinkPreview } from '$lib/utils/link-preview';
	import {
		insertBookmarkCardAtBlock,
		insertBookmarkCardAtSelection,
		normalizeBookmarkBlocks,
		normalizeBookmarkUrl,
		replaceBlockWithBookmarkCard,
		setBookmarkTitle
	} from '$lib/utils/bookmark-block';
	import {
		activeTableInfo,
		deleteTableWithEmptyParagraph,
		insertTableAtBlock,
		isTableOperationDisabled,
		type TableOperationId
	} from '$lib/utils/table-block';
	import { insertBlockAfter, insertImageAtBlock, topLevelBlockPos } from '$lib/utils/block-insert';
	import { handleBlockMoveKeyDown } from '$lib/utils/block-move';
	import { createBlockHandleElement } from '$lib/utils/block-handle';
	import {
		computeSuggestionPosition,
		suggestionContainerOrigin
	} from '$lib/utils/suggest-position';
	import {
		SLASH_COMMANDS,
		filterSlashCommands,
		matchSlashQuery,
		type SlashCommand,
		type SlashCommandId
	} from '$lib/utils/slash-command';
	import { matchNoteLinkTrigger } from '$lib/utils/note-link-trigger';
	import { syncEditorEditable } from '$lib/utils/editor-editable-sync';
	import {
		canIndentListItem,
		canOutdentListItem,
		handleListIndentKeyDown,
		indentListItem,
		listItemType,
		outdentListItem
	} from '$lib/utils/list-indent';
	import { t } from '$lib/i18n/t.svelte';

	const lowlight = createLowlight(all);

	type Props = {
		content?: string;
		/** 編集の正本（TiptapのドキュメントJSON文字列）。あればMarkdownより優先して読み込む */
		doc?: string | null;
		editable?: boolean;
		placeholder?: string;
		showBlockHandle?: boolean;
		/** エディタ本体の最小高さ（Tailwindのクラス名） */
		minHeightClass?: string;
		/** 枠線・影を付けずページの背景に馴染ませる（ノート詳細用） */
		flat?: boolean;
		/** マウント後に末尾へフォーカスする（遅延読み込みからの差し替え用） */
		autofocus?: boolean;
		/** Ctrl/Cmd+Enter で呼ばれる（クイックキャプチャ・返信の保存） */
		onsubmit?: () => void;
		onchange?: (event: { markdown: string; html: string; doc: string }) => void;
	};

	/** 切り出し時点の選択範囲。作成が成功するまで本文は変更しない */
	type ExtractSnapshot = { from: number; to: number; text: string; markdown: string };

	let {
		content = '',
		doc = null,
		editable = true,
		placeholder,
		showBlockHandle = true,
		minHeightClass = 'min-h-[200px]',
		flat = false,
		autofocus = false,
		onsubmit,
		onchange
	}: Props = $props();

	// Yjs/CollaborationはHocuspocusサーバー未設置のため無効化（2026-08-17）。
	// 共同編集を有効化する場合は、サーバー設置後にCollaboration拡張とYjs初期化を復活させること。
	// ※Collaboration有効時はYjsドキュメントが空のままProseMirrorを巻き戻す問題を確認済み

	let element: HTMLElement;
	let editor: Editor | null = $state(null);
	let lastSyncedMarkdown = $state('');

	// 画像アップロード関連
	let isUploading = $state(false);
	let fileInputEl = $state<HTMLInputElement>();

	// ノートコンパイザ（選択範囲を切り出して新規ノート化 → 元の位置に埋め込み）
	let showExtractDialog = $state(false);
	let extractTitle = $state('');
	let extractPreview = $state('');
	let extractError = $state('');
	let extracting = $state(false);
	let extractInputEl = $state<HTMLInputElement>();
	let extractSnapshot = $state<ExtractSnapshot | null>(null);
	let toastMessage = $state('');
	let toastKind = $state<'success' | 'error'>('success');
	let toastTimer: ReturnType<typeof setTimeout>;

	// --- 数式（インライン/ブロック）のTeX編集ダイアログ ---
	type MathNodeKind = 'inline' | 'block';
	let mathEdit = $state<{ kind: MathNodeKind; pos: number } | null>(null);
	let mathEditLatex = $state('');
	let mathEditInputEl = $state<HTMLTextAreaElement>();

	function openMathEdit(
		kind: MathNodeKind,
		node: { attrs?: Record<string, unknown> },
		pos: number
	) {
		if (!editable) return;
		mathEditLatex = String(node.attrs?.latex ?? '');
		mathEdit = { kind, pos };
		void tick().then(() => {
			mathEditInputEl?.focus();
			mathEditInputEl?.select();
		});
	}

	function closeMathEdit() {
		mathEdit = null;
		editor?.view.focus();
	}

	/** クリックした数式ノードのTeXを更新する（位置がずれていたら何もしない） */
	function confirmMathEdit() {
		const ed = editor;
		const current = mathEdit;
		if (!ed || !current) return;
		const latex = mathEditLatex.trim();
		if (!latex) return;
		const node = ed.state.doc.nodeAt(current.pos);
		const expectedType = current.kind === 'inline' ? 'inlineMath' : 'blockMath';
		if (!node || node.type.name !== expectedType) {
			mathEdit = null;
			return;
		}
		if (current.kind === 'inline') {
			ed.chain().focus().updateInlineMath({ latex, pos: current.pos }).run();
		} else {
			ed.chain().focus().updateBlockMath({ latex, pos: current.pos }).run();
		}
		mathEdit = null;
	}

	// 貼り付けたURLの横に出す「ブックマークカードにする」チップ
	let bookmarkChip = $state<{
		x: number;
		y: number;
		url: string;
		title: string;
		from: number;
		to: number;
	} | null>(null);
	let bookmarkChipShownAt = 0;
	let bookmarkChipTimer: ReturnType<typeof setTimeout>;

	/** 保存・比較に使う形（読み込み時の正規化＋保存時の後処理） */
	function toStoredMarkdown(markdown: string) {
		return postProcessMarkdown(normalizeMarkdown(markdown));
	}

	/** content_doc（JSON文字列）を読む。壊れていたら null（Markdownへフォールバック） */
	function parseContentDoc(raw?: string | null): Record<string, unknown> | null {
		if (!raw) return null;
		try {
			const parsed = JSON.parse(raw) as unknown;
			return parsed && typeof parsed === 'object' && 'type' in parsed
				? (parsed as Record<string, unknown>)
				: null;
		} catch {
			return null;
		}
	}

	/**
	 * Markdown由来の「URLだけの段落」をYouTube埋め込みノードに置き換える。
	 * 保存形式はURL文字列のままなので他ツールとも相互運用できる。
	 */
	function normalizeYoutubeBlocks(ed: Editor) {
		const { state } = ed;
		const targets: { pos: number; size: number; src: string }[] = [];
		state.doc.descendants((node, pos) => {
			if (node.type.name !== 'paragraph' || node.childCount !== 1) return;
			const child = node.firstChild;
			if (!child?.isText) return;
			const text = (child.text || '').trim();
			if (isYoutubeUrl(text)) targets.push({ pos, size: node.nodeSize, src: text });
		});
		if (targets.length === 0) return;

		const tr = state.tr;
		for (const t of targets.reverse()) {
			tr.replaceWith(t.pos, t.pos + t.size, state.schema.nodes.youtube.create({ src: t.src }));
		}
		tr.setMeta('addToHistory', false);
		// addToHistory:false は onUpdate を止めない。読み込み時の変換で保存を走らせないため preventUpdate を付ける
		tr.setMeta('preventUpdate', true);
		ed.view.dispatch(tr);
	}

	// --- 画像アップロード処理 ---
	async function uploadImageFile(file: File): Promise<string | null> {
		if (isUploading) return null;
		if (!file.type.startsWith('image/')) return null;
		if (file.size > 10 * 1024 * 1024) {
			alert(t('editor.image.tooLarge'));
			return null;
		}

		isUploading = true;

		try {
			// JPEG/PNG/WebPはブラウザ側でAVIFに変換してから送る（失敗時は元ファイル）
			const uploadFile = await toAvifOrOriginal(file);
			if (uploadFile.size > 10 * 1024 * 1024) {
				alert(t('editor.image.tooLarge'));
				return null;
			}

			const formData = new FormData();
			formData.append('file', uploadFile);

			// XMLHttpRequest でプログレス表示
			const url = await new Promise<string>((resolve, reject) => {
				const xhr = new XMLHttpRequest();
				xhr.open('POST', '/api/attachments');
				xhr.onload = () => {
					if (xhr.status === 201) {
						const data = JSON.parse(xhr.responseText);
						resolve(data.url);
					} else {
						// 413（容量上限）等はサーバーの message をそのまま見せる
						let message = t('editor.image.uploadFailed');
						try {
							const data = JSON.parse(xhr.responseText) as { message?: string };
							if (data?.message) message = data.message;
						} catch {
							// JSONでないレスポンスは既定メッセージのまま
						}
						reject(new Error(message));
					}
				};
				xhr.onerror = () => reject(new Error(t('editor.image.networkError')));
				xhr.send(formData);
			});

			return url;
		} catch (err) {
			console.error('Image upload error:', err);
			showToast(err instanceof Error ? err.message : t('editor.image.uploadFailed'), 'error');
			return null;
		} finally {
			isUploading = false;
		}
	}

	async function insertImageFromFile(file: File) {
		// ＋メニューから開いた場合は「そのブロックの直後」に入れる（ペースト・ドロップは選択位置）
		const targetPos = pendingImageInsertPos;
		pendingImageInsertPos = null;
		const url = await uploadImageFile(file);
		if (url && editor) {
			if (targetPos !== null && insertImageAtBlock(editor, targetPos, url, file.name)) return;
			editor.chain().focus().setImage({ src: url, alt: file.name }).run();
		}
	}

	function handleImageButtonClick() {
		fileInputEl?.click();
	}

	// ソフトウェアキーボードに覆われている高さ（visualViewportが縮んだ分）。
	// resizes-content が効かない環境でも、下部固定のツールバーをキーボードの上に出すための保険
	let keyboardInset = $state(0);

	$effect(() => {
		if (typeof window === 'undefined') return;
		const vv = window.visualViewport;
		if (!vv) return;
		const update = () => {
			keyboardInset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
		};
		update();
		vv.addEventListener('resize', update);
		vv.addEventListener('scroll', update);
		return () => {
			vv.removeEventListener('resize', update);
			vv.removeEventListener('scroll', update);
		};
	});

	// --- 選択バブルツールバー ---

	/** タッチ端末か（pointer: coarse）。タッチ端末では編集画面で常時表示の下部バーにする */
	function isTouchPointer() {
		return typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
	}

	/** 選択範囲（テキスト）が空でないか。リンク・切り出しは選択が必要 */
	function hasTextSelection(ed: Editor | null) {
		if (!ed) return false;
		const sel = ed.state.selection;
		return sel instanceof TextSelection && !sel.empty;
	}

	function syncSelectionToolbar(ed: Editor) {
		selectionTick++;
		if (!editable || !ed.isEditable) {
			selectionToolbar = null;
			return;
		}
		// タッチ端末（Android等）は OS の選択メニューが選択範囲の上に出るため、
		// 自前ツールバーは画面下部に固定し、編集画面では常時表示する（選択の有無に依らない）
		if (isTouchPointer()) {
			selectionToolbar = { top: 0, left: 0, docked: true };
			return;
		}
		const selection = ed.state.selection;
		const { from, to, empty } = selection;
		// 表のセル選択・ノード選択では出さない（テキストの範囲選択の時だけ）
		if (!(selection instanceof TextSelection) || empty) {
			selectionToolbar = null;
			return;
		}
		if (ed.state.doc.textBetween(from, to, ' ').trim().length === 0) {
			selectionToolbar = null;
			return;
		}
		let startCoords: { top: number; left: number };
		let endCoords: { top: number; right: number };
		try {
			startCoords = ed.view.coordsAtPos(from);
			endCoords = ed.view.coordsAtPos(to);
		} catch {
			selectionToolbar = null;
			return;
		}
		const toolbarHeight = 36;
		const toolbarWidth = 320;
		const top = Math.min(startCoords.top, endCoords.top) - toolbarHeight - 8;
		const center = (startCoords.left + endCoords.right) / 2;
		selectionToolbar = {
			top: Math.max(8, top),
			left: Math.max(8, Math.min(center - toolbarWidth / 2, window.innerWidth - toolbarWidth - 8)),
			docked: false
		};
	}

	/** 箇条書き・番号付き・チェックリストのインデント操作 */
	function indentList(dir: 'in' | 'out') {
		const ed = editor;
		if (!ed) return;
		const type = listItemType(ed);
		if (!type) return;
		if (dir === 'in') indentListItem(ed, type);
		else outdentListItem(ed, type);
	}

	function runInline(format: 'bold' | 'italic' | 'strike' | 'code') {
		const ed = editor;
		if (!ed) return;
		if (format === 'bold') ed.chain().focus().toggleBold().run();
		else if (format === 'italic') ed.chain().focus().toggleItalic().run();
		else if (format === 'strike') ed.chain().focus().toggleStrike().run();
		else ed.chain().focus().toggleCode().run();
	}

	// --- リンク編集ポップオーバー（Notion風） ---

	/** pos を含むマーク（link / wikiLink）の連続範囲を返す。無ければ null */
	function findMarkRangeAt(ed: Editor, pos: number, markName: 'link' | 'wikiLink') {
		const markType = ed.schema.marks[markName];
		if (!markType) return null;
		const { doc } = ed.state;
		if (pos < 0 || pos > doc.content.size) return null;
		const resolved = doc.resolve(pos);
		let depth = resolved.depth;
		while (depth > 0 && !resolved.node(depth).isTextblock) depth -= 1;
		if (depth === 0) return null;
		const block = resolved.node(depth);
		const contentStart = resolved.before(depth) + 1;
		const runs: { from: number; to: number }[] = [];
		let runFrom: number | null = null;
		let runTo = 0;
		block.descendants((node, offset) => {
			if (node.isText && markType.isInSet(node.marks)) {
				const absFrom = contentStart + offset;
				const absTo = absFrom + (node.text?.length ?? 0);
				if (runFrom === null) runFrom = absFrom;
				runTo = absTo;
			} else if (runFrom !== null) {
				runs.push({ from: runFrom, to: runTo });
				runFrom = null;
			}
			return true;
		});
		if (runFrom !== null) runs.push({ from: runFrom, to: runTo });
		return runs.find((r) => pos >= r.from && pos <= r.to) ?? null;
	}

	function clampPopoverPosition(rect: DOMRect) {
		const width = 340;
		const height = 120;
		return {
			top: Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - height)),
			left: Math.max(8, Math.min(rect.left, window.innerWidth - width))
		};
	}

	/** クリックしたリンク要素のポップオーバーを開く（link / wikiLink 両対応） */
	function openLinkPopoverFromElement(el: Element, pos: number) {
		const ed = editor;
		if (!ed || !editable) return;
		const isWiki = el.matches('a[data-wiki-link="true"]');
		const markName = isWiki ? 'wikiLink' : 'link';
		const range =
			findMarkRangeAt(ed, pos, markName) ??
			findMarkRangeAt(ed, pos + 1, markName) ??
			findMarkRangeAt(ed, pos - 1, markName);
		if (!range) return;
		const { top, left } = clampPopoverPosition(el.getBoundingClientRect());
		linkPopover = {
			kind: isWiki ? 'wiki' : 'link',
			from: range.from,
			to: range.to,
			top,
			left
		};
		linkValue = isWiki ? (el.textContent ?? '') : (el.getAttribute('href') ?? '');
		selectionToolbar = null;
		void tick().then(() => {
			linkInputEl?.focus();
			linkInputEl?.select();
		});
	}

	/** 選択範囲にかかっているリンクを調べてポップオーバーを開く（ツールバーの「リンク」ボタン） */
	function openLinkPopoverForSelection() {
		const ed = editor;
		if (!ed || !editable) return;
		const { from, to } = ed.state.selection;
		if (from === to) return;
		const wikiRange = findMarkRangeAt(ed, from, 'wikiLink');
		const linkRange = findMarkRangeAt(ed, from, 'link');
		const bar = selectionToolbar;
		const kind: LinkPopoverKind = wikiRange ? 'wiki' : linkRange ? 'link' : 'new';
		linkPopover = {
			kind,
			from: wikiRange?.from ?? linkRange?.from ?? from,
			to: wikiRange?.to ?? linkRange?.to ?? to,
			top: Math.max(8, (bar?.top ?? 80) + 44),
			left: bar?.left ?? 80
		};
		if (kind === 'wiki') {
			linkValue = ed.state.doc.textBetween(linkPopover.from, linkPopover.to, '');
		} else if (kind === 'link') {
			linkValue = String(ed.getAttributes('link').href ?? '');
		} else {
			linkValue = '';
		}
		selectionToolbar = null;
		void tick().then(() => {
			linkInputEl?.focus();
			linkInputEl?.select();
		});
	}

	function closeLinkPopover(focusEditor = false) {
		linkPopover = null;
		if (focusEditor) editor?.view.focus();
	}

	function normalizeHref(raw: string) {
		const value = raw.trim();
		if (!value) return '';
		if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return value;
		return `https://${value}`;
	}

	function applyLinkPopover() {
		const ed = editor;
		const pop = linkPopover;
		if (!ed || !pop) return;
		const value = linkValue.trim();
		if (!value) {
			closeLinkPopover(true);
			return;
		}
		const { state } = ed;
		if (pop.to > state.doc.content.size) {
			closeLinkPopover();
			return;
		}
		if (pop.kind === 'wiki') {
			// wikiLink は「マークしたテキスト＝リンク先のタイトル」。タイトルを書き換える
			const mark = state.schema.marks.wikiLink?.create();
			if (!mark) {
				closeLinkPopover();
				return;
			}
			const tr = state.tr.replaceWith(pop.from, pop.to, state.schema.text(value, [mark]));
			ed.view.dispatch(tr);
			ed.view.focus();
			closeLinkPopover();
			return;
		}
		const href = normalizeHref(value);
		ed.chain().focus().setTextSelection({ from: pop.from, to: pop.to }).setLink({ href }).run();
		closeLinkPopover();
	}

	function removeLinkFromPopover() {
		const ed = editor;
		const pop = linkPopover;
		if (!ed || !pop) return;
		if (pop.kind === 'new') {
			closeLinkPopover(true);
			return;
		}
		const { state } = ed;
		if (pop.to > state.doc.content.size) {
			closeLinkPopover();
			return;
		}
		if (pop.kind === 'wiki') {
			ed.chain()
				.focus()
				.setTextSelection({ from: pop.from, to: pop.to })
				.unsetMark('wikiLink')
				.run();
		} else {
			ed.chain()
				.focus()
				.setTextSelection({ from: pop.from, to: pop.to })
				.extendMarkRange('link')
				.unsetLink()
				.run();
		}
		closeLinkPopover();
	}

	function openLinkFromPopover() {
		const pop = linkPopover;
		if (!pop) return;
		if (pop.kind === 'wiki') {
			openNoteByTitle(linkValue.trim());
			closeLinkPopover();
			return;
		}
		if (pop.kind === 'link') {
			const href = normalizeHref(linkValue);
			if (/^https?:\/\//i.test(href)) window.open(href, '_blank', 'noopener,noreferrer');
		}
	}

	/** ノートタイトルからノートを開く（wikiLinkのCtrl+クリック・ポップオーバーの「開く」で共用） */
	function openNoteByTitle(title: string) {
		if (!title) return;
		fetch(`/api/notes/embed?title=${encodeURIComponent(title)}`)
			.then((res) => {
				if (res.ok) return res.json() as Promise<{ id?: string }>;
				throw new Error('Not found');
			})
			.then((data) => {
				if (data && data.id) goto(`/home/note/${data.id}`);
			})
			.catch(() => showToast(t('editor.link.notFound'), 'error'));
	}

	// ポップオーバー外のクリックで閉じる
	$effect(() => {
		if (!linkPopover || typeof window === 'undefined') return;
		const handler = (e: MouseEvent) => {
			const target = e.target as HTMLElement | null;
			if (target?.closest('.link-popover')) return;
			closeLinkPopover();
		};
		document.addEventListener('mousedown', handler);
		return () => document.removeEventListener('mousedown', handler);
	});

	// --- スラッシュコマンド（/ でブロック挿入メニュー） ---

	function syncSlashMenu(ed: Editor) {
		if (!editable || !ed.isEditable) {
			slashMenu = null;
			return;
		}
		const { state } = ed;
		const { from, empty } = state.selection;
		if (!empty) {
			slashMenu = null;
			return;
		}
		const resolved = state.doc.resolve(from);
		const parent = resolved.parent;
		if (!parent.isTextblock || parent.type.name === 'codeBlock') {
			slashMenu = null;
			return;
		}
		// ブロックの末尾にカーソルがあり、ブロックが「/」で始まり空白を含まない時だけ
		if (resolved.parentOffset !== parent.content.size) {
			slashMenu = null;
			return;
		}
		const query = matchSlashQuery(parent.textBetween(0, resolved.parentOffset, '\n'));
		if (query === null) {
			slashMenu = null;
			return;
		}
		const items = filterSlashCommands(query);
		if (items.length === 0) {
			slashMenu = null;
			return;
		}
		let coords: { bottom: number; left: number };
		try {
			coords = ed.view.coordsAtPos(from);
		} catch {
			slashMenu = null;
			return;
		}
		const width = 260;
		slashMenu = {
			query,
			items,
			index:
				slashMenu && slashMenu.query === query ? Math.min(slashMenu.index, items.length - 1) : 0,
			top: Math.max(8, Math.min(coords.bottom + 6, window.innerHeight - 320)),
			left: Math.max(8, Math.min(coords.left, window.innerWidth - width - 8))
		};
	}

	function selectSlashCommand(item: SlashCommand) {
		const ed = editor;
		if (!ed || !slashMenu) return;
		const { state } = ed;
		const resolved = state.selection.$from;
		const depth = resolved.depth;
		const blockPos = resolved.before(depth);
		const blockStart = resolved.start(depth);
		const cursor = state.selection.from;
		slashMenu = null;

		// 「/クエリ」を消してから実行する
		ed.chain().focus().deleteRange({ from: blockStart, to: cursor }).run();
		runBlockCommand(item.id, blockPos, 'convert');
	}

	/**
	 * スラッシュメニュー・ブロックハンドルの種類変更メニュー・＋ボタンの挿入メニューで
	 * 共通のコマンド実行。mode='convert' はそのブロックを変換、mode='insert' は直後に挿入する。
	 */
	function runBlockCommand(id: SlashCommandId, blockPos: number, mode: 'convert' | 'insert') {
		const ed = editor;
		if (!ed) return;
		if (id === 'image') {
			pendingImageInsertPos = blockPos;
			handleImageButtonClick();
			return;
		}
		if (id === 'bookmark') {
			openBookmarkInput(blockPos);
			return;
		}
		if (id === 'table') {
			insertTableAtBlock(ed, blockPos);
			return;
		}
		if (id === 'divider') {
			insertBlockAfter(ed, blockPos, 'divider');
			return;
		}
		if (mode === 'convert') {
			applyConvertCommand(ed, blockPos, id);
			return;
		}
		insertBlockAfter(ed, blockPos, id);
	}

	// 選択範囲が動いた／変わったらツールバーを追従させる
	$effect(() => {
		if (!selectionToolbar || typeof window === 'undefined') return;
		const hide = () => (selectionToolbar = null);
		window.addEventListener('scroll', hide, true);
		window.addEventListener('resize', hide);
		return () => {
			window.removeEventListener('scroll', hide, true);
			window.removeEventListener('resize', hide);
		};
	});

	// --- 表の操作バー（カーソルが表のセル内にあるときだけ表示） ---
	let selectionToolbar = $state<{ top: number; left: number; docked: boolean } | null>(null);
	/** ツールバーのボタン状態を再評価するためのカウンタ（エディタは$stateではないので明示的に依存を作る） */
	let selectionTick = $state(0);
	const toolbarState = $derived.by(() => {
		void selectionTick;
		const ed = editor;
		if (!ed) {
			return {
				bold: false,
				italic: false,
				strike: false,
				code: false,
				link: false,
				hasSelection: false,
				canIndent: false,
				canOutdent: false
			};
		}
		const type = listItemType(ed);
		return {
			bold: ed.isActive('bold'),
			italic: ed.isActive('italic'),
			strike: ed.isActive('strike'),
			code: ed.isActive('code'),
			link: ed.isActive('link'),
			hasSelection: hasTextSelection(ed),
			canIndent: type ? canIndentListItem(ed, type) : false,
			canOutdent: type ? canOutdentListItem(ed, type) : false
		};
	});
	let slashMenu = $state<{
		query: string;
		items: SlashCommand[];
		index: number;
		top: number;
		left: number;
	} | null>(null);
	type LinkPopoverKind = 'link' | 'wiki' | 'new';
	let linkPopover = $state<{
		kind: LinkPopoverKind;
		from: number;
		to: number;
		top: number;
		left: number;
	} | null>(null);
	let linkValue = $state('');
	let linkInputEl = $state<HTMLInputElement>();

	type TableOp = {
		id: TableOperationId;
		label: string;
		labelKey: string;
		paths: string[];
		divider?: boolean;
	};

	type TableBarState = { top: number; left: number; rows: number; cols: number };

	// Heroiconsの線画（stroke）を基準にした24x24のパス。表の帯＋矢印で追加系、帯＋×で削除系。
	const tableOps: TableOp[] = [
		{
			id: 'addRowBefore',
			label: '行を上に追加',
			labelKey: 'editor.table.addRowBefore',
			paths: ['M3.75 3.75h16.5', 'M12 20.25V9.75', 'M8.25 13.5 12 9.75l3.75 3.75']
		},
		{
			id: 'addRowAfter',
			label: '行を下に追加',
			labelKey: 'editor.table.addRowAfter',
			paths: ['M3.75 20.25h16.5', 'M12 3.75v10.5', 'M8.25 10.5 12 14.25l3.75-3.75']
		},
		{
			id: 'addColumnBefore',
			label: '列を左に追加',
			labelKey: 'editor.table.addColumnBefore',
			paths: ['M3.75 3.75v16.5', 'M20.25 12H9.75', 'M13.5 8.25 9.75 12l3.75 3.75']
		},
		{
			id: 'addColumnAfter',
			label: '列を右に追加',
			labelKey: 'editor.table.addColumnAfter',
			paths: ['M20.25 3.75v16.5', 'M3.75 12h10.5', 'M10.5 8.25 14.25 12l-3.75 3.75']
		},
		{
			id: 'deleteRow',
			label: '行を削除',
			labelKey: 'editor.table.deleteRow',
			paths: ['M4.5 8.25h15v7.5h-15z', 'M9.75 10.75l4.5 4.5', 'M14.25 10.75l-4.5 4.5'],
			divider: true
		},
		{
			id: 'deleteColumn',
			label: '列を削除',
			labelKey: 'editor.table.deleteColumn',
			paths: ['M8.25 4.5h7.5v15h-7.5z', 'M10.2 10.2l3.6 3.6', 'M13.8 10.2l-3.6 3.6']
		},
		{
			id: 'deleteTable',
			label: '表を削除',
			labelKey: 'editor.table.deleteTable',
			paths: [
				'M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0'
			]
		}
	];

	const TABLE_BAR_WIDTH = 244;
	const TABLE_BAR_HEIGHT = 32;

	let tableBar = $state<TableBarState | null>(null);

	/** カーソル位置に対応するDOM上のtable要素を返す */
	function tableElementAt(ed: Editor, pos: number): HTMLElement | null {
		const at = ed.view.domAtPos(pos);
		const node: Node | null = at.node;
		const el =
			node && node.nodeType === Node.TEXT_NODE
				? (node.parentElement as HTMLElement | null)
				: (node as HTMLElement | null);
		return el?.closest('table') ?? null;
	}

	/** 表の中にカーソルがあるときだけ操作バーの位置と行列数を更新する */
	function syncTableBar(ed: Editor) {
		if (!editable || typeof window === 'undefined') {
			tableBar = null;
			return;
		}
		const info = activeTableInfo(ed);
		if (!info) {
			tableBar = null;
			return;
		}
		const el = tableElementAt(ed, ed.state.selection.from);
		if (!el) {
			tableBar = null;
			return;
		}
		const rect = el.getBoundingClientRect();
		const above = rect.top - TABLE_BAR_HEIGHT - 6;
		const below = rect.bottom + 6;
		const top =
			above >= 4 ? above : Math.max(4, Math.min(below, window.innerHeight - TABLE_BAR_HEIGHT - 4));
		const maxLeft = Math.max(8, window.innerWidth - TABLE_BAR_WIDTH - 8);
		tableBar = {
			top,
			left: Math.max(8, Math.min(rect.left, maxLeft)),
			rows: info.rows,
			cols: info.cols
		};
	}

	function runTableOp(id: TableOperationId) {
		if (!editor || !editable) return;
		if (id === 'deleteTable') {
			// 表を消しても空の段落が残るようにする（本文が空にならない）
			deleteTableWithEmptyParagraph(editor);
			syncTableBar(editor);
			return;
		}
		const chain = editor.chain().focus();
		switch (id) {
			case 'addRowBefore':
				chain.addRowBefore().run();
				break;
			case 'addRowAfter':
				chain.addRowAfter().run();
				break;
			case 'addColumnBefore':
				chain.addColumnBefore().run();
				break;
			case 'addColumnAfter':
				chain.addColumnAfter().run();
				break;
			case 'deleteRow':
				chain.deleteRow().run();
				break;
			case 'deleteColumn':
				chain.deleteColumn().run();
				break;
		}
		syncTableBar(editor);
	}

	// スクロール・リサイズでバーが表からずれないように追従させる
	$effect(() => {
		if (!tableBar || typeof window === 'undefined') return;
		const reposition = () => {
			if (editor) syncTableBar(editor);
		};
		window.addEventListener('scroll', reposition, true);
		window.addEventListener('resize', reposition);
		return () => {
			window.removeEventListener('scroll', reposition, true);
			window.removeEventListener('resize', reposition);
		};
	});

	async function handleFileInputChange(e: Event) {
		const input = e.target as HTMLInputElement;
		const file = input.files?.[0];
		if (file) {
			await insertImageFromFile(file);
		} else {
			// キャンセル時は挿入先を残さない（次のペースト等が別の場所に入らないように）
			pendingImageInsertPos = null;
		}
		input.value = ''; // リセット
	}

	// --- Notion風ブロックハンドル（＋ボタン + 6点ドラッグハンドル） ---
	let showBlockMenu = $state(false);
	let blockMenuPos = $state({ top: 0, left: 0 });
	// ＋ボタンから開く挿入メニュー
	let showInsertMenu = $state(false);
	let insertMenuPos = $state({ top: 0, left: 0 });
	let insertMenuTargetPos = $state<number | null>(null);
	let pendingImageInsertPos = $state<number | null>(null);
	// ブックマークのURL入力ポップオーバー
	let bookmarkInput = $state<{ top: number; left: number; pos: number } | null>(null);
	let bookmarkInputValue = $state('');
	let bookmarkInputEl = $state<HTMLInputElement>();
	let activeBlockPos = $state<number | null>(null);
	// ハンドルが指しているノードの入れ子の深さ（0=最上位のブロック、1以上=リスト項目など）
	let activeBlockDepth = 0;
	// 生成したハンドル本体（onNodeChange でリスト項目かどうかの属性を切り替える）
	let blockHandleEl: HTMLElement | null = null;

	const blockTypes = [
		{ id: 'paragraph', label: 'テキスト', labelKey: 'editor.slash.paragraph' },
		{ id: 'h1', label: '見出し1', labelKey: 'editor.slash.h1' },
		{ id: 'h2', label: '見出し2', labelKey: 'editor.slash.h2' },
		{ id: 'h3', label: '見出し3', labelKey: 'editor.slash.h3' },
		{ id: 'bulletList', label: '箇条書き', labelKey: 'editor.slash.bulletList' },
		{ id: 'orderedList', label: '番号付きリスト', labelKey: 'editor.slash.orderedList' },
		{ id: 'taskList', label: 'チェックリスト', labelKey: 'editor.slash.taskList' },
		{ id: 'blockquote', label: '引用', labelKey: 'editor.slash.blockquote' },
		{ id: 'codeBlock', label: 'コード', labelKey: 'editor.slash.codeBlock' },
		{ id: 'table', label: '表', labelKey: 'editor.slash.table' }
	];

	function openBlockMenu(handleEl: HTMLElement) {
		const rect = handleEl.getBoundingClientRect();
		blockMenuPos = { top: rect.bottom + 6, left: Math.max(8, rect.left - 150) };
		showInsertMenu = false;
		insertMenuTargetPos = null;
		showBlockMenu = true;
	}

	function openInsertMenu(handleEl: HTMLElement) {
		const ed = editor;
		if (!ed || activeBlockPos === null) return;
		const rect = handleEl.getBoundingClientRect();
		const width = 240;
		// 入れ子のブロックを渡されたら最上位ブロックの直後に入れる（スキーマ違反を防ぐ）
		insertMenuTargetPos = topLevelBlockPos(ed.state.doc, activeBlockPos);
		insertMenuPos = {
			top: Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - 420)),
			left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))
		};
		showBlockMenu = false;
		showInsertMenu = true;
	}

	function selectInsertCommand(item: SlashCommand) {
		const targetPos = insertMenuTargetPos;
		showInsertMenu = false;
		insertMenuTargetPos = null;
		if (targetPos === null) return;
		runBlockCommand(item.id, targetPos, 'insert');
	}

	function openBookmarkInput(pos: number) {
		const ed = editor;
		if (!ed) return;
		let top = 8;
		let left = 8;
		try {
			const inside = Math.min(pos + 1, Math.max(1, ed.state.doc.content.size));
			const coords = ed.view.coordsAtPos(inside);
			top = Math.max(8, Math.min(coords.bottom + 6, window.innerHeight - 48));
			left = Math.max(8, Math.min(coords.left, window.innerWidth - 320));
		} catch {
			// 位置が取れないときは左上に出す
		}
		bookmarkInputValue = '';
		bookmarkInput = { top, left, pos };
		showInsertMenu = false;
		insertMenuTargetPos = null;
		void tick().then(() => bookmarkInputEl?.focus());
	}

	function closeBookmarkInput(focusEditor = true) {
		bookmarkInput = null;
		bookmarkInputValue = '';
		if (focusEditor) editor?.commands.focus();
	}

	function applyBookmarkInput() {
		const ed = editor;
		const current = bookmarkInput;
		if (!ed || !current) return;
		const url = normalizeBookmarkUrl(bookmarkInputValue);
		if (!url) return;
		if (!insertBookmarkCardAtBlock(ed, current.pos, url)) return;
		closeBookmarkInput(false);
		// タイトルはOGP取得後に反映（既存のブックマークカードと同じ経路）
		void fetchLinkPreview(url).then((preview) => {
			if (!preview?.title || editor !== ed) return;
			setBookmarkTitle(ed, url, preview.title);
		});
	}

	function convertBlock(type: string) {
		if (!editor || activeBlockPos === null) return;
		const blockPos = activeBlockPos;
		showBlockMenu = false;
		runBlockCommand(type as SlashCommandId, blockPos, 'convert');
	}

	function applyConvertCommand(
		ed: Editor,
		blockPos: number,
		type: Exclude<SlashCommandId, 'image' | 'bookmark' | 'table' | 'divider'>
	) {
		const chain = ed.chain().focus().setNodeSelection(blockPos);
		switch (type) {
			case 'paragraph':
				chain.setParagraph().run();
				break;
			case 'h1':
				chain.setHeading({ level: 1 }).run();
				break;
			case 'h2':
				chain.setHeading({ level: 2 }).run();
				break;
			case 'h3':
				chain.setHeading({ level: 3 }).run();
				break;
			case 'bulletList':
				chain.toggleBulletList().run();
				break;
			case 'orderedList':
				chain.toggleOrderedList().run();
				break;
			case 'taskList':
				chain.toggleTaskList().run();
				break;
			case 'blockquote':
				chain.toggleBlockquote().run();
				break;
			case 'codeBlock':
				chain.toggleCodeBlock().run();
				break;
		}
	}

	// メニュー外クリックで閉じる
	$effect(() => {
		if ((!showBlockMenu && !showInsertMenu) || typeof window === 'undefined') return;
		const handler = (e: MouseEvent) => {
			const target = e.target as Element | null;
			if (showBlockMenu && !target?.closest('.block-menu')) showBlockMenu = false;
			const ownAddButton = blockHandleEl?.querySelector('.block-add-button') ?? null;
			const insideInsertUi =
				!!target?.closest('.block-insert-menu') ||
				(ownAddButton !== null && target?.closest('.block-add-button') === ownAddButton);
			if (showInsertMenu && !insideInsertUi) {
				showInsertMenu = false;
				insertMenuTargetPos = null;
			}
		};
		document.addEventListener('click', handler);
		return () => document.removeEventListener('click', handler);
	});

	// ブックマークURL入力の外側をクリックしたら閉じる
	$effect(() => {
		if (!bookmarkInput || typeof window === 'undefined') return;
		const handler = (e: MouseEvent) => {
			const target = e.target as Element | null;
			if (!target?.closest('.bookmark-url-popover')) closeBookmarkInput(false);
		};
		document.addEventListener('mousedown', handler);
		return () => document.removeEventListener('mousedown', handler);
	});

	// --- WikiLink サジェスト ---
	type Suggestion = { id: string; title: string; slug: string };
	let suggestions: Suggestion[] = $state([]);
	let showSuggestions = $state(false);
	let suggestionQuery = $state('');
	let selectedIndex = $state(0);
	let suggestionPos = $state({ top: 0, left: 0 });
	let suggestContainer: HTMLElement = $state(null as unknown as HTMLElement);
	let debounceTimer: ReturnType<typeof setTimeout>;

	async function fetchSuggestions(q: string) {
		try {
			const res = await fetch(`/api/notes/suggestions?q=${encodeURIComponent(q)}`);
			if (res.ok) {
				suggestions = await res.json();
				selectedIndex = 0;
			}
		} catch {
			suggestions = [];
		}
	}

	/** HTMLエスケープ（属性・本文用） */
	function escapeHtml(value: string) {
		return value
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&#39;');
	}

	/** カーソル位置のリンクURLをカードにする（チップのボタンから呼ぶ） */
	function convertChipToCard() {
		const chip = bookmarkChip;
		const ed = editor;
		bookmarkChip = null;
		clearTimeout(bookmarkChipTimer);
		if (!chip || !ed) return;

		const maxPos = ed.state.doc.content.size;
		const inside = Math.min(Math.max(chip.from + 1, 0), maxPos);
		const resolvedPos = ed.state.doc.resolve(inside);
		let depth = resolvedPos.depth;
		while (depth > 0 && resolvedPos.node(depth).type.name !== 'paragraph') depth -= 1;
		if (resolvedPos.node(depth).type.name !== 'paragraph') return;

		replaceBlockWithBookmarkCard(ed, resolvedPos.before(depth), chip.url, chip.title);
	}

	/** 貼り付けたURLの横に出す「カードにする」チップ */
	function showBookmarkChip(from: number, to: number, url: string, title: string) {
		const ed = editor;
		if (!ed) return;
		let coords: { left: number; bottom: number; top: number } | null = null;
		try {
			coords = ed.view.coordsAtPos(Math.min(to, ed.state.doc.content.size));
		} catch {
			coords = null;
		}
		if (!coords) return;
		const below = coords.bottom + 6;
		// 画面下にはみ出す場合は上に出す
		const y = below > window.innerHeight - 48 ? Math.max(8, coords.top - 40) : below;
		const x = Math.min(Math.max(8, coords.left), Math.max(8, window.innerWidth - 220));
		bookmarkChip = { x, y, url, title, from, to };
		bookmarkChipShownAt = Date.now();
		clearTimeout(bookmarkChipTimer);
		bookmarkChipTimer = setTimeout(() => (bookmarkChip = null), 10_000);
	}

	/** 空の段落に貼ったURLをカードとして挿入し、タイトルが取れたら反映する */
	async function insertBookmarkCard(url: string) {
		const ed = editor;
		if (!ed) return;

		insertBookmarkCardAtSelection(ed, url);

		const preview = await fetchLinkPreview(url);
		if (!preview?.title || editor !== ed) return;

		// 取得待ちの間にユーザーが編集していたら触らない（同じURLのカードが残っている時だけ）
		setBookmarkTitle(ed, url, preview.title);
	}

	/**
	 * URLを貼った時の処理。
	 * - 空の段落に貼った（＝URL単独行になる）→ ブックマークカード
	 * - 文中に貼った → 従来どおり [タイトル](URL) に差し替え、横に「カードにする」チップを出す
	 * 取得できなければ素のURL／URLテキストのまま（既存挙動を壊さない）。
	 * 取得結果は fetchLinkTitle / fetchLinkPreview 側でキャッシュされる。
	 */
	async function insertUrlWithTitle(url: string) {
		const ed = editor;
		if (!ed) return;

		const anchorBlock = ed.state.selection.$from.parent;
		if (anchorBlock.type.name === 'paragraph' && anchorBlock.content.size === 0) {
			void insertBookmarkCard(url);
			return;
		}

		const insertAt = ed.state.selection.from;
		// 段落以外（リスト項目・見出し等）ではカードにできないのでチップも出さない
		const canCardify = anchorBlock.type.name === 'paragraph';

		// 取得を待たずにURLを挿入する（失敗時＝URLテキストのまま、が既定の挙動）
		ed.chain().focus().insertContent(`${url} `).run();

		const title = await fetchLinkTitle(url);
		if (editor !== ed) return;

		if (!title) {
			// タイトルが取れなくてもカードにはできる（素のURL範囲を対象にチップを出す）
			if (canCardify) showBookmarkChip(insertAt, insertAt + url.length, url, '');
			return;
		}

		// 取得待ちの間にユーザーが編集していたら触らない（同じ位置にURLが残っている時だけ差し替え）
		const { doc } = ed.state;
		const end = insertAt + url.length;
		if (end > doc.content.size) return;
		if (doc.textBetween(insertAt, end, '') !== url) return;

		ed.chain()
			.focus()
			.insertContentAt(
				{ from: insertAt, to: end },
				`<a href="${escapeHtml(url)}">${escapeHtml(title)}</a>`
			)
			.run();

		showBookmarkChip(insertAt, insertAt + title.length, url, title);
	}

	/** 短い通知を4秒表示する */
	function showToast(message: string, kind: 'success' | 'error' = 'success') {
		toastMessage = message;
		toastKind = kind;
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => (toastMessage = ''), 4000);
	}

	/** 選択範囲をMarkdownへ（切り出しノートの本文になる） */
	function selectionToMarkdown(ed: Editor, from: number, to: number) {
		try {
			const json = ed.state.doc.cut(from, to).toJSON();
			const markdown = ed.markdown?.serialize(json);
			if (markdown && markdown.trim()) return markdown.trim();
		} catch (err) {
			console.error('Failed to serialize selection:', err);
		}
		return ed.state.doc.textBetween(from, to, '\n\n').trim();
	}

	/** 選択テキストの1行目からタイトル候補を作る */
	function suggestTitle(text: string) {
		for (const raw of text.split('\n')) {
			const line = raw
				.replace(/^\s*#{1,6}\s+/, '')
				.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '')
				.replace(/[*_`>]/g, '')
				.trim();
			if (line) return line.slice(0, 60);
		}
		return t('editor.extract.defaultTitle');
	}

	/** ![[...]] を壊す文字を除き、空なら既定タイトルにする */
	function sanitizeTitle(raw: string) {
		const cleaned = raw.replace(/[[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
		return cleaned || t('editor.extract.defaultTitle');
	}

	/** 本文中で一意に特定できる場合だけ、そのテキストの範囲を返す */
	function findUniqueTextRange(doc: PMNode, text: string) {
		type Segment = { start: number; end: number; from: number };
		const segments: Segment[] = [];
		let plain = '';
		let previousEnd = -1;
		doc.descendants((node, pos) => {
			if (!node.isText) return true;
			if (previousEnd !== -1 && pos !== previousEnd) plain += '\n';
			const start = plain.length;
			plain += node.text ?? '';
			segments.push({ start, end: plain.length, from: pos });
			previousEnd = pos + (node.text?.length ?? 0);
			return true;
		});
		if (!text || plain.indexOf(text) !== plain.lastIndexOf(text)) return null;
		const start = plain.indexOf(text);
		if (start < 0) return null;
		const end = start + text.length;
		const startSegment = segments.find((s) => start >= s.start && start < s.end);
		const endSegment = [...segments].reverse().find((s) => end > s.start && end <= s.end);
		if (!startSegment || !endSegment) return null;
		return {
			from: startSegment.from + (start - startSegment.start),
			to: endSegment.from + (end - endSegment.start)
		};
	}

	/** 作成済みノートの埋め込みを元の位置へ差し込む（成功時のみ本文を変更する） */
	function applyExtractEmbed(snapshot: ExtractSnapshot, title: string) {
		const ed = editor;
		if (!ed) return false;
		const { doc } = ed.state;
		const embedText = `![[${title}]]`;
		let from = snapshot.from;
		let to = snapshot.to;
		const intact = to <= doc.content.size && doc.textBetween(from, to, '\n') === snapshot.text;

		if (!intact) {
			// ダイアログ表示中に本文が変わっていたら、同じテキストが1箇所だけ残っている時のみ置換する
			const found = findUniqueTextRange(doc, snapshot.text);
			if (!found) {
				// 置換できなくても本文は壊さない（埋め込み文字列だけクリップボードへ）
				void navigator.clipboard?.writeText(embedText).catch(() => {});
				return false;
			}
			from = found.from;
			to = found.to;
		}

		const embedNode = ed.schema.nodes.noteEmbed?.create({ title });
		if (!embedNode) return false;

		// 段落全体が選択されている場合は段落ごと置換し、空の段落が残らないようにする
		const startResolved = doc.resolve(from);
		const endResolved = doc.resolve(to);
		if (startResolved.parent.isTextblock && from === startResolved.start())
			from = startResolved.before(startResolved.depth);
		if (endResolved.parent.isTextblock && to === endResolved.end())
			to = endResolved.after(endResolved.depth);

		// 段落の途中でもブロック埋め込みとして安全に置換できる（ProseMirrorが段落を分割する）
		ed.view.dispatch(ed.state.tr.replaceWith(from, to, embedNode));
		ed.view.focus();
		return true;
	}

	/** 選択範囲を切り出すダイアログを開く（選択が無ければ何もしない） */
	function openExtractDialog() {
		if (!editor) return;
		const { from, to } = editor.state.selection;
		if (from === to) return;
		const text = editor.state.doc.textBetween(from, to, '\n');
		if (!text.trim()) return;
		// フォーカスが移る前に範囲と本文を確定しておく
		extractSnapshot = { from, to, text, markdown: selectionToMarkdown(editor, from, to) };
		extractTitle = suggestTitle(text);
		extractPreview = text.trim().replace(/\s+/g, ' ').slice(0, 160);
		extractError = '';
		showExtractDialog = true;
	}

	function closeExtractDialog() {
		if (extracting) return;
		showExtractDialog = false;
		extractSnapshot = null;
		editor?.view.focus();
	}

	/** 選択範囲を新規ノートとして保存し、成功後に元の位置へ ![[タイトル]] を差し込む */
	async function confirmExtract() {
		const snapshot = extractSnapshot;
		if (!editor || extracting || !snapshot) return;
		const title = sanitizeTitle(extractTitle);
		extractTitle = title;
		extracting = true;
		extractError = '';

		try {
			const res = await fetch('/api/notes', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				// status:'box' で作成（API側でタイトル必須・重複チェックを行う）
				body: JSON.stringify({ title, content: snapshot.markdown, status: 'box' })
			});
			const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
			if (!res.ok) {
				extractError = data?.message ?? t('editor.extract.errorStatus', { status: res.status });
				return;
			}

			const inserted = applyExtractEmbed(snapshot, title);
			showExtractDialog = false;
			extractSnapshot = null;
			showToast(
				inserted
					? t('editor.extract.toastExtracted', { title })
					: t('editor.extract.toastCreated', { title })
			);
		} catch (err) {
			console.error('Extract note error:', err);
			extractError = t('editor.extract.errorNetwork');
		} finally {
			extracting = false;
		}
	}

	// ダイアログを開いたらタイトル入力を選択状態にする
	$effect(() => {
		if (!showExtractDialog) return;
		void tick().then(() => {
			extractInputEl?.focus();
			extractInputEl?.select();
		});
	});

	function updateSuggestionPosition() {
		if (!editor) return;
		// カーソル位置のDOM座標を取得
		const { view } = editor;
		const { from } = view.state.selection;
		const coords = view.coordsAtPos(from);
		// ポップアップは absolute なので、実際の containing block（element を包む relative ラッパー）基準で計算する
		suggestionPos = computeSuggestionPosition({
			cursor: coords,
			container: suggestionContainerOrigin(element),
			viewportWidth: window.innerWidth
		});
	}

	function selectSuggestion(suggestion: Suggestion) {
		if (!editor) return;
		const { state } = editor;
		const { from } = state.selection;
		const textBefore = state.doc.textBetween(Math.max(0, from - 50), from, '\n');
		const trigger = matchNoteLinkTrigger(textBefore);
		if (!trigger) return;

		const isEmbed = trigger.kind === 'embed';
		const deleteFrom = from - trigger.length;

		if (isEmbed) {
			// 埋め込みノードとして挿入する（Tiptapのコマンドでブロック分割を安全に行う）
			editor
				.chain()
				.focus()
				.deleteRange({ from: deleteFrom, to: from })
				.insertContent({
					type: 'noteEmbed',
					attrs: { title: suggestion.title }
				})
				// 次の段落を用意して入力を続けられるようにする
				.insertContent({ type: 'paragraph' })
				.run();
		} else {
			// 通常のWikiLinkとして挿入
			const text = suggestion.title;

			// 編集トランザクション: 文字列をマーク付きで挿入
			editor
				.chain()
				.focus()
				.deleteRange({ from: deleteFrom, to: from })
				.insertContent(
					`<a class="wiki-link text-primary hover:underline cursor-pointer transition-colors" data-wiki-link="true">${text}</a> `
				)
				.run();
		}

		showSuggestions = false;
		suggestions = [];
	}

	/** capture段階での keydown 処理（リストの Tab / Shift+Tab インデント） */
	function handleEditorKeyDownCapture(e: KeyboardEvent) {
		const ed = editor;
		if (!ed) return;
		handleListIndentKeyDown(ed, e);
	}

	function handleKeyDown(e: KeyboardEvent): boolean {
		// IME変換中のEnter等はメニュー確定に使わない（日本語入力の邪魔をしない）
		if (e.isComposing) return false;
		// Ctrl/Cmd + Shift + ↑/↓: カーソルがあるブロックを前後の兄弟と入れ替える（Notion準拠）
		// 修飾キー無しの Shift+↑/↓（文字選択）はここでは扱わない
		if (editor && handleBlockMoveKeyDown(editor, e)) return true;
		// スラッシュコマンドのメニュー操作を最優先で消費する
		if (slashMenu && slashMenu.items.length > 0) {
			if (e.key === 'ArrowDown') {
				e.preventDefault();
				slashMenu.index = (slashMenu.index + 1) % slashMenu.items.length;
				return true;
			} else if (e.key === 'ArrowUp') {
				e.preventDefault();
				slashMenu.index = (slashMenu.index - 1 + slashMenu.items.length) % slashMenu.items.length;
				return true;
			} else if (e.key === 'Enter') {
				e.preventDefault();
				const item = slashMenu.items[slashMenu.index];
				if (item) selectSlashCommand(item);
				return true;
			} else if (e.key === 'Escape') {
				e.preventDefault();
				slashMenu = null;
				return true;
			}
		}
		if (!showSuggestions || suggestions.length === 0) return false;
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			selectedIndex = (selectedIndex + 1) % suggestions.length;
			return true;
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			selectedIndex = (selectedIndex - 1 + suggestions.length) % suggestions.length;
			return true;
		} else if (e.key === 'Enter') {
			e.preventDefault();
			if (suggestions[selectedIndex]) {
				selectSuggestion(suggestions[selectedIndex]);
			}
			return true;
		} else if (e.key === 'Escape') {
			showSuggestions = false;
			suggestions = [];
			return true;
		}
		return false;
	}

	onMount(() => {
		try {
			// Yjs初期化なし（Collaboration無効のため）

			const userDoc = parseContentDoc(doc);
			// Build extensions array
			const extensions: Extensions = [
				StarterKit.configure({
					codeBlock: false,
					link: false
				}),
				Placeholder.configure({
					placeholder: () => placeholder ?? t('editor.placeholder')
				}),
				Link.configure({
					openOnClick: false,
					autolink: true,
					// [テキスト](URL) を打つ／貼るとリンクになる（Notion風に記法を覚えなくてもリンクにできる）
					markdownLinks: true
				}),
				Image,
				Table.configure({
					resizable: true
				}),
				TableRow,
				TableHeader,
				TableCell,
				TaskList,
				TaskItem.configure({
					nested: true
				}),
				CodeBlockWithLanguage.configure({
					lowlight
				}),
				WikiLinkMark,
				NoteEmbedNode,
				YoutubeNode,
				BookmarkNode,
				RawMarkdownBlock,
				RawMarkdownInline,
				Mathematics.configure({
					katexOptions: { throwOnError: false },
					inlineOptions: {
						onClick: (node, pos) => openMathEdit('inline', node, pos)
					},
					blockOptions: {
						onClick: (node, pos) => openMathEdit('block', node, pos)
					}
				}),
				MathInputRules,
				AutoJoinList,
				Markdown
			];

			// Notion風ブロックハンドル（設定でオンオフ）
			if (showBlockHandle && editable) {
				extensions.push(
					DragHandle.configure({
						// リスト項目など入れ子のブロックにもハンドルを出す（ドラッグで並び替えできる）
						nested: {
							allowedContainers: ['bulletList', 'orderedList', 'taskList']
						},
						render: () => {
							const handle = createBlockHandleElement({
								addLabel: t('editor.blockHandle.add'),
								dragLabel: t('editor.blockHandle.title'),
								onAdd: (handleEl) => {
									const ed = editor;
									if (!ed || activeBlockPos === null) return;
									// 同じブロックで再度＋を押したらメニューを閉じる
									if (
										showInsertMenu &&
										insertMenuTargetPos === topLevelBlockPos(ed.state.doc, activeBlockPos)
									) {
										showInsertMenu = false;
										insertMenuTargetPos = null;
										return;
									}
									openInsertMenu(handleEl);
								},
								onOpenMenu: (handleEl) => {
									// リスト項目などの入れ子ノードはドラッグ移動だけ（種類変更メニューは出さない）
									if (activeBlockDepth > 0) return;
									openBlockMenu(handleEl);
								}
							});
							blockHandleEl = handle.element;
							return handle.element;
						},
						onNodeChange: ({ node }) => {
							if (!node || !editor) {
								activeBlockPos = null;
								activeBlockDepth = 0;
								return;
							}
							let found = -1;
							editor.state.doc.descendants((n, pos) => {
								if (n === node) {
									found = pos;
									return false;
								}
								return true;
							});
							if (found >= 0) {
								activeBlockPos = found;
								activeBlockDepth = editor.state.doc.resolve(found).depth;

								// 箇条書き・番号付きリストの項目ならハンドルを左へ逃がす
								// （そのままだとリストの点・番号と重なる）
								const target = editor.state.doc.nodeAt(found);
								let isListItem = target?.type.name === 'listItem';
								if (!isListItem) {
									const resolved = editor.state.doc.resolve(found);
									for (let d = resolved.depth; d >= 1; d--) {
										const name = resolved.node(d).type.name;
										if (name === 'listItem') {
											isListItem = true;
											break;
										}
										if (name !== 'paragraph' && name !== 'listItem') break;
									}
								}
								if (blockHandleEl) blockHandleEl.dataset.listItem = isListItem ? 'true' : 'false';
							}
						}
					})
				);
			}

			editor = new Editor({
				element: element,
				editable,
				extensions,
				content: userDoc ? userDoc : maskLossyMarkdown(normalizeMarkdown(content || '')),
				contentType: userDoc ? 'json' : 'markdown',
				editorProps: {
					attributes: {
						class: `prose dark:prose-invert prose-sm sm:prose-base lg:prose-lg xl:prose-xl focus:outline-none max-w-none ${minHeightClass} ${flat ? 'py-1' : 'p-4'}`
					},
					handleKeyDown(_, event) {
						// Ctrl/Cmd + Enter: クイックキャプチャ・返信の保存
						if (
							onsubmit &&
							!event.isComposing &&
							(event.ctrlKey || event.metaKey) &&
							!event.shiftKey &&
							!event.altKey &&
							event.key === 'Enter'
						) {
							event.preventDefault();
							onsubmit();
							return true;
						}
						// Ctrl/Cmd + Shift + X: 選択範囲を新しいノートに切り出す
						if (
							(event.ctrlKey || event.metaKey) &&
							event.shiftKey &&
							event.key.toLowerCase() === 'x'
						) {
							event.preventDefault();
							openExtractDialog();
							return true;
						}
						// trueを返すとtiptapがイベントを消費（デフォルト動作を阻止）
						return handleKeyDown(event);
					},
					handleClick(view, pos, event) {
						const target = event.target as HTMLElement;
						// ノート埋め込み等の非編集ノードの中のリンクには干渉しない
						if (target.closest('[contenteditable="false"]')) return false;
						const wiki = target.closest('a[data-wiki-link="true"]');
						if (wiki) {
							if (event.ctrlKey || event.metaKey) {
								event.preventDefault();
								openNoteByTitle(wiki.textContent ?? '');
								return true;
							}
							// クリックでリンク編集ポップオーバーを開く（カーソルも置く）
							if (editable) openLinkPopoverFromElement(wiki, pos);
							return false;
						}
						const anchor = target.closest('a[href]');
						if (anchor) {
							const href = anchor.getAttribute('href') ?? '';
							if (event.ctrlKey || event.metaKey) {
								event.preventDefault();
								if (/^https?:\/\//i.test(href)) {
									window.open(href, '_blank', 'noopener,noreferrer');
								}
								return true;
							}
							if (editable) openLinkPopoverFromElement(anchor, pos);
							return false;
						}
						return false;
					},
					// 画像ペースト対応
					handlePaste(view, event) {
						if (!editable) return false;
						const items = event.clipboardData?.items;
						if (!items) return false;

						for (const item of Array.from(items)) {
							if (item.type.startsWith('image/')) {
								event.preventDefault();
								const file = item.getAsFile();
								if (file) {
									insertImageFromFile(file);
									return true;
								}
							}
						}

						// コードブロック内はURLをリンク化しない（ソースを貼る操作を邪魔しない）
						if (editor?.isActive('codeBlock')) return false;

						// YouTubeのURLを貼ったら埋め込み（クリックで再生）に変換。
						// 専用処理を先に判定し、下のタイトル取得と二重に処理しない。
						const text = event.clipboardData?.getData('text/plain')?.trim();
						if (text && isYoutubeUrl(text)) {
							event.preventDefault();
							editor
								?.chain()
								.focus()
								.insertContent({ type: 'youtube', attrs: { src: text } })
								.run();
							return true;
						}

						// 素のURLを貼ったらタイトルを取得して [タイトル](URL) にする（失敗時はURLのまま）
						if (text && /^https?:\/\/\S+$/i.test(text)) {
							event.preventDefault();
							void insertUrlWithTitle(text);
							return true;
						}

						return false;
					},
					// 画像ドロップ対応
					handleDrop(view, event) {
						if (!editable) return false;
						const files = event.dataTransfer?.files;
						if (!files || files.length === 0) return false;

						const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
						if (imageFiles.length === 0) return false;

						event.preventDefault();
						imageFiles.forEach((file) => insertImageFromFile(file));
						return true;
					}
				},
				// エディタから離れたら操作バーを消す（編集中の表にだけ出す）
				onBlur() {
					tableBar = null;
					setTimeout(() => {
						if (typeof document === 'undefined') return;
						// タッチ端末は常時表示の下部バーなので、フォーカスが外れても消さない
						if (isTouchPointer()) return;
						const active = document.activeElement as HTMLElement | null;
						if (active?.closest('.link-popover') || active?.closest('.selection-toolbar')) return;
						selectionToolbar = null;
					}, 120);
				},
				onSelectionUpdate: ({ editor: e }) => {
					syncSelectionToolbar(e);
					syncSlashMenu(e);
					syncTableBar(e);
				},
				onTransaction: ({ editor: e }) => {
					// トランザクションのたびにサジェスト状態を更新
					if (!editable) return;
					syncSelectionToolbar(e);
					syncSlashMenu(e);
					const { state } = e;
					const { from } = state.selection;
					const textBefore = state.doc.textBetween(Math.max(0, from - 50), from, '\n');
					const trigger = matchNoteLinkTrigger(textBefore);
					if (trigger) {
						const query = trigger.query;
						updateSuggestionPosition();
						showSuggestions = true;
						if (query !== suggestionQuery) {
							suggestionQuery = query;
							clearTimeout(debounceTimer);
							debounceTimer = setTimeout(() => fetchSuggestions(query), 150);
						}
					} else {
						showSuggestions = false;
					}
				},
				onUpdate: ({ editor: e }) => {
					// 貼り付けた直後以外の編集でチップを引っ込める
					if (bookmarkChip && Date.now() - bookmarkChipShownAt > 400) {
						bookmarkChip = null;
						clearTimeout(bookmarkChipTimer);
					}
					// Use Tiptap Markdown natively to export clean MD
					const md = toStoredMarkdown(e.getMarkdown());
					lastSyncedMarkdown = md;
					syncTableBar(e);
					// 親への通知はonchange経由のみ（contentは読み取り専用prop）

					if (onchange) {
						const html = e.getHTML();
						// 編集の正本（JSONドキュメント）。Markdownはそこから生成した派生
						const doc = JSON.stringify(e.getJSON());
						onchange({ markdown: md, html, doc });
					}
				}
			});

			// 開発時のみ: ブラウザのコンソールからエディタ状態を確認できるようにする
			if (import.meta.env.DEV) {
				const w = window as unknown as { __sznmEditors?: Editor[]; __sznmEditor?: Editor };
				w.__sznmEditors = [...(w.__sznmEditors ?? []), editor];
				w.__sznmEditor = editor;
			}
			// 既存メモにURLだけ書かれている場合は埋め込みノードに変換する
			normalizeYoutubeBlocks(editor);
			// リンクだけの段落はブックマークカードとして表示する（保存内容は変えない）
			normalizeBookmarkBlocks(editor);
			applyMarkdownEscapePolicy(
				(editor.storage as unknown as { markdown?: { manager?: unknown } }).markdown?.manager
			);
			lastSyncedMarkdown = toStoredMarkdown(editor.getMarkdown());
			// タッチ端末では常時表示の下部バーを最初から出す（PCは選択時のみ）
			syncSelectionToolbar(editor);
			if (autofocus) {
				editor?.commands.focus('end');
			}
		} catch (error) {
			console.error('Editor init error:', error);
			alert(t('editor.loadFailed', { message: (error as Error).message }));
		}
	});

	export function getMarkdownContent() {
		return editor ? toStoredMarkdown(editor.getMarkdown()) : (content ?? '');
	}

	export function getHTMLContent() {
		return editor ? editor.getHTML() : '';
	}

	onDestroy(() => {
		if (editor) {
			editor.destroy();
		}
		clearTimeout(debounceTimer);
		clearTimeout(toastTimer);
		clearTimeout(bookmarkChipTimer);
	});

	$effect(() => {
		// 編集可否の切替だけで onUpdate → onchange が発火して親の入力欄が
		// 古い本文で上書きされないよう、emitUpdate=false で反映する（詳細はutils側）。
		syncEditorEditable(editor, editable);
	});

	let isUpdatingInternal = false;

	$effect(() => {
		if (editor && content !== undefined && !isUpdatingInternal) {
			const normalizedIncoming = toStoredMarkdown(content);
			const normalizedEditor = toStoredMarkdown(editor.getMarkdown());

			// Skip internal echo updates and only apply true external changes.
			if (normalizedIncoming !== normalizedEditor && normalizedIncoming !== lastSyncedMarkdown) {
				isUpdatingInternal = true;
				lastSyncedMarkdown = normalizedIncoming;
				editor.commands.setContent(maskLossyMarkdown(normalizeMarkdown(content)), {
					contentType: 'markdown'
				});
				normalizeYoutubeBlocks(editor);
				normalizeBookmarkBlocks(editor);
				setTimeout(() => {
					isUpdatingInternal = false;
				}, 10);
			}
		}
	});
</script>

<svelte:window
	onkeydown={(e) => {
		if (mathEdit && e.key === 'Escape') {
			e.preventDefault();
			closeMathEdit();
		}
		if (showExtractDialog && e.key === 'Escape') {
			e.preventDefault();
			closeExtractDialog();
		}
		if (bookmarkChip && e.key === 'Escape') {
			bookmarkChip = null;
			clearTimeout(bookmarkChipTimer);
		}
		if (showBlockMenu && e.key === 'Escape') {
			e.preventDefault();
			showBlockMenu = false;
		}
		if (showInsertMenu && e.key === 'Escape') {
			e.preventDefault();
			showInsertMenu = false;
			insertMenuTargetPos = null;
		}
		if (bookmarkInput && e.key === 'Escape') {
			e.preventDefault();
			closeBookmarkInput();
		}
	}}
/>

<div
	class={flat
		? 'relative'
		: 'focus-within:border-primary focus-within:ring-primary bg-base-100 border-base-300 relative rounded-md border shadow-sm focus-within:ring-1'}
	onkeydowncapture={handleEditorKeyDownCapture}
>
	<!-- ファイル選択（非表示）: スラッシュメニューの「画像」から開く -->
	<input
		bind:this={fileInputEl}
		type="file"
		accept="image/*"
		class="hidden"
		onchange={handleFileInputChange}
		oncancel={() => (pendingImageInsertPos = null)}
	/>

	<div bind:this={element} class="w-full"></div>

	<!-- スラッシュコマンド（/ でブロック挿入） -->
	{#if editable && slashMenu}
		<div
			class="slash-menu border-base-300 bg-base-100 fixed z-[100] w-[260px] overflow-hidden rounded-lg border py-1 shadow-lg"
			style="top: {slashMenu.top}px; left: {slashMenu.left}px;"
			role="listbox"
			aria-label={t('editor.slash.ariaLabel')}
			data-testid="slash-menu"
		>
			{#each slashMenu.items as item, i (item.id)}
				<button
					type="button"
					class="slash-menu-item flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-sm
						{i === slashMenu.index ? 'bg-base-200' : 'hover:bg-base-200'}"
					role="option"
					aria-selected={i === slashMenu.index}
					data-command={item.id}
					onmousedown={(e) => {
						e.preventDefault();
						selectSlashCommand(item);
					}}
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						class="h-4 w-4 shrink-0 opacity-70"
						fill="none"
						viewBox="0 0 24 24"
						stroke="currentColor"
						stroke-width="1.6"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						{#each item.paths as d (d)}
							<path {d} />
						{/each}
					</svg>
					<span>{t(item.labelKey)}</span>
				</button>
			{/each}
		</div>
	{/if}

	<!-- ブロックハンドルの＋ボタンから開く挿入メニュー（スラッシュコマンドと定義を共有） -->
	{#if editable && showInsertMenu}
		<div
			class="block-insert-menu border-base-300 bg-base-100 fixed z-[100] flex max-h-[60vh] w-60 flex-col overflow-y-auto rounded-lg border py-1 shadow-lg"
			style="top: {insertMenuPos.top}px; left: {insertMenuPos.left}px;"
			role="menu"
			aria-label={t('editor.slash.ariaLabel')}
			data-testid="block-insert-menu"
		>
			{#each SLASH_COMMANDS as item (item.id)}
				<button
					type="button"
					class="block-insert-item hover:bg-base-200 flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-sm"
					role="menuitem"
					data-command={item.id}
					onmousedown={(e) => e.preventDefault()}
					onclick={(e) => {
						e.stopPropagation();
						selectInsertCommand(item);
					}}
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						class="h-4 w-4 shrink-0 opacity-70"
						fill="none"
						viewBox="0 0 24 24"
						stroke="currentColor"
						stroke-width="1.6"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						{#each item.paths as d (d)}
							<path {d} />
						{/each}
					</svg>
					<span>{t(item.labelKey)}</span>
				</button>
			{/each}
		</div>
	{/if}

	<!-- ブックマークURL入力（＋メニュー / スラッシュから） -->
	{#if editable && bookmarkInput}
		<form
			class="bookmark-url-popover border-base-300 bg-base-100 fixed z-[110] flex items-center gap-1 rounded-lg border p-1.5 shadow-lg"
			style="top: {bookmarkInput.top}px; left: {bookmarkInput.left}px;"
			data-testid="bookmark-url-popover"
			onsubmit={(e) => {
				e.preventDefault();
				applyBookmarkInput();
			}}
		>
			<input
				bind:this={bookmarkInputEl}
				bind:value={bookmarkInputValue}
				class="input input-bordered input-xs w-56 text-sm"
				placeholder="https://example.com"
				aria-label={t('editor.bookmark.urlAria')}
				onkeydown={(e) => {
					if (e.isComposing) return;
					if (e.key === 'Escape') {
						e.preventDefault();
						e.stopPropagation();
						closeBookmarkInput();
					}
				}}
			/>
			<button type="submit" class="btn btn-primary btn-xs" disabled={!bookmarkInputValue.trim()}>
				{t('editor.bookmark.insert')}
			</button>
		</form>
	{/if}

	<!-- 選択バブルツールバー（PC=選択時に出る / タッチ端末=編集画面で常時表示の画面幅バー） -->
	{#if editable && selectionToolbar}
		<div
			class="selection-toolbar border-base-300 bg-base-100 fixed z-[95] flex items-center gap-0.5 border py-0.5 shadow-lg {selectionToolbar.docked
				? 'inset-x-0 bottom-0 w-full justify-around rounded-none border-x-0 px-2'
				: 'rounded-lg px-1'}"
			style={selectionToolbar.docked
				? keyboardInset > 0
					? `bottom: calc(0.5rem + ${keyboardInset}px);`
					: 'bottom: calc(4.5rem + env(safe-area-inset-bottom, 0px));'
				: `top: ${selectionToolbar.top}px; left: ${selectionToolbar.left}px;`}
			role="toolbar"
			aria-label={t('editor.toolbar.ariaLabel')}
			data-testid="selection-toolbar"
		>
			<button
				type="button"
				class="btn btn-ghost btn-xs h-7 w-7 p-0 {toolbarState.bold ? 'text-primary' : ''}"
				title={t('editor.toolbar.boldTitle')}
				aria-label={t('editor.toolbar.bold')}
				onmousedown={(e) => e.preventDefault()}
				onclick={() => runInline('bold')}
			>
				<span class="text-sm font-bold">B</span>
			</button>
			<button
				type="button"
				class="btn btn-ghost btn-xs h-7 w-7 p-0 {toolbarState.italic ? 'text-primary' : ''}"
				title={t('editor.toolbar.italicTitle')}
				aria-label={t('editor.toolbar.italic')}
				onmousedown={(e) => e.preventDefault()}
				onclick={() => runInline('italic')}
			>
				<span class="text-sm italic">I</span>
			</button>
			<button
				type="button"
				class="btn btn-ghost btn-xs h-7 w-7 p-0 {toolbarState.strike ? 'text-primary' : ''}"
				title={t('editor.toolbar.strike')}
				aria-label={t('editor.toolbar.strike')}
				onmousedown={(e) => e.preventDefault()}
				onclick={() => runInline('strike')}
			>
				<span class="text-sm line-through">S</span>
			</button>
			<button
				type="button"
				class="btn btn-ghost btn-xs h-7 w-7 p-0 {toolbarState.code ? 'text-primary' : ''}"
				title={t('editor.toolbar.code')}
				aria-label={t('editor.toolbar.code')}
				onmousedown={(e) => e.preventDefault()}
				onclick={() => runInline('code')}
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					class="h-4 w-4"
					fill="none"
					viewBox="0 0 24 24"
					stroke="currentColor"
					stroke-width="1.6"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13 5l-2 14" />
				</svg>
			</button>
			<button
				type="button"
				class="btn btn-ghost btn-xs h-7 w-7 p-0"
				title={t('editor.toolbar.outdentTitle')}
				aria-label={t('editor.toolbar.outdent')}
				data-testid="selection-toolbar-outdent"
				disabled={!toolbarState.canOutdent}
				onmousedown={(e) => e.preventDefault()}
				onclick={() => indentList('out')}
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					class="h-4 w-4"
					fill="none"
					viewBox="0 0 24 24"
					stroke="currentColor"
					stroke-width="1.6"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path d="M11 6h9M11 12h9M11 18h9M4 9l-2 3 2 3M2 12h5" />
				</svg>
			</button>
			<button
				type="button"
				class="btn btn-ghost btn-xs h-7 w-7 p-0"
				title={t('editor.toolbar.indentTitle')}
				aria-label={t('editor.toolbar.indent')}
				data-testid="selection-toolbar-indent"
				disabled={!toolbarState.canIndent}
				onmousedown={(e) => e.preventDefault()}
				onclick={() => indentList('in')}
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					class="h-4 w-4"
					fill="none"
					viewBox="0 0 24 24"
					stroke="currentColor"
					stroke-width="1.6"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path d="M11 6h9M11 12h9M11 18h9M3 9l2 3-2 3M5 12h5" />
				</svg>
			</button>
			<span class="bg-base-300 mx-0.5 h-4 w-px" aria-hidden="true"></span>
			<button
				type="button"
				class="btn btn-ghost btn-xs h-7 w-7 p-0 {toolbarState.link ? 'text-primary' : ''}"
				title={t('editor.toolbar.link')}
				aria-label={t('editor.toolbar.link')}
				data-testid="selection-toolbar-link"
				disabled={!toolbarState.hasSelection}
				onmousedown={(e) => e.preventDefault()}
				onclick={openLinkPopoverForSelection}
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					class="h-4 w-4"
					fill="none"
					viewBox="0 0 24 24"
					stroke="currentColor"
					stroke-width="1.6"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path
						d="M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m13.35-.622l1.757-1.757a4.5 4.5 0 00-6.364-6.364l-4.5 4.5a4.5 4.5 0 001.242 7.244"
					/>
				</svg>
			</button>
			<button
				type="button"
				class="btn btn-ghost btn-xs h-7 gap-1 px-1.5"
				title={t('editor.toolbar.extractTitle')}
				aria-label={t('editor.toolbar.extract')}
				data-testid="selection-toolbar-extract"
				disabled={!toolbarState.hasSelection}
				onmousedown={(e) => e.preventDefault()}
				onclick={openExtractDialog}
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					class="h-4 w-4"
					fill="none"
					viewBox="0 0 24 24"
					stroke="currentColor"
					stroke-width="1.6"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" />
				</svg>
				<span class="text-xs">{t('editor.toolbar.extractButton')}</span>
			</button>
		</div>
	{/if}

	<!-- リンク編集ポップオーバー（リンクをクリック / 選択ツールバーの「リンク」） -->
	{#if editable && linkPopover}
		<form
			class="link-popover border-base-300 bg-base-100 fixed z-[110] flex items-center gap-1 rounded-lg border p-1.5 shadow-lg"
			style="top: {linkPopover.top}px; left: {linkPopover.left}px;"
			onsubmit={(e) => {
				e.preventDefault();
				applyLinkPopover();
			}}
			data-testid="link-popover"
		>
			<input
				bind:this={linkInputEl}
				bind:value={linkValue}
				class="input input-bordered input-xs w-52 text-sm"
				placeholder={linkPopover.kind === 'wiki'
					? t('editor.link.notePlaceholder')
					: 'https://example.com'}
				aria-label={linkPopover.kind === 'wiki'
					? t('editor.link.noteAria')
					: t('editor.link.urlAria')}
				onkeydown={(e) => {
					if (e.isComposing) return;
					if (e.key === 'Enter') {
						e.preventDefault();
						applyLinkPopover();
					} else if (e.key === 'Escape') {
						e.preventDefault();
						e.stopPropagation();
						closeLinkPopover(true);
					}
				}}
			/>
			{#if linkPopover.kind !== 'new'}
				<button
					type="button"
					class="btn btn-ghost btn-xs"
					title={t('editor.link.openTitle')}
					onclick={openLinkFromPopover}
				>
					{t('editor.link.open')}
				</button>
				<button
					type="button"
					class="btn btn-ghost btn-xs"
					title={t('editor.link.removeTitle')}
					onclick={removeLinkFromPopover}
				>
					{t('editor.link.remove')}
				</button>
			{/if}
			<button type="submit" class="btn btn-primary btn-xs">{t('editor.link.apply')}</button>
		</form>
	{/if}

	<!-- 貼り付けたURLの横に出す「ブックマークカードにする」チップ -->
	{#if editable && bookmarkChip}
		<div
			class="bookmark-chip border-base-300 bg-base-100 fixed z-[95] flex items-center gap-1 rounded-lg border px-1.5 py-1 shadow-md"
			style="top: {bookmarkChip.y}px; left: {bookmarkChip.x}px;"
			data-testid="bookmark-chip"
		>
			<button
				type="button"
				class="btn btn-ghost btn-xs gap-1"
				title={t('editor.bookmark.title')}
				aria-label={t('editor.bookmark.title')}
				onmousedown={(e) => e.preventDefault()}
				onclick={convertChipToCard}
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					class="h-3.5 w-3.5"
					fill="none"
					viewBox="0 0 24 24"
					stroke="currentColor"
					aria-hidden="true"
				>
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						stroke-width="2"
						d="M6 4h12a1 1 0 011 1v15l-7-4-7 4V5a1 1 0 011-1z"
					/>
				</svg>
				<span class="text-xs">{t('editor.bookmark.action')}</span>
			</button>
		</div>
	{/if}

	<!-- 表の操作バー: カーソルが表のセル内にあるときだけ描画する -->
	{#if editable && tableBar}
		<div
			class="table-ops-bar border-base-300 bg-base-100 fixed z-[90] flex items-center gap-0.5 rounded-lg border px-1 py-0.5 shadow-md"
			style="top: {tableBar.top}px; left: {tableBar.left}px;"
			role="toolbar"
			aria-label={t('editor.table.barAria')}
			data-testid="table-ops-bar"
			data-rows={tableBar.rows}
			data-cols={tableBar.cols}
		>
			{#each tableOps as op (op.id)}
				{#if op.divider}
					<span class="bg-base-300 mx-0.5 h-4 w-px" aria-hidden="true"></span>
				{/if}
				<button
					type="button"
					class="btn btn-ghost btn-xs h-7 w-7 p-0"
					title={t(op.labelKey)}
					aria-label={t(op.labelKey)}
					data-table-op={op.id}
					disabled={isTableOperationDisabled(op.id, tableBar)}
					onmousedown={(e) => e.preventDefault()}
					onclick={() => runTableOp(op.id)}
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						class="h-4 w-4"
						fill="none"
						viewBox="0 0 24 24"
						stroke="currentColor"
						stroke-width="1.6"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						{#each op.paths as d (d)}
							<path {d} />
						{/each}
					</svg>
				</button>
			{/each}
		</div>
	{/if}

	{#if showBlockMenu}
		<div
			class="block-menu border-base-300 bg-base-100 fixed z-[100] flex w-40 flex-col rounded-lg border py-1 shadow-lg"
			style="top: {blockMenuPos.top}px; left: {blockMenuPos.left}px;"
		>
			{#each blockTypes as bt (bt.id)}
				<button
					type="button"
					class="hover:bg-base-200 px-3 py-1.5 text-left text-sm"
					onclick={(e) => {
						e.stopPropagation();
						convertBlock(bt.id);
					}}
				>
					{t(bt.labelKey)}
				</button>
			{/each}
		</div>
	{/if}

	{#if showSuggestions && suggestions.length > 0}
		<div
			bind:this={suggestContainer}
			class="wiki-suggest-dropdown border-base-300 bg-base-100 absolute z-50 max-h-48 w-64 overflow-y-auto rounded-lg border shadow-lg"
			style="top: {suggestionPos.top}px; left: {suggestionPos.left}px;"
		>
			{#each suggestions as suggestion, i (suggestion.id)}
				<button
					class="wiki-suggest-item flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors
						{i === selectedIndex ? 'bg-primary text-primary-content' : 'hover:bg-base-200'}"
					onmousedown={(e) => {
						e.preventDefault(); // blur防止
						selectSuggestion(suggestion);
					}}
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						class="h-3.5 w-3.5 shrink-0 opacity-60"
						fill="none"
						viewBox="0 0 24 24"
						stroke="currentColor"
					>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							stroke-width="2"
							d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
						/>
					</svg>
					<span class="truncate">{suggestion.title}</span>
				</button>
			{/each}
		</div>
	{/if}

	<!-- ノートコンパイザ: 切り出しダイアログ -->
	{#if showExtractDialog}
		<div
			class="modal modal-open z-[200]"
			role="dialog"
			aria-modal="true"
			aria-labelledby="extract-dialog-title"
		>
			<form
				class="modal-box border-base-200/70 max-w-md border"
				onsubmit={(e) => {
					e.preventDefault();
					void confirmExtract();
				}}
			>
				<h3 id="extract-dialog-title" class="text-base font-bold">{t('editor.extract.heading')}</h3>
				<p class="text-base-content/60 mt-1 text-xs">
					{t('editor.extract.description')}
				</p>
				{#if extractPreview}
					<p
						class="bg-base-200/60 text-base-content/70 mt-3 max-h-24 overflow-y-auto rounded-md px-2 py-1.5 text-xs whitespace-pre-wrap"
					>
						{extractPreview}
					</p>
				{/if}
				<label class="mt-3 block">
					<span class="label-text text-xs">{t('editor.extract.titleLabel')}</span>
					<input
						bind:this={extractInputEl}
						bind:value={extractTitle}
						class="input input-bordered input-sm mt-1 w-full"
						maxlength="60"
						placeholder={t('editor.extract.titlePlaceholder')}
						aria-label={t('editor.extract.titleAria')}
						disabled={extracting}
						oninput={() => (extractError = '')}
					/>
				</label>
				{#if extractError}
					<p class="text-error mt-2 text-xs" role="alert">{extractError}</p>
				{/if}
				<div class="modal-action">
					<button
						type="button"
						class="btn btn-ghost btn-sm"
						onclick={closeExtractDialog}
						disabled={extracting}
					>
						{t('editor.common.cancel')}
					</button>
					<button type="submit" class="btn btn-primary btn-sm" disabled={extracting}>
						{#if extracting}<span class="loading loading-spinner loading-xs"></span>{/if}
						{t('editor.extract.submit')}
					</button>
				</div>
			</form>
			<button
				type="button"
				class="modal-backdrop"
				onclick={closeExtractDialog}
				aria-label={t('editor.common.close')}
			>
				close
			</button>
		</div>
	{/if}

	<!-- 数式のTeX編集ダイアログ -->
	{#if mathEdit}
		<div
			class="modal modal-open z-[200]"
			role="dialog"
			aria-modal="true"
			aria-labelledby="math-dialog-title"
			data-testid="math-edit-dialog"
		>
			<form
				class="modal-box border-base-200/70 max-w-lg border"
				onsubmit={(e) => {
					e.preventDefault();
					confirmMathEdit();
				}}
			>
				<h3 id="math-dialog-title" class="text-base font-bold">
					{mathEdit.kind === 'inline'
						? t('editor.math.inlineHeading')
						: t('editor.math.blockHeading')}
				</h3>
				<p class="text-base-content/60 mt-1 text-xs">
					{mathEdit.kind === 'inline'
						? t('editor.math.inlineDescription')
						: t('editor.math.blockDescription')}
				</p>
				<label class="mt-3 block">
					<span class="label-text text-xs">TeX</span>
					<textarea
						bind:this={mathEditInputEl}
						bind:value={mathEditLatex}
						class="textarea textarea-bordered mt-1 w-full font-mono text-sm"
						rows={mathEdit.kind === 'inline' ? 3 : 6}
						placeholder={mathEdit.kind === 'inline' ? 'E=mc^2' : '\\sum_{i=1}^{n} x_i'}
						aria-label="TeX"
						disabled={!editable}
					></textarea>
				</label>
				<div class="modal-action">
					<button type="button" class="btn btn-ghost btn-sm" onclick={closeMathEdit}>
						{t('editor.common.cancel')}
					</button>
					<button type="submit" class="btn btn-primary btn-sm" disabled={!mathEditLatex.trim()}>
						{t('editor.common.save')}
					</button>
				</div>
			</form>
			<button
				type="button"
				class="modal-backdrop"
				onclick={closeMathEdit}
				aria-label={t('editor.common.close')}
			>
				close
			</button>
		</div>
	{/if}

	{#if toastMessage}
		<div class="toast toast-top toast-center z-[210]">
			<div class="alert py-2 text-sm {toastKind === 'error' ? 'alert-error' : 'alert-success'}">
				{toastMessage}
			</div>
		</div>
	{/if}
</div>

<style>
	:global(.tiptap p.is-editor-empty:first-child::before) {
		color: var(--color-base-content);
		opacity: 0.4;
		content: attr(data-placeholder);
		float: left;
		height: 0;
		pointer-events: none;
	}

	/* Removed wiki-link-mark styling as we use tailwind classes now */

	/* Table styles */
	:global(.tiptap table) {
		border-collapse: collapse;
		table-layout: fixed;
		width: 100%;
		margin: 0;
		overflow: hidden;
	}
	:global(.tiptap td),
	:global(.tiptap th) {
		min-width: 1em;
		border: 2px solid var(--color-base-300);
		padding: 3px 5px;
		vertical-align: top;
		box-sizing: border-box;
		position: relative;
	}
	:global(.tiptap th) {
		font-weight: bold;
		text-align: left;
		background-color: var(--color-base-200);
	}
	:global(.tiptap .selectedCell:after) {
		z-index: 2;
		position: absolute;
		content: '';
		left: 0;
		right: 0;
		top: 0;
		bottom: 0;
		background: rgba(200, 200, 255, 0.4);
		pointer-events: none;
	}

	/* Notion風ブロックハンドル（＋ボタン + 6点ドラッグハンドル） */
	:global(.block-drag-handle) {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		height: 22px;
		color: var(--color-base-content);
		opacity: 0.45;
		transition: opacity 0.15s;
	}
	:global(.block-drag-handle:hover),
	:global(.block-drag-handle:focus-within) {
		opacity: 1;
	}
	:global(.block-add-button),
	:global(.block-drag-grip) {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 22px;
		height: 22px;
		border-radius: 4px;
		color: var(--color-base-content);
		cursor: pointer;
		transition: background-color 0.15s;
	}
	:global(.block-add-button:hover),
	:global(.block-drag-grip:hover) {
		background-color: var(--color-base-200);
	}
	:global(.block-drag-grip) {
		cursor: grab;
	}
	:global(.block-drag-grip:active) {
		cursor: grabbing;
	}
	/* リスト項目の時は点・番号の分だけ左へ寄せて重なりを防ぐ */
	:global(.block-drag-handle[data-list-item='true']) {
		margin-left: -1.25rem;
	}

	/* Notion風: 本文中の通常リンクはアクセント色＋下線（wiki-linkは独自クラスで同じ見た目） */
	:global(.tiptap a[href]) {
		color: var(--sznm-link);
		text-decoration: underline;
		text-underline-offset: 2px;
		cursor: pointer;
	}

	/* 挿入された画像のスタイル */
	:global(.tiptap img) {
		max-width: 100%;
		height: auto;
		border-radius: 0.375rem;
		cursor: pointer;
	}

	:global(.tiptap img.ProseMirror-selectednode) {
		outline: 2px solid var(--color-primary);
		outline-offset: 2px;
	}

	/* 数式ノード（クリックでTeX編集） */
	:global(.tiptap-mathematics-render) {
		cursor: pointer;
	}
	:global(.tiptap-mathematics-render--editable:hover) {
		background-color: var(--color-base-200);
		border-radius: 0.25rem;
	}
	:global(.tiptap .tiptap-mathematics-render[data-type='block-math']) {
		margin: 0.75rem 0;
	}
</style>
