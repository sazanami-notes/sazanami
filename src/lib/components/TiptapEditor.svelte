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
	import { Markdown } from '@tiptap/markdown';
	import {
		applyMarkdownEscapePolicy,
		maskLossyMarkdown,
		normalizeMarkdown,
		postProcessMarkdown
	} from '$lib/utils/markdown-roundtrip';
	import type { Node as PMNode } from '@tiptap/pm/model';
	import DragHandle from '@tiptap/extension-drag-handle';
	import { goto } from '$app/navigation';
	import { toAvifOrOriginal } from '$lib/utils/image-convert';
	import { fetchLinkTitle } from '$lib/utils/link-title';
	import { fetchLinkPreview } from '$lib/utils/link-preview';
	import {
		insertBookmarkCardAtSelection,
		normalizeBookmarkBlocks,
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

	const lowlight = createLowlight(all);

	type Props = {
		content?: string;
		/** 編集の正本（TiptapのドキュメントJSON文字列）。あればMarkdownより優先して読み込む */
		doc?: string | null;
		editable?: boolean;
		placeholder?: string;
		showBlockHandle?: boolean;
		onchange?: (event: { markdown: string; html: string; doc: string }) => void;
	};

	/** 切り出し時点の選択範囲。作成が成功するまで本文は変更しない */
	type ExtractSnapshot = { from: number; to: number; text: string; markdown: string };

	let {
		content = '',
		doc = null,
		editable = true,
		placeholder = 'Write something...',
		showBlockHandle = true,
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
	let uploadProgress = $state(0);
	let fileInputEl = $state<HTMLInputElement>();

	// ノートコンパイザ（選択範囲を切り出して新規ノート化 → 元の位置に埋め込み）
	let hasSelection = $state(false);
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
		if (!file.type.startsWith('image/')) return null;
		if (file.size > 10 * 1024 * 1024) {
			alert('画像ファイルのサイズは10MB以下にしてください。');
			return null;
		}

		isUploading = true;
		uploadProgress = 0;

		try {
			// JPEG/PNG/WebPはブラウザ側でAVIFに変換してから送る（失敗時は元ファイル）
			const uploadFile = await toAvifOrOriginal(file);
			if (uploadFile.size > 10 * 1024 * 1024) {
				alert('画像ファイルのサイズは10MB以下にしてください。');
				return null;
			}

			const formData = new FormData();
			formData.append('file', uploadFile);

			// XMLHttpRequest でプログレス表示
			const url = await new Promise<string>((resolve, reject) => {
				const xhr = new XMLHttpRequest();
				xhr.open('POST', '/api/attachments');
				xhr.upload.onprogress = (e) => {
					if (e.lengthComputable) {
						uploadProgress = Math.round((e.loaded / e.total) * 100);
					}
				};
				xhr.onload = () => {
					if (xhr.status === 201) {
						const data = JSON.parse(xhr.responseText);
						resolve(data.url);
					} else {
						// 413（容量上限）等はサーバーの message をそのまま見せる
						let message = '画像のアップロードに失敗しました。';
						try {
							const data = JSON.parse(xhr.responseText) as { message?: string };
							if (data?.message) message = data.message;
						} catch {
							// JSONでないレスポンスは既定メッセージのまま
						}
						reject(new Error(message));
					}
				};
				xhr.onerror = () => reject(new Error('ネットワークエラーが発生しました。'));
				xhr.send(formData);
			});

			return url;
		} catch (err) {
			console.error('Image upload error:', err);
			showToast(err instanceof Error ? err.message : '画像のアップロードに失敗しました。', 'error');
			return null;
		} finally {
			isUploading = false;
			uploadProgress = 0;
		}
	}

	async function insertImageFromFile(file: File) {
		const url = await uploadImageFile(file);
		if (url && editor) {
			editor.chain().focus().setImage({ src: url, alt: file.name }).run();
		}
	}

	function handleImageButtonClick() {
		fileInputEl?.click();
	}

	/** ツールバーの「表」ボタン: カーソル位置のブロックに3x3の表を挿入する */
	function insertTableFromToolbar() {
		if (!editor || !editable) return;
		insertTableAtBlock(editor, editor.state.selection.from);
	}

	// --- 表の操作バー（カーソルが表のセル内にあるときだけ表示） ---
	type TableOp = { id: TableOperationId; label: string; paths: string[]; divider?: boolean };

	type TableBarState = { top: number; left: number; rows: number; cols: number };

	// Heroiconsの線画（stroke）を基準にした24x24のパス。表の帯＋矢印で追加系、帯＋×で削除系。
	const tableOps: TableOp[] = [
		{
			id: 'addRowBefore',
			label: '行を上に追加',
			paths: ['M3.75 3.75h16.5', 'M12 20.25V9.75', 'M8.25 13.5 12 9.75l3.75 3.75']
		},
		{
			id: 'addRowAfter',
			label: '行を下に追加',
			paths: ['M3.75 20.25h16.5', 'M12 3.75v10.5', 'M8.25 10.5 12 14.25l3.75-3.75']
		},
		{
			id: 'addColumnBefore',
			label: '列を左に追加',
			paths: ['M3.75 3.75v16.5', 'M20.25 12H9.75', 'M13.5 8.25 9.75 12l3.75 3.75']
		},
		{
			id: 'addColumnAfter',
			label: '列を右に追加',
			paths: ['M20.25 3.75v16.5', 'M3.75 12h10.5', 'M10.5 8.25 14.25 12l-3.75 3.75']
		},
		{
			id: 'deleteRow',
			label: '行を削除',
			paths: ['M4.5 8.25h15v7.5h-15z', 'M9.75 10.75l4.5 4.5', 'M14.25 10.75l-4.5 4.5'],
			divider: true
		},
		{
			id: 'deleteColumn',
			label: '列を削除',
			paths: ['M8.25 4.5h7.5v15h-7.5z', 'M10.2 10.2l3.6 3.6', 'M13.8 10.2l-3.6 3.6']
		},
		{
			id: 'deleteTable',
			label: '表を削除',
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
			input.value = ''; // リセット
		}
	}

	// --- Notion風ブロックハンドル ---
	let showBlockMenu = $state(false);
	let blockMenuPos = $state({ top: 0, left: 0 });
	let activeBlockPos = $state<number | null>(null);

	const blockTypes = [
		{ id: 'paragraph', label: 'テキスト' },
		{ id: 'h1', label: '見出し1' },
		{ id: 'h2', label: '見出し2' },
		{ id: 'h3', label: '見出し3' },
		{ id: 'bulletList', label: '箇条書き' },
		{ id: 'orderedList', label: '番号付きリスト' },
		{ id: 'taskList', label: 'チェックリスト' },
		{ id: 'blockquote', label: '引用' },
		{ id: 'codeBlock', label: 'コード' },
		{ id: 'table', label: '表' }
	];

	function openBlockMenu(handleEl: HTMLElement) {
		const rect = handleEl.getBoundingClientRect();
		blockMenuPos = { top: rect.bottom + 6, left: Math.max(8, rect.left - 150) };
		showBlockMenu = true;
	}

	function convertBlock(type: string) {
		if (!editor || activeBlockPos === null) return;
		const chain = editor.chain().focus().setNodeSelection(activeBlockPos);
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
			case 'table': {
				// 3x3（1行目はヘッダー行）の表を挿入し、カーソルは最初のセルに入る
				insertTableAtBlock(editor, activeBlockPos);
				break;
			}
		}
		showBlockMenu = false;
	}

	// メニュー外クリックで閉じる
	$effect(() => {
		if (!showBlockMenu || typeof window === 'undefined') return;
		const handler = (e: MouseEvent) => {
			const target = e.target as HTMLElement;
			if (!target.closest('.block-menu')) showBlockMenu = false;
		};
		document.addEventListener('click', handler);
		return () => document.removeEventListener('click', handler);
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
		return '無題のノート';
	}

	/** ![[...]] を壊す文字を除き、空なら既定タイトルにする */
	function sanitizeTitle(raw: string) {
		const cleaned = raw.replace(/[[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
		return cleaned || '無題のノート';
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
				extractError = data?.message ?? `ノートの作成に失敗しました（${res.status}）`;
				return;
			}

			const inserted = applyExtractEmbed(snapshot, title);
			showExtractDialog = false;
			extractSnapshot = null;
			showToast(
				inserted
					? `「${title}」を切り出しました`
					: `「${title}」を作成しました。本文が変わったため埋め込みは挿入していません`
			);
		} catch (err) {
			console.error('Extract note error:', err);
			extractError = '通信エラーが発生しました。本文は変更していません。';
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
		const editorRect = element.getBoundingClientRect();
		suggestionPos = {
			top: coords.bottom - editorRect.top + 4,
			left: coords.left - editorRect.left
		};
	}

	function selectSuggestion(suggestion: Suggestion) {
		if (!editor) return;
		const { state } = editor;
		const { from } = state.selection;
		const textBefore = state.doc.textBetween(Math.max(0, from - 50), from, '\n');
		const match = textBefore.match(/(!?)\[\[([^\]\n]*)$/);
		if (!match) return;

		const isEmbed = match[1] === '!';
		const deleteFrom = from - match[0].length;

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
					`<a class="wiki-link font-medium text-primary hover:underline cursor-pointer transition-colors" data-wiki-link="true">${text}</a> `
				)
				.run();
		}

		showSuggestions = false;
		suggestions = [];
	}

	function handleKeyDown(e: KeyboardEvent): boolean {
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
					placeholder: placeholder
				}),
				Link.configure({
					openOnClick: false,
					autolink: true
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
				Markdown
			];

			// Notion風ブロックハンドル（設定でオンオフ）
			if (showBlockHandle && editable) {
				extensions.push(
					DragHandle.configure({
						render: () => {
							const el = document.createElement('div');
							el.className = 'block-drag-handle';
							el.setAttribute('title', 'ドラッグで移動 / クリックで種類変更');
							el.innerHTML =
								'<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.7"/><circle cx="15" cy="6" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="18" r="1.7"/><circle cx="15" cy="18" r="1.7"/></svg>';
							el.addEventListener('click', (e) => {
								e.preventDefault();
								e.stopPropagation();
								openBlockMenu(el);
							});
							return el;
						},
						onNodeChange: ({ node }) => {
							if (!node || !editor) {
								activeBlockPos = null;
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
							if (found >= 0) activeBlockPos = found;
						}
					})
				);
			}

			editor = new Editor({
				element: element,
				editable,
				extensions,
				content: userDoc
					? userDoc
					: maskLossyMarkdown(normalizeMarkdown(content || '')),
				contentType: userDoc ? 'json' : 'markdown',
				editorProps: {
					attributes: {
						class:
							'prose dark:prose-invert prose-sm sm:prose-base lg:prose-lg xl:prose-xl focus:outline-none max-w-none min-h-[300px] p-4'
					},
					handleKeyDown(_, event) {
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
						if (event.ctrlKey || event.metaKey) {
							const target = event.target as HTMLElement;
							const link = target.closest('a[data-wiki-link="true"]');
							if (link) {
								event.preventDefault();
								const title = link.textContent;
								if (title) {
									fetch(`/api/notes/embed?title=${encodeURIComponent(title)}`)
										.then((res) => {
											if (res.ok) return res.json() as Promise<{ id?: string }>;
											throw new Error('Not found');
										})
										.then((data) => {
											if (data && data.id) {
												goto(`/home/note/${data.id}`);
											}
										})
										.catch((err) => console.error('Failed to open Note:', err));
								}
								return true;
							}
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
				},
				onSelectionUpdate: ({ editor: e }) => {
					const { from, to } = e.state.selection;
					hasSelection = from !== to && e.state.doc.textBetween(from, to, ' ').trim().length > 0;
					syncTableBar(e);
				},
				onTransaction: ({ editor: e }) => {
					// トランザクションのたびにサジェスト状態を更新
					if (!editable) return;
					const { state } = e;
					const { from } = state.selection;
					const textBefore = state.doc.textBetween(Math.max(0, from - 50), from, '\n');
					const match = textBefore.match(/(!?)\[\[([^\]\n]*)$/);
					if (match) {
						const query = match[2];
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
			applyMarkdownEscapePolicy((editor.storage as unknown as { markdown?: { manager?: unknown } }).markdown?.manager);
			lastSyncedMarkdown = toStoredMarkdown(editor.getMarkdown());
		} catch (error) {
			console.error('Editor init error:', error);
			alert('エディタの読み込みに失敗しました: ' + (error as Error).message);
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
		if (editor && editable !== editor.isEditable) {
			editor.setEditable(editable);
		}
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
		if (showExtractDialog && e.key === 'Escape') {
			e.preventDefault();
			closeExtractDialog();
		}
		if (bookmarkChip && e.key === 'Escape') {
			bookmarkChip = null;
			clearTimeout(bookmarkChipTimer);
		}
	}}
/>

<div
	class="focus-within:border-primary focus-within:ring-primary bg-base-100 border-base-300 relative rounded-md border shadow-sm focus-within:ring-1"
>
	<!-- 画像アップロードボタン（編集モードのみ表示） -->
	{#if editable}
		<div class="border-base-300 flex items-center gap-1 border-b px-2 py-1">
			<button
				type="button"
				onclick={handleImageButtonClick}
				disabled={isUploading}
				class="btn btn-ghost btn-sm tooltip tooltip-bottom gap-1"
				data-tip="画像を挿入"
				title="画像をアップロード"
				aria-label="画像をアップロード"
			>
				{#if isUploading}
					<span class="loading loading-spinner loading-xs"></span>
					<span class="text-xs">{uploadProgress}%</span>
				{:else}
					<!-- Image icon -->
					<svg
						xmlns="http://www.w3.org/2000/svg"
						class="h-4 w-4"
						fill="none"
						viewBox="0 0 24 24"
						stroke="currentColor"
					>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							stroke-width="2"
							d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
						/>
					</svg>
					<span class="hidden text-xs sm:inline">画像</span>
				{/if}
			</button>

			<button
				type="button"
				onclick={openExtractDialog}
				onmousedown={(e) => e.preventDefault()}
				disabled={!hasSelection}
				class="btn btn-ghost btn-sm tooltip tooltip-bottom gap-1"
				data-tip="選択範囲を新しいノートに切り出す（Ctrl+Shift+X）"
				title="選択範囲をノートに切り出す"
				aria-label="選択範囲を新しいノートに切り出す"
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					class="h-4 w-4"
					fill="none"
					viewBox="0 0 24 24"
					stroke="currentColor"
					aria-hidden="true"
				>
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						stroke-width="2"
						d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"
					/>
				</svg>
				<span class="hidden text-xs sm:inline">切り出し</span>
			</button>

			<button
				type="button"
				onclick={insertTableFromToolbar}
				onmousedown={(e) => e.preventDefault()}
				disabled={!editable}
				class="btn btn-ghost btn-sm tooltip tooltip-bottom gap-1"
				data-tip="表を挿入（3x3）"
				title="表を挿入"
				aria-label="表を挿入"
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					class="h-4 w-4"
					fill="none"
					viewBox="0 0 24 24"
					stroke="currentColor"
					aria-hidden="true"
				>
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						stroke-width="2"
						d="M4 5h16v14H4zM4 10h16M4 15h16M9 5v14M15 5v14"
					/>
				</svg>
				<span class="hidden text-xs sm:inline">表</span>
			</button>

			<span class="text-base-content/40 text-xs"> 画像のペースト・ドロップも対応 </span>
		</div>
		<!-- ファイル選択（非表示） -->
		<input
			bind:this={fileInputEl}
			type="file"
			accept="image/*"
			class="hidden"
			onchange={handleFileInputChange}
		/>
	{/if}

	<div bind:this={element} class="w-full"></div>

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
				title="ブックマークとして貼り付ける"
				aria-label="ブックマークとして貼り付ける"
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
				<span class="text-xs">カードにする</span>
			</button>
		</div>
	{/if}

	<!-- 表の操作バー: カーソルが表のセル内にあるときだけ描画する -->
	{#if editable && tableBar}
		<div
			class="table-ops-bar border-base-300 bg-base-100 fixed z-[90] flex items-center gap-0.5 rounded-lg border px-1 py-0.5 shadow-md"
			style="top: {tableBar.top}px; left: {tableBar.left}px;"
			role="toolbar"
			aria-label="表の操作"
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
					title={op.label}
					aria-label={op.label}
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
					{bt.label}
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
				<h3 id="extract-dialog-title" class="text-base font-bold">選択範囲をノートに切り出す</h3>
				<p class="text-base-content/60 mt-1 text-xs">
					新しいノートを作り、元の場所に埋め込み（![[タイトル]]）を差し込みます。
				</p>
				{#if extractPreview}
					<p
						class="bg-base-200/60 text-base-content/70 mt-3 max-h-24 overflow-y-auto rounded-md px-2 py-1.5 text-xs whitespace-pre-wrap"
					>
						{extractPreview}
					</p>
				{/if}
				<label class="mt-3 block">
					<span class="label-text text-xs">ノートのタイトル</span>
					<input
						bind:this={extractInputEl}
						bind:value={extractTitle}
						class="input input-bordered input-sm mt-1 w-full"
						maxlength="60"
						placeholder="例: ツェッテルカステンの原則"
						aria-label="新しいノートのタイトル"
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
						キャンセル
					</button>
					<button type="submit" class="btn btn-primary btn-sm" disabled={extracting}>
						{#if extracting}<span class="loading loading-spinner loading-xs"></span>{/if}
						切り出す
					</button>
				</div>
			</form>
			<button type="button" class="modal-backdrop" onclick={closeExtractDialog} aria-label="閉じる">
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

	/* Notion風ブロックハンドル */
	:global(.block-drag-handle) {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 22px;
		height: 22px;
		border-radius: 4px;
		color: var(--color-base-content);
		opacity: 0.45;
		cursor: grab;
		transition:
			background-color 0.15s,
			opacity 0.15s;
	}
	:global(.block-drag-handle:hover) {
		background-color: var(--color-base-200);
		opacity: 1;
	}
	:global(.block-drag-handle:active) {
		cursor: grabbing;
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
</style>
