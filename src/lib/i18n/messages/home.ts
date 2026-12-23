// 名前空間: home
// ja は現行の日本語文言をそのまま（既定ロケール=ja なので既存の表示・テストを変えない）。
// en は英語 UI の文言。キーは "home." で始める。
import type { MessageDict } from '../index';

export const home: { ja: MessageDict; en: MessageDict } = {
	ja: {
		// タイムライン（/home）
		'home.timeline.title': 'タイムライン',
		'home.timeline.empty': 'タイムラインにはまだ何もありません。',
		'home.timeline.noteLabel': 'メモ',
		'home.timeline.edit': '編集',
		'home.timeline.pin': 'ピン',
		'home.timeline.unpin': 'ピンを外す',
		'home.timeline.moveToBox': 'Boxへ移動',
		'home.timeline.archive': 'アーカイブ',
		'home.timeline.restoreToInbox': '受信箱に戻す',
		'home.timeline.moveToTrash': 'ゴミ箱へ',
		'home.timeline.deletePermanently': '完全に削除',
		'home.timeline.reply': '返信',
		'home.timeline.replyPlaceholder': '返信を書く...',
		'home.timeline.cancel': 'キャンセル',
		'home.timeline.sending': '送信中...',
		'home.timeline.deleteDialogTitle': '削除の確認',
		'home.timeline.deleteDialogMessage':
			'このノートを完全に削除しますか？この操作は取り消せません。',
		'home.timeline.deleteAction': '削除する',

		// ノートカード（TimelinePost / MemoCard 共通）
		'home.card.copyCode': 'コードをコピー',
		'home.card.embed': '埋め込み: {title}',
		'home.card.embedNotFound': 'ノート「{title}」が見つかりませんでした。',
		'home.card.pinned': 'ピン留め中',
		'home.card.editAria': 'メモを編集',

		// クイックキャプチャ
		'home.quickCapture.label': '✍️ クイックキャプチャ',
		'home.quickCapture.markdownOk': 'Markdown可',
		'home.quickCapture.placeholder':
			'今の考えを書く…（**太字**、# 見出し、- リスト、`code`、[リンク](URL)）',
		'home.quickCapture.saving': '保存中...',
		'home.quickCapture.save': '保存',

		// 並び替え
		'home.sort.label': '並び替え',
		'home.sort.updatedDesc': '更新日（新しい順）',
		'home.sort.updatedAsc': '更新日（古い順）',
		'home.sort.createdDesc': '作成日（新しい順）',
		'home.sort.createdAsc': '作成日（古い順）',
		'home.sort.viewedDesc': '閲覧日（新しい順）',
		'home.sort.titleAsc': 'タイトル（A → Z）',
		'home.sort.titleDesc': 'タイトル（Z → A）',

		// ノート一覧（Box）
		'home.box.title': 'ノート一覧',
		'home.box.back': '← 戻る',
		'home.box.archivedLink': '📁 アーカイブ',
		'home.box.deletedLink': '🗑️ 削除済み',
		'home.box.creating': '作成中...',
		'home.box.newNote': '新規ノート作成',
		'home.box.visibilityFilterLabel': '公開範囲で絞り込み',
		'home.box.visibilityAll': 'すべて',
		'home.box.visibilityPublic': '公開',
		'home.box.visibilityPublicTitle': '公開ノートだけを表示',
		'home.box.visibilityPrivate': '非公開',
		'home.box.visibilityPrivateTitle': '非公開ノートだけを表示',
		'home.box.empty': 'メモが見つかりません',
		'home.box.totalAll': '全{total}件',
		'home.box.showing': '{loaded} / {total}件を表示',
		'home.box.loading': '読み込み中…',
		'home.box.loadMore': 'さらに読み込む',
		'home.box.noMoreNotes': '新しいノートが見つかりませんでした',
		'home.box.loadMoreFailed': '追加の読み込みに失敗しました',
		'home.box.untitledTitle': '無題のメモ - {id}',
		'home.box.createFailed': 'メモの作成に失敗しました',

		// アーカイブ済み（Box / アーカイブ / ゴミ箱）
		'home.archive.title': 'アーカイブ',
		'home.archive.empty': 'アーカイブされたノートはありません。',
		'home.boxArchived.title': 'アーカイブ済みのノート',
		'home.boxArchived.empty': 'アーカイブされたメモはありません',
		'home.trash.title': 'ゴミ箱',
		'home.trash.empty': 'ゴミ箱は空です。',
		'home.boxDeleted.title': '削除済みのノート',
		'home.boxDeleted.empty': '削除済みのメモはありません',

		// タスクリスト
		'home.tasklist.title': 'タスクリスト',
		'home.tasklist.incomplete': '未完了のタスク',
		'home.tasklist.incompleteEmpty': '未完了のタスクがあるノートはありません。',
		'home.tasklist.completed': '完了済みのタスク ({count})'
	},
	en: {
		// Timeline (/home)
		'home.timeline.title': 'Timeline',
		'home.timeline.empty': 'Nothing in your timeline yet.',
		'home.timeline.noteLabel': 'Note',
		'home.timeline.edit': 'Edit',
		'home.timeline.pin': 'Pin',
		'home.timeline.unpin': 'Unpin',
		'home.timeline.moveToBox': 'Move to Box',
		'home.timeline.archive': 'Archive',
		'home.timeline.restoreToInbox': 'Move to Inbox',
		'home.timeline.moveToTrash': 'Move to Trash',
		'home.timeline.deletePermanently': 'Delete Permanently',
		'home.timeline.reply': 'Reply',
		'home.timeline.replyPlaceholder': 'Write a reply...',
		'home.timeline.cancel': 'Cancel',
		'home.timeline.sending': 'Sending...',
		'home.timeline.deleteDialogTitle': 'Confirm Deletion',
		'home.timeline.deleteDialogMessage':
			'Delete this note permanently? This action cannot be undone.',
		'home.timeline.deleteAction': 'Delete',

		// Note cards (shared by TimelinePost / MemoCard)
		'home.card.copyCode': 'Copy code',
		'home.card.embed': 'Embed: {title}',
		'home.card.embedNotFound': 'The note "{title}" was not found.',
		'home.card.pinned': 'Pinned',
		'home.card.editAria': 'Edit note',

		// Quick capture
		'home.quickCapture.label': '✍️ Quick Capture',
		'home.quickCapture.markdownOk': 'Markdown supported',
		'home.quickCapture.placeholder':
			'Write what is on your mind… (**bold**, # heading, - list, `code`, [link](URL))',
		'home.quickCapture.saving': 'Saving...',
		'home.quickCapture.save': 'Save',

		// Sort
		'home.sort.label': 'Sort',
		'home.sort.updatedDesc': 'Updated (Newest)',
		'home.sort.updatedAsc': 'Updated (Oldest)',
		'home.sort.createdDesc': 'Created (Newest)',
		'home.sort.createdAsc': 'Created (Oldest)',
		'home.sort.viewedDesc': 'Viewed (Newest)',
		'home.sort.titleAsc': 'Title (A → Z)',
		'home.sort.titleDesc': 'Title (Z → A)',

		// Note list (Box)
		'home.box.title': 'All Notes',
		'home.box.back': '← Back',
		'home.box.archivedLink': '📁 Archived',
		'home.box.deletedLink': '🗑️ Deleted',
		'home.box.creating': 'Creating...',
		'home.box.newNote': 'New Note',
		'home.box.visibilityFilterLabel': 'Filter by visibility',
		'home.box.visibilityAll': 'All',
		'home.box.visibilityPublic': 'Public',
		'home.box.visibilityPublicTitle': 'Show public notes only',
		'home.box.visibilityPrivate': 'Private',
		'home.box.visibilityPrivateTitle': 'Show private notes only',
		'home.box.empty': 'No notes found',
		'home.box.totalAll': '{total} total',
		'home.box.showing': 'Showing {loaded} / {total}',
		'home.box.loading': 'Loading…',
		'home.box.loadMore': 'Load more',
		'home.box.noMoreNotes': 'No new notes were found',
		'home.box.loadMoreFailed': 'Failed to load more notes',
		'home.box.untitledTitle': 'Untitled Note - {id}',
		'home.box.createFailed': 'Failed to create the note',

		// Archived (Box / Archive / Trash)
		'home.archive.title': 'Archive',
		'home.archive.empty': 'There are no archived notes.',
		'home.boxArchived.title': 'Archived Notes',
		'home.boxArchived.empty': 'No archived notes',
		'home.trash.title': 'Trash',
		'home.trash.empty': 'Trash is empty.',
		'home.boxDeleted.title': 'Deleted Notes',
		'home.boxDeleted.empty': 'No deleted notes',

		// Task list
		'home.tasklist.title': 'Task List',
		'home.tasklist.incomplete': 'Open Tasks',
		'home.tasklist.incompleteEmpty': 'There are no notes with open tasks.',
		'home.tasklist.completed': 'Completed Tasks ({count})'
	}
};
