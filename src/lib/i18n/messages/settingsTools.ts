// 名前空間: settingsTools
// ja は現行の日本語文言をそのまま（既定ロケール=ja なので既存の表示・テストを変えない）。
// en は英語 UI の文言。キーは "settingsTools." で始める。
import type { MessageDict } from '../index';

export const settingsTools: { ja: MessageDict; en: MessageDict } = {
	ja: {
		// Webhook 通知設定
		'settingsTools.webhooks.title': '通知',
		'settingsTools.webhooks.description':
			'ノートを公開した時や公開ノートを更新した時に、DiscordのWebhookへ通知を送れます。ここに登録したWebhookには、あなたのノートの通知だけが届きます。未登録の場合は共通の通知先に送られます。',
		'settingsTools.webhooks.addTitle': 'Webhookを追加',
		'settingsTools.webhooks.nameLabel': '名前',
		'settingsTools.webhooks.optional': '（任意）',
		'settingsTools.webhooks.namePlaceholder': '例: 自分用Discord',
		'settingsTools.webhooks.nameHint': '用途が分かる名前を付けてください（60文字以内）',
		'settingsTools.webhooks.urlLabel': 'Webhook URL',
		'settingsTools.webhooks.urlHint':
			'Discordのチャンネル設定「連携サービス」→「ウェブフック」で作成したURL（Discordのみ対応）',
		'settingsTools.webhooks.addButton': '追加する',
		'settingsTools.webhooks.listTitle': '登録済みWebhook',
		'settingsTools.webhooks.empty': 'まだWebhookは登録されていません。',
		'settingsTools.webhooks.unnamed': '（名前なし）',
		'settingsTools.webhooks.enabled': '有効',
		'settingsTools.webhooks.disabled': '無効',
		'settingsTools.webhooks.registeredAt': '登録: {date}',
		'settingsTools.webhooks.testButton': 'テスト送信',
		'settingsTools.webhooks.disableButton': '無効にする',
		'settingsTools.webhooks.enableButton': '有効にする',
		'settingsTools.webhooks.deleteConfirm': 'このWebhookを削除しますか？',
		'settingsTools.webhooks.deleteButton': '削除',
		'settingsTools.webhooks.errUnauthorized': 'ログインが必要です。',
		'settingsTools.webhooks.errNameTooLong': '名前は{max}文字以内で入力してください。',
		'settingsTools.webhooks.errUrlRequired': 'Webhook URLを入力してください。',
		'settingsTools.webhooks.errUrlInvalid':
			'DiscordのWebhook URL（https://discord.com/api/webhooks/...）を入力してください。',
		'settingsTools.webhooks.errUrlNotAllowed': 'Webhook URLが許可されていません。',
		'settingsTools.webhooks.errDuplicate': 'このWebhook URLはすでに登録されています。',
		'settingsTools.webhooks.errCreateFailed':
			'このWebhook URLはすでに登録されているか、登録に失敗しました。',
		'settingsTools.webhooks.createdWithName': 'Webhook「{name}」を追加しました。',
		'settingsTools.webhooks.created': 'Webhookを追加しました。',
		'settingsTools.webhooks.errIdMissing': 'Webhook IDが指定されていません。',
		'settingsTools.webhooks.errNotFound': 'Webhookが見つかりません。',
		'settingsTools.webhooks.errDeleteFailed': 'Webhookの削除に失敗しました。',
		'settingsTools.webhooks.deleted': 'Webhookを削除しました。',
		'settingsTools.webhooks.enabledMessage': 'Webhookを有効にしました。',
		'settingsTools.webhooks.disabledMessage': 'Webhookを無効にしました。',
		'settingsTools.webhooks.errToggleFailed': 'Webhookの切替に失敗しました。',
		'settingsTools.webhooks.errUrlNotAllowedSaved':
			'登録されているWebhook URLが許可されたDiscordのURLではありません。',
		'settingsTools.webhooks.errTestFailed':
			'テスト通知の送信に失敗しました{detail}。URLを確認してください。',
		'settingsTools.webhooks.testSentWithName': 'Webhook「{name}」にテスト通知を送信しました。',
		'settingsTools.webhooks.testSent': 'Webhookにテスト通知を送信しました。',

		// Obsidian インポート
		'settingsTools.import.title': 'Obsidianからインポート',
		'settingsTools.import.descVault': 'ObsidianのVaultをZIPでエクスポートしてインポートできます。',
		'settingsTools.import.descFormats':
			'Markdownファイル（.md）または ZIPファイルに対応しています。',
		'settingsTools.import.descFrontmatter':
			'Frontmatterのタグ・更新日時も取り込み、[[リンク]]は自動で解決されます。',
		'settingsTools.import.intoBoxPrefix': 'インポートされたノートは',
		'settingsTools.import.intoBoxSuffix': ' に保存されます。',
		'settingsTools.import.howToTitle': 'Obsidianからのエクスポート手順',
		'settingsTools.import.step1': 'ObsidianのVaultフォルダを開く',
		'settingsTools.import.step2': 'フォルダ全体（または必要なフォルダ）を選択してZIPに圧縮',
		'settingsTools.import.step3':
			'できあがったZIPファイルをここにドロップするかファイル選択してインポート',
		'settingsTools.import.noteFolderStructure':
			'※ フォルダ構造は無視されます。すべてのMarkdownファイルがBOXにインポートされます。',
		'settingsTools.import.noteSameTitle':
			'※ 同じタイトルのノートが既にある場合はスキップされます。',
		'settingsTools.import.noteLargeFiles':
			'※ 大量のファイルは自動で分割して処理されます（進捗が表示されます）。',
		'settingsTools.import.dropzoneAria': 'ファイルドロップエリア',
		'settingsTools.import.dropHere': 'ここにファイルをドロップ',
		'settingsTools.import.orClick': 'または クリックして選択',
		'settingsTools.import.selectedFiles': '選択されたファイル（{count}件）',
		'settingsTools.import.clear': 'クリア',
		'settingsTools.import.removeAria': '削除',
		'settingsTools.import.importing': 'インポート中...',
		'settingsTools.import.startButton': '📥 インポート開始',
		'settingsTools.import.processing': '処理中...',
		'settingsTools.import.progressCount': '{current} / {total} ノート',
		'settingsTools.import.resultTitle': '✅ インポート完了',
		'settingsTools.import.importedSuccess': 'インポート成功',
		'settingsTools.import.skipped': 'スキップ',
		'settingsTools.import.someFailed': '一部のファイルのインポートに失敗しました:',
		'settingsTools.import.moreErrors': '…ほか {count} 件',
		'settingsTools.import.resultBoxPrefix': 'インポートされたノートは',
		'settingsTools.import.resultBoxSuffix': ' で確認できます。',
		'settingsTools.import.errSelectFiles': 'ファイルを選択またはドロップしてください。',
		'settingsTools.import.errNoMarkdown': 'Markdownファイルが見つかりませんでした。',
		'settingsTools.import.batchFailed': 'バッチ {batch} の処理に失敗: {message}',
		'settingsTools.import.unknownError': '不明なエラー',
		'settingsTools.import.errImportFailed': 'インポート処理中にエラーが発生しました。',

		// エクスポート・バックアップ
		'settingsTools.export.title': 'エクスポート・バックアップ (Export)',
		'settingsTools.export.sectionTitle': 'エクスポート',
		'settingsTools.export.sazanamiFormat': 'Sazanami形式（JSON）',
		'settingsTools.export.sazanamiDesc':
			'全ノートの本文・状態・タグ・公開設定・返信関係をそのまま保存。下のインポートで復元でき、Dev版と本番の行き来やバックアップに使えます。',
		'settingsTools.export.download': 'ダウンロード',
		'settingsTools.export.obsidianFormat': 'Obsidian形式（Markdown ZIP）',
		'settingsTools.export.obsidianDescPrefix':
			'frontmatter付きの .md を1ノート1ファイルで書き出します。画像は',
		'settingsTools.export.obsidianDescSuffix':
			'に同梱し、本文のパスも書き換えます（Obsidianにそのまま置ける形）。',
		'settingsTools.export.errStatus': 'エクスポートに失敗しました（{status}）',
		'settingsTools.export.errNetwork': 'エクスポートに失敗しました（通信エラー）',
		'settingsTools.export.importTitle': 'Sazanami形式インポート（復元・移行）',
		'settingsTools.export.importDescLine1':
			'エクスポートしたJSONを読み込みます。同じIDのノートは上書き、新しいIDは追加。',
		'settingsTools.export.importDescLine2':
			'インポート後、意味検索の埋め込みは必要に応じて再生成してください（検索から再索引）。',
		'settingsTools.export.importButton': 'インポート',
		'settingsTools.export.defaultFail': '失敗',
		'settingsTools.export.errImportNetwork': '通信エラーで失敗しました',
		'settingsTools.export.resultCounts':
			'追加 {imported}件 / 更新 {updated}件 / スキップ {skipped}件 / 失敗 {failed}件',

		// テーマエディタ
		'settingsTools.themeEditor.pageTitle': 'テーマエディタ | Sazanami',
		'settingsTools.themeEditor.back': '← 外観設定に戻る',
		'settingsTools.themeEditor.heading': 'テーマエディタ',
		'settingsTools.themeEditor.description':
			'色を選ぶと右のプレビューが即時に変わります。完了したらテーマJSONをコピーまたはダウンロードして、外観設定の「テーマをJSONで追加」から保存できます。',
		'settingsTools.themeEditor.themeNameLabel': 'テーマ名',
		'settingsTools.themeEditor.themeNamePlaceholder': '例: マイテーマ',
		'settingsTools.themeEditor.defaultThemeName': 'マイテーマ',
		'settingsTools.themeEditor.loadDays': 'Sazanami Days を読み込む',
		'settingsTools.themeEditor.loadNight': 'Sazanami Night を読み込む',
		'settingsTools.themeEditor.resetDefaults': '初期値に戻す',
		'settingsTools.themeEditor.groupBase': 'ベース（背景・文字）',
		'settingsTools.themeEditor.groupPrimary': 'プライマリー / セカンダリー / アクセント',
		'settingsTools.themeEditor.groupNeutral': 'ニュートラル',
		'settingsTools.themeEditor.groupStatus': 'ステータス',
		'settingsTools.themeEditor.pickerAria': '{label} のカラーピッカー',
		'settingsTools.themeEditor.valueAria': '{label} の色の値',
		'settingsTools.themeEditor.invalidColors':
			'色の形式が正しくない項目はプレビューとJSONから除外されます: {keys}',
		'settingsTools.themeEditor.preview': 'プレビュー',
		'settingsTools.themeEditor.sampleCardTitle': 'サンプルカード',
		'settingsTools.themeEditor.sampleCardBody':
			'base-100 のカードに base-content の本文が表示されます。',
		'settingsTools.themeEditor.alertInfo': 'info アラートの例',
		'settingsTools.themeEditor.alertSuccess': 'success アラートの例',
		'settingsTools.themeEditor.alertWarning': 'warning アラートの例',
		'settingsTools.themeEditor.alertError': 'error アラートの例',
		'settingsTools.themeEditor.exampleInput': '入力欄の例',
		'settingsTools.themeEditor.themeJsonTitle': 'テーマJSON',
		'settingsTools.themeEditor.copy': 'コピー',
		'settingsTools.themeEditor.download': 'ダウンロード',
		'settingsTools.themeEditor.copied': 'コピーしました',
		'settingsTools.themeEditor.copyFailed':
			'コピーに失敗しました。JSON欄を選択してコピーしてください。',
		'settingsTools.themeEditor.jsonAria': '生成されたテーマJSON',
		'settingsTools.themeEditor.fileNameHint':
			'ファイル名: {name} ／ 外観設定の「テーマをJSONで追加」に貼り付けるか、このファイルを選択して保存してください。',
		'settingsTools.themeJson.required': 'テーマJSONを入力してください。',
		'settingsTools.themeJson.tooLarge': 'テーマJSONが大きすぎます（64KB以内にしてください）。',
		'settingsTools.themeJson.invalidJson':
			'テーマJSONの形式が正しくありません（JSONとして読み込めません）。',
		'settingsTools.themeJson.notObject': 'テーマJSONはオブジェクト形式で指定してください。',
		'settingsTools.themeJson.nameRequired': 'テーマ名（name）を入力してください。',
		'settingsTools.themeJson.nameTooLong': 'テーマ名は{max}文字以内にしてください。',
		'settingsTools.themeJson.colorsRequired': 'colors オブジェクトを指定してください。',
		'settingsTools.themeJson.colorInvalid':
			'colors.{key} は色の値（例: #336699）で指定してください。',
		'settingsTools.themeJson.colorsEmpty': 'colors に色を1つ以上指定してください。',

		// フィードバック
		'settingsTools.feedback.title': 'フィードバック',
		'settingsTools.feedback.description':
			'Sazanamiへのご意見・改善要望・不具合などをお送りください。',
		'settingsTools.feedback.formTitle': 'フィードバックを送信',
		'settingsTools.feedback.bodyLabel': '内容',
		'settingsTools.feedback.bodyPlaceholder':
			'気づいたことや改善してほしい点を入力してください（4000文字以内）',
		'settingsTools.feedback.counter': '{count} / {max}',
		'settingsTools.feedback.submit': '送信する',
		'settingsTools.feedback.submitting': '送信中...',
		'settingsTools.feedback.sent': 'フィードバックを送信しました。ありがとうございます！',
		'settingsTools.feedback.historyTitle': '最近の送信履歴',
		'settingsTools.feedback.historyEmpty': 'まだフィードバックは送信されていません。',
		'settingsTools.feedback.historyPage': 'ページ: {page}',
		'settingsTools.feedback.errUnauthorized': 'ログインが必要です。',
		'settingsTools.feedback.errInvalid': '入力内容を確認してください。',
		'settingsTools.feedback.errRateLimited':
			'フィードバックは10分に1件まで送信できます。しばらく待ってから再度お試しください。',
		'settingsTools.feedback.errSendFailed': '送信に失敗しました。時間をおいて再度お試しください。'
	},
	en: {
		// Webhook notifications
		'settingsTools.webhooks.title': 'Notifications',
		'settingsTools.webhooks.description':
			'Send notifications to Discord webhooks when you publish a note or update a public note. Webhooks you register here receive notifications only for your notes. If you do not register one, notifications go to a shared destination.',
		'settingsTools.webhooks.addTitle': 'Add a Webhook',
		'settingsTools.webhooks.nameLabel': 'Name',
		'settingsTools.webhooks.optional': '(Optional)',
		'settingsTools.webhooks.namePlaceholder': 'e.g. My Discord',
		'settingsTools.webhooks.nameHint':
			'Give it a name that makes its purpose clear (60 characters max)',
		'settingsTools.webhooks.urlLabel': 'Webhook URL',
		'settingsTools.webhooks.urlHint':
			'The URL created in Discord under Channel Settings → Integrations → Webhooks (Discord only)',
		'settingsTools.webhooks.addButton': 'Add',
		'settingsTools.webhooks.listTitle': 'Registered Webhooks',
		'settingsTools.webhooks.empty': 'No webhooks are registered yet.',
		'settingsTools.webhooks.unnamed': '(Unnamed)',
		'settingsTools.webhooks.enabled': 'Enabled',
		'settingsTools.webhooks.disabled': 'Disabled',
		'settingsTools.webhooks.registeredAt': 'Registered: {date}',
		'settingsTools.webhooks.testButton': 'Send Test',
		'settingsTools.webhooks.disableButton': 'Disable',
		'settingsTools.webhooks.enableButton': 'Enable',
		'settingsTools.webhooks.deleteConfirm': 'Delete this webhook?',
		'settingsTools.webhooks.deleteButton': 'Delete',
		'settingsTools.webhooks.errUnauthorized': 'You must be signed in.',
		'settingsTools.webhooks.errNameTooLong': 'Name must be {max} characters or fewer.',
		'settingsTools.webhooks.errUrlRequired': 'Enter a Webhook URL.',
		'settingsTools.webhooks.errUrlInvalid':
			'Enter a Discord webhook URL (https://discord.com/api/webhooks/...).',
		'settingsTools.webhooks.errUrlNotAllowed': 'This Webhook URL is not allowed.',
		'settingsTools.webhooks.errDuplicate': 'This Webhook URL is already registered.',
		'settingsTools.webhooks.errCreateFailed':
			'This Webhook URL is already registered or registration failed.',
		'settingsTools.webhooks.createdWithName': 'Added webhook "{name}".',
		'settingsTools.webhooks.created': 'Webhook added.',
		'settingsTools.webhooks.errIdMissing': 'No Webhook ID was provided.',
		'settingsTools.webhooks.errNotFound': 'Webhook not found.',
		'settingsTools.webhooks.errDeleteFailed': 'Failed to delete the webhook.',
		'settingsTools.webhooks.deleted': 'Webhook deleted.',
		'settingsTools.webhooks.enabledMessage': 'Webhook enabled.',
		'settingsTools.webhooks.disabledMessage': 'Webhook disabled.',
		'settingsTools.webhooks.errToggleFailed': 'Failed to toggle the webhook.',
		'settingsTools.webhooks.errUrlNotAllowedSaved':
			'The registered Webhook URL is not an allowed Discord URL.',
		'settingsTools.webhooks.errTestFailed':
			'Failed to send the test notification{detail}. Check the URL.',
		'settingsTools.webhooks.testSentWithName': 'Sent a test notification to webhook "{name}".',
		'settingsTools.webhooks.testSent': 'Sent a test notification to the webhook.',

		// Obsidian import
		'settingsTools.import.title': 'Import from Obsidian',
		'settingsTools.import.descVault':
			'You can import an Obsidian vault by exporting it as a ZIP archive.',
		'settingsTools.import.descFormats': 'Markdown (.md) and ZIP files are supported.',
		'settingsTools.import.descFrontmatter':
			'Frontmatter tags and updated dates are imported, and [[links]] are resolved automatically.',
		'settingsTools.import.intoBoxPrefix': 'Imported notes are saved to',
		'settingsTools.import.intoBoxSuffix': '.',
		'settingsTools.import.howToTitle': 'Exporting from Obsidian',
		'settingsTools.import.step1': 'Open your Obsidian vault folder',
		'settingsTools.import.step2':
			'Select the entire folder (or the folders you need) and compress it into a ZIP archive',
		'settingsTools.import.step3':
			'Drop the resulting ZIP file here, or choose it to start the import',
		'settingsTools.import.noteFolderStructure':
			'Note: Folder structure is ignored. All Markdown files are imported into BOX.',
		'settingsTools.import.noteSameTitle':
			'Note: Notes with the same title are skipped if they already exist.',
		'settingsTools.import.noteLargeFiles':
			'Note: Large imports are split and processed automatically (progress is shown).',
		'settingsTools.import.dropzoneAria': 'File Drop Area',
		'settingsTools.import.dropHere': 'Drop files here',
		'settingsTools.import.orClick': 'or click to select',
		'settingsTools.import.selectedFiles': 'Selected files ({count})',
		'settingsTools.import.clear': 'Clear',
		'settingsTools.import.removeAria': 'Remove',
		'settingsTools.import.importing': 'Importing...',
		'settingsTools.import.startButton': '📥 Start Import',
		'settingsTools.import.processing': 'Processing...',
		'settingsTools.import.progressCount': '{current} / {total} notes',
		'settingsTools.import.resultTitle': '✅ Import Complete',
		'settingsTools.import.importedSuccess': 'Imported',
		'settingsTools.import.skipped': 'Skipped',
		'settingsTools.import.someFailed': 'Some files failed to import:',
		'settingsTools.import.moreErrors': '…and {count} more',
		'settingsTools.import.resultBoxPrefix': 'Imported notes can be viewed in',
		'settingsTools.import.resultBoxSuffix': '.',
		'settingsTools.import.errSelectFiles': 'Select or drop files to import.',
		'settingsTools.import.errNoMarkdown': 'No Markdown files were found.',
		'settingsTools.import.batchFailed': 'Batch {batch} failed: {message}',
		'settingsTools.import.unknownError': 'Unknown error',
		'settingsTools.import.errImportFailed': 'An error occurred during the import.',

		// Export and backup
		'settingsTools.export.title': 'Export & Backup',
		'settingsTools.export.sectionTitle': 'Export',
		'settingsTools.export.sazanamiFormat': 'Sazanami Format (JSON)',
		'settingsTools.export.sazanamiDesc':
			'Saves all notes with their content, status, tags, visibility, and reply relationships as-is. Restore them with the import below for backups or moving between Dev and production.',
		'settingsTools.export.download': 'Download',
		'settingsTools.export.obsidianFormat': 'Obsidian Format (Markdown ZIP)',
		'settingsTools.export.obsidianDescPrefix':
			'Exports one .md file per note with frontmatter. Images are bundled in',
		'settingsTools.export.obsidianDescSuffix':
			'and image paths in note content are rewritten (ready to use directly in Obsidian).',
		'settingsTools.export.errStatus': 'Export failed ({status})',
		'settingsTools.export.errNetwork': 'Export failed (network error)',
		'settingsTools.export.importTitle': 'Sazanami Format Import (Restore / Migration)',
		'settingsTools.export.importDescLine1':
			'Load an exported JSON file. Notes with the same ID are overwritten, and new IDs are added.',
		'settingsTools.export.importDescLine2':
			'After importing, regenerate semantic search embeddings if needed (re-index from Search).',
		'settingsTools.export.importButton': 'Import',
		'settingsTools.export.defaultFail': 'Failed',
		'settingsTools.export.errImportNetwork': 'Failed due to a network error',
		'settingsTools.export.resultCounts':
			'Added {imported} / Updated {updated} / Skipped {skipped} / Failed {failed}',

		// Theme editor
		'settingsTools.themeEditor.pageTitle': 'Theme Editor | Sazanami',
		'settingsTools.themeEditor.back': '← Back to Appearance Settings',
		'settingsTools.themeEditor.heading': 'Theme Editor',
		'settingsTools.themeEditor.description':
			'Choosing colors updates the preview on the right instantly. When you are done, copy or download the theme JSON and save it from "Add Theme from JSON" in Appearance settings.',
		'settingsTools.themeEditor.themeNameLabel': 'Theme Name',
		'settingsTools.themeEditor.themeNamePlaceholder': 'e.g. My Theme',
		'settingsTools.themeEditor.defaultThemeName': 'My Theme',
		'settingsTools.themeEditor.loadDays': 'Load Sazanami Days',
		'settingsTools.themeEditor.loadNight': 'Load Sazanami Night',
		'settingsTools.themeEditor.resetDefaults': 'Reset to Defaults',
		'settingsTools.themeEditor.groupBase': 'Base (Background & Text)',
		'settingsTools.themeEditor.groupPrimary': 'Primary / Secondary / Accent',
		'settingsTools.themeEditor.groupNeutral': 'Neutral',
		'settingsTools.themeEditor.groupStatus': 'Status',
		'settingsTools.themeEditor.pickerAria': '{label} color picker',
		'settingsTools.themeEditor.valueAria': '{label} color value',
		'settingsTools.themeEditor.invalidColors':
			'Invalid color values are excluded from the preview and JSON: {keys}',
		'settingsTools.themeEditor.preview': 'Preview',
		'settingsTools.themeEditor.sampleCardTitle': 'Sample Card',
		'settingsTools.themeEditor.sampleCardBody':
			'Body text in base-content is shown on a base-100 card.',
		'settingsTools.themeEditor.alertInfo': 'Example info alert',
		'settingsTools.themeEditor.alertSuccess': 'Example success alert',
		'settingsTools.themeEditor.alertWarning': 'Example warning alert',
		'settingsTools.themeEditor.alertError': 'Example error alert',
		'settingsTools.themeEditor.exampleInput': 'Example input',
		'settingsTools.themeEditor.themeJsonTitle': 'Theme JSON',
		'settingsTools.themeEditor.copy': 'Copy',
		'settingsTools.themeEditor.download': 'Download',
		'settingsTools.themeEditor.copied': 'Copied',
		'settingsTools.themeEditor.copyFailed':
			'Copy failed. Select the JSON field and copy it manually.',
		'settingsTools.themeEditor.jsonAria': 'Generated theme JSON',
		'settingsTools.themeEditor.fileNameHint':
			'File name: {name} / Paste it into "Add Theme from JSON" in Appearance settings, or select this file to save it.',
		'settingsTools.themeJson.required': 'Enter theme JSON.',
		'settingsTools.themeJson.tooLarge': 'Theme JSON is too large (must be within 64KB).',
		'settingsTools.themeJson.invalidJson': 'Theme JSON is malformed (could not parse as JSON).',
		'settingsTools.themeJson.notObject': 'Theme JSON must be an object.',
		'settingsTools.themeJson.nameRequired': 'Enter a theme name (name).',
		'settingsTools.themeJson.nameTooLong': 'Theme name must be {max} characters or fewer.',
		'settingsTools.themeJson.colorsRequired': 'Specify a colors object.',
		'settingsTools.themeJson.colorInvalid': 'colors.{key} must be a color value (e.g. #336699).',
		'settingsTools.themeJson.colorsEmpty': 'Specify at least one color in colors.',

		// Feedback
		'settingsTools.feedback.title': 'Feedback',
		'settingsTools.feedback.description':
			'Send us your thoughts, feature requests, or bug reports about Sazanami.',
		'settingsTools.feedback.formTitle': 'Send Feedback',
		'settingsTools.feedback.bodyLabel': 'Message',
		'settingsTools.feedback.bodyPlaceholder':
			'Tell us what you noticed or what could be improved (up to 4000 characters)',
		'settingsTools.feedback.counter': '{count} / {max}',
		'settingsTools.feedback.submit': 'Send',
		'settingsTools.feedback.submitting': 'Sending...',
		'settingsTools.feedback.sent': 'Feedback sent. Thank you!',
		'settingsTools.feedback.historyTitle': 'Recent Submissions',
		'settingsTools.feedback.historyEmpty': 'No feedback sent yet.',
		'settingsTools.feedback.historyPage': 'Page: {page}',
		'settingsTools.feedback.errUnauthorized': 'You need to sign in.',
		'settingsTools.feedback.errInvalid': 'Check your input and try again.',
		'settingsTools.feedback.errRateLimited':
			'You can send feedback once every 10 minutes. Please wait a bit and try again.',
		'settingsTools.feedback.errSendFailed': 'Failed to send. Please try again later.'
	}
};
