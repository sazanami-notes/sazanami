// 名前空間: core
// ja は現行の日本語文言をそのまま（既定ロケール=ja なので既存の表示・テストを変えない）。
// en は英語 UI の文言。キーは "core." で始める。
import type { MessageDict } from '../index';

export const core: { ja: MessageDict; en: MessageDict } = {
	ja: {
		'core.locale.label': '表示言語',
		'core.locale.japanese': '日本語',
		'core.locale.english': 'English',
		'core.locale.japaneseShort': 'あ',
		'core.locale.englishShort': 'EN',

		// ナビゲーション（サイドバー / ボトムナビ）
		'core.nav.timeline': 'タイムライン',
		'core.nav.encounters': '出会い',
		'core.nav.boxList': 'ノート一覧',
		'core.nav.tags': 'タグ',
		'core.nav.search': '検索',
		'core.nav.tasklist': 'タスクリスト',
		'core.nav.archive': 'アーカイブ',
		'core.nav.trash': 'ゴミ箱',
		'core.nav.media': 'メディア',
		'core.nav.account': 'アカウント設定',
		'core.nav.appearance': '外観設定',
		'core.nav.import': 'インポート',
		'core.nav.feedback': 'フィードバック',
		'core.nav.task': 'タスク',
		'core.nav.box': 'Box',

		// サイドバー
		'core.sidebar.collapse': '折りたたむ',
		'core.sidebar.expandAria': 'サイドバーを開く',
		'core.sidebar.collapseAria': 'サイドバーを折りたたむ',
		'core.sidebar.closeOverlay': 'close sidebar',
		'core.sidebar.themeMode': 'テーマモード',
		'core.sidebar.themeSystem': 'システム同期 (System)',
		'core.sidebar.themeLight': 'ライト (Light)',
		'core.sidebar.themeDark': 'ダーク (Dark)',
		'core.sidebar.waveSound': 'Wave Sound',
		'core.sidebar.signOut': 'Sign out',
		'core.sidebar.signIn': 'Sign in',

		// レイアウト共通
		'core.layout.createNote': 'Create Note',
		'core.layout.loading': '読み込み中',
		'core.layout.syncSuccess': 'オフライン中の変更を {count} 件同期しました',
		'core.layout.syncFailed': '同期に失敗した変更があります（再送を待っています）',

		// ヘッダー
		'core.header.openMenu': 'Open menu',
		'core.header.searchPlaceholder': 'Search',
		'core.header.searching': '検索中...',
		'core.header.noSuggestions': '一致するメモはありません',
		'core.header.userProfile': 'User profile',

		// フッター（モバイル用ボトムナビ）
		'core.footer.navLabel': 'メインナビゲーション',

		// ノートモーダル
		'core.noteModal.titlePlaceholder': 'タイトル',
		'core.noteModal.addTitle': 'Add title',
		'core.noteModal.saving': '保存中...',
		'core.noteModal.saved': '保存しました',
		'core.noteModal.offline': 'オフライン保存（未同期）',
		'core.noteModal.saveError': '保存に失敗しました',
		'core.noteModal.close': '閉じる',
		'core.noteModal.backdropClose': 'close',

		// API ドキュメント
		'core.docs.title': 'Sazanami API v1 ドキュメント',
		'core.docs.metaDescription': 'Sazanami API v1（外部クライアント向け公開API）のリファレンス',
		'core.docs.subtitle':
			'外部クライアント（MCP・スクリプト・モバイルアプリ）向け公開APIのリファレンス',
		'core.docs.loadErrorTitle': 'APIドキュメントを読み込めませんでした',
		'core.docs.loadErrorPrefix': 'CDN（jsDelivr）に接続できない可能性があります。仕様JSONは',
		'core.docs.loadErrorSuffix': 'から直接取得できます。',
		'core.docs.loading': 'APIドキュメントを読み込み中…',
		'core.docs.noscriptPrefix': 'APIドキュメントの表示にはJavaScriptが必要です。仕様JSONは',
		'core.docs.noscriptSuffix': 'から取得できます。',

		// 遅延読み込みエディタ
		'core.lazyEditor.placeholder': 'Write something...',
		'core.lazyEditor.hint': 'Enterで改行・Ctrl+Enterで保存'
	},
	en: {
		'core.locale.label': 'Display language',
		'core.locale.japanese': '日本語',
		'core.locale.english': 'English',
		'core.locale.japaneseShort': 'JA',
		'core.locale.englishShort': 'EN',

		// Navigation (sidebar / bottom nav)
		'core.nav.timeline': 'Timeline',
		'core.nav.encounters': 'Encounters',
		'core.nav.boxList': 'All Notes',
		'core.nav.tags': 'Tags',
		'core.nav.search': 'Search',
		'core.nav.tasklist': 'Task List',
		'core.nav.archive': 'Archive',
		'core.nav.trash': 'Trash',
		'core.nav.media': 'Media',
		'core.nav.account': 'Account Settings',
		'core.nav.appearance': 'Appearance',
		'core.nav.import': 'Import',
		'core.nav.feedback': 'Feedback',
		'core.nav.task': 'Tasks',
		'core.nav.box': 'Box',

		// Sidebar
		'core.sidebar.collapse': 'Collapse',
		'core.sidebar.expandAria': 'Expand sidebar',
		'core.sidebar.collapseAria': 'Collapse sidebar',
		'core.sidebar.closeOverlay': 'Close sidebar',
		'core.sidebar.themeMode': 'Theme mode',
		'core.sidebar.themeSystem': 'System',
		'core.sidebar.themeLight': 'Light',
		'core.sidebar.themeDark': 'Dark',
		'core.sidebar.waveSound': 'Wave Sound',
		'core.sidebar.signOut': 'Sign out',
		'core.sidebar.signIn': 'Sign in',

		// Shared layout
		'core.layout.createNote': 'Create Note',
		'core.layout.loading': 'Loading',
		'core.layout.syncSuccess': 'Synced {count} offline changes',
		'core.layout.syncFailed': 'Some changes failed to sync (waiting to retry)',

		// Header
		'core.header.openMenu': 'Open menu',
		'core.header.searchPlaceholder': 'Search',
		'core.header.searching': 'Searching...',
		'core.header.noSuggestions': 'No matching notes',
		'core.header.userProfile': 'User profile',

		// Footer (mobile bottom nav)
		'core.footer.navLabel': 'Main navigation',

		// Note modal
		'core.noteModal.titlePlaceholder': 'Title',
		'core.noteModal.addTitle': 'Add title',
		'core.noteModal.saving': 'Saving...',
		'core.noteModal.saved': 'Saved',
		'core.noteModal.offline': 'Saved offline (not synced)',
		'core.noteModal.saveError': 'Failed to save',
		'core.noteModal.close': 'Close',
		'core.noteModal.backdropClose': 'Close',

		// API docs
		'core.docs.title': 'Sazanami API v1 Documentation',
		'core.docs.metaDescription': 'Reference for Sazanami API v1 (public API for external clients)',
		'core.docs.subtitle':
			'Reference for the public API for external clients (MCP, scripts, and mobile apps)',
		'core.docs.loadErrorTitle': 'Could not load the API documentation',
		'core.docs.loadErrorPrefix':
			'Could not connect to the CDN (jsDelivr). You can get the spec JSON directly from',
		'core.docs.loadErrorSuffix': '.',
		'core.docs.loading': 'Loading API documentation…',
		'core.docs.noscriptPrefix':
			'Viewing the API documentation requires JavaScript. You can get the spec JSON from',
		'core.docs.noscriptSuffix': '.',

		// Lazy editor
		'core.lazyEditor.placeholder': 'Write something...',
		'core.lazyEditor.hint': 'Enter for a newline · Ctrl+Enter to save'
	}
};
