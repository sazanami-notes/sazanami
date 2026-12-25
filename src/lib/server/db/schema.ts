import {
	sqliteTable,
	integer,
	text,
	index,
	uniqueIndex,
	primaryKey,
	customType,
	type AnySQLiteColumn
} from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { ulid } from 'ulid';
// auth-schema.tsから必要なテーブル定義をインポート
import { user, session, account, verification, passkey, twoFactor } from './auth-schema';
// generateSlug のインポートは不要なので削除

// NOTES テーブル
export const notes = sqliteTable(
	'notes',
	{
		id: text('id')
			.notNull()
			.primaryKey()
			.$defaultFn(() => ulid()), // ULIDなどを想定
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		title: text('title').notNull().default('Untitled Note'),
		slug: text('slug').notNull(), // スラッグを追加 (デフォルト値はマイグレーションで処理)
		content: text('content'), // Markdownコンテンツ（content_doc から生成する派生スナップショット。検索・API・エクスポート用）
		contentDoc: text('content_doc'), // 編集の正本: Tiptap/ProseMirror のドキュメントJSON（文字列）
		createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(), // 作成日時 (MSタイムスタンプ)
		updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(), // 更新日時 (MSタイムスタンプ)
		isPublic: integer('is_public', { mode: 'boolean' }).notNull().default(false),
		isPinned: integer('is_pinned', { mode: 'boolean' }).notNull().default(false),
		status: text('status').notNull().default('inbox'), // inbox, box, archived, trash
		resolvedLinks: text('resolved_links'), // WikiLink解決用のタイトル->IDマップ (JSON)
		// Layer 1: 人間が後から追記するコンテキスト（生メモ content とは分離）
		context: text('context'),
		// Layer 2: AI生成の提案（JSON: { summary?, tags?, related? }）※BYOKで生成
		aiSuggestions: text('ai_suggestions'),
		// 出会い（Encounter）機能用: FSRS式の重み付きランダム再提示
		lastEncounteredAt: integer('last_encountered_at', { mode: 'timestamp_ms' }), // 最後に出会いとして表示した日時
		encounterCount: integer('encounter_count').notNull().default(0), // 出会い回数
		encounterBoost: integer('encounter_boost').notNull().default(0), // 未使用（旧フィードバック用。列は残置）
		// リプライ（タイムラインのスレッド表示用）: 親ノートへの参照。親が消えてもメモは残す
		parentId: text('parent_id').references((): AnySQLiteColumn => notes.id, {
			onDelete: 'set null'
		}),
		// 閲覧履歴: ノート詳細を最後に開いた日時（一覧の「閲覧日」ソート用）。
		// 未閲覧は NULL。一覧では COALESCE(last_viewed_at, 0) DESC で末尾に回す。
		lastViewedAt: integer('last_viewed_at', { mode: 'timestamp_ms' })
	},
	(table) => [
		// Boxノートのタイトルはユーザー内で一意にする（WikiLink解決のため）
		// SQLiteのpartial index: status='box' かつ title!='' の場合のみ適用
		uniqueIndex('notes_user_title_box_unique')
			.on(table.userId, table.title)
			.where(sql`${table.status} = 'box' AND ${table.title} != ''`),
		// 一覧・検索・公開プロフィールの主要クエリ用（user_id で絞ってから status / 並び順）
		index('notes_user_status_updated_idx').on(table.userId, table.status, table.updatedAt),
		index('notes_user_updated_idx').on(table.userId, table.updatedAt),
		index('notes_user_public_status_idx').on(table.userId, table.isPublic, table.status),
		index('notes_parent_idx').on(table.parentId)
	]
);

// TAGS テーブル
export const tags = sqliteTable('tags', {
	id: text('id')
		.notNull()
		.primaryKey()
		.$defaultFn(() => ulid()), // ULIDなどを想定
	name: text('name').notNull().unique(), // タグの名前 (ユニーク制約)
	// Boxのタグ絞り込みに出すタグをユーザーが選ぶためのピン留め
	isPinned: integer('is_pinned', { mode: 'boolean' }).notNull().default(false),
	createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull()
});
// インデックスはdrizzle-kitのgenerateで自動生成されることを期待

// NOTE_TAGS テーブル (多対多の中間テーブル)
export const noteTags = sqliteTable(
	'note_tags',
	{
		noteId: text('note_id')
			.notNull()
			.references(() => notes.id, { onDelete: 'cascade' }),
		tagId: text('tag_id')
			.notNull()
			.references(() => tags.id, { onDelete: 'cascade' })
		// 複合主キーはdrizzle-kitに認識させるか、後で定義する
	},
	(table) => [
		index('note_tags_note_idx').on(table.noteId),
		index('note_tags_tag_idx').on(table.tagId)
	]
);

// NOTE_LINKS テーブル (ノート間のリンク)
export const noteLinks = sqliteTable(
	'note_links',
	{
		id: text('id')
			.notNull()
			.primaryKey()
			.$defaultFn(() => ulid()), // ULIDなどを想定
		sourceNoteId: text('source_note_id')
			.notNull()
			.references(() => notes.id, { onDelete: 'cascade' }),
		targetNoteId: text('target_note_id')
			.notNull()
			.references(() => notes.id, { onDelete: 'cascade' }),
		createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull()
	},
	(table) => [
		index('note_links_source_idx').on(table.sourceNoteId),
		index('note_links_target_idx').on(table.targetNoteId)
	]
);

// ATTACHMENTS テーブル
export const attachments = sqliteTable(
	'attachments',
	{
		id: text('id')
			.notNull()
			.primaryKey()
			.$defaultFn(() => ulid()), // ULIDなどを想定
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		fileName: text('file_name').notNull(),
		filePath: text('file_path').notNull(), // S3などの外部ストレージパスやURL
		mimeType: text('mime_type').notNull(),
		fileSize: integer('file_size').notNull(), // バイト単位
		createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull()
	},
	(table) => [
		index('attachments_user_created_idx').on(table.userId, table.createdAt),
		// /uploads の公開判定で file_path を引くため
		index('attachments_file_path_idx').on(table.filePath)
	]
);

// NOTE_ATTACHMENTS テーブル (多対多の中間テーブル)
export const noteAttachments = sqliteTable(
	'note_attachments',
	{
		noteId: text('note_id')
			.notNull()
			.references(() => notes.id, { onDelete: 'cascade' }),
		attachmentId: text('attachment_id')
			.notNull()
			.references(() => attachments.id, { onDelete: 'cascade' })
		// 複合主キーはdrizzle-kitに認識させるか、後で定義する
	},
	(table) => [
		index('note_attachments_note_idx').on(table.noteId),
		index('note_attachments_attachment_idx').on(table.attachmentId)
	]
);

// TIMELINE テーブル
export const timeline = sqliteTable(
	'timeline',
	{
		id: text('id')
			.notNull()
			.primaryKey()
			.$defaultFn(() => ulid()),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		noteId: text('note_id').references(() => notes.id, { onDelete: 'cascade' }),
		type: text('type').notNull(), // e.g., 'note_created', 'note_updated'
		createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
		metadata: text('metadata') // JSON string for extra data
	},
	(table) => [index('timeline_user_created_idx').on(table.userId, table.createdAt)]
);

// インポートした認証関連テーブルを再度エクスポート
export { user, session, account, verification, passkey, twoFactor };

// THEMES テーブル (ユーザー作成テーマ)
export const themes = sqliteTable('themes', {
	id: text('id')
		.notNull()
		.primaryKey()
		.$defaultFn(() => ulid()),
	userId: text('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	primaryColor: text('primary_color'),
	secondaryColor: text('secondary_color'),
	accentColor: text('accent_color'),
	backgroundColor: text('background_color'),
	textColor: text('text_color'),
	// DaisyUIテーマ変数名ベースの色JSON（{ primary: '#...', base100: '#...' }）
	colorsJson: text('colors_json'),
	createdAt: integer('created_at', { mode: 'timestamp_ms' })
		.notNull()
		.$defaultFn(() => new Date()),
	updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
		.notNull()
		.$defaultFn(() => new Date())
});

// USER SETTINGS テーブル (外観設定など)
export const userSettings = sqliteTable('user_settings', {
	userId: text('user_id')
		.notNull()
		.primaryKey()
		.references(() => user.id, { onDelete: 'cascade' }),
	themeMode: text('theme_mode').notNull().default('system'), // 'light', 'dark', 'system'
	lightThemeId: text('light_theme_id').notNull().default('sazanami-days'), // 組み込みテーマ名 or themes.id
	darkThemeId: text('dark_theme_id').notNull().default('sazanami-night'), // 組み込みテーマ名 or themes.id
	font: text('font').notNull().default('Noto Sans'),
	// エディタのブロックハンドル（Notion風ドラッグハンドル）を表示するか
	blockHandleEnabled: integer('block_handle_enabled', { mode: 'boolean' }).notNull().default(true),
	// 配信モード: 検索・リンクパネル・関連ノートに公開ノート（公開かつBox）だけを出す
	broadcastMode: integer('broadcast_mode', { mode: 'boolean' }).notNull().default(false),
	bio: text('bio')
});

// ログインした日（JSTの YYYY-MM-DD）の記録。連続ログイン日数の計算に使う。
// セッション行と違い、ログアウトやセッション期限切れでも消えない。
export const userLoginDays = sqliteTable(
	'user_login_days',
	{
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		date: text('date').notNull(), // JSTの YYYY-MM-DD
		createdAt: integer('created_at', { mode: 'timestamp_ms' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(table) => [primaryKey({ columns: [table.userId, table.date] })]
);

// API TOKENS テーブル（外部API・MCP用の個人アクセストークン）
// 平文トークンは保存せず、SHA-256ハッシュのみを持つ。発行時に一度だけ平文を返す。
export const apiTokens = sqliteTable(
	'api_tokens',
	{
		id: text('id')
			.notNull()
			.primaryKey()
			.$defaultFn(() => ulid()),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		tokenHash: text('token_hash').notNull(),
		prefix: text('prefix').notNull(), // 表示用（例: sznm_a1b2c3d4）
		scopes: text('scopes').notNull().default('read'), // カンマ区切り: read,write
		lastUsedAt: integer('last_used_at', { mode: 'timestamp_ms' }),
		expiresAt: integer('expires_at', { mode: 'timestamp_ms' }),
		revokedAt: integer('revoked_at', { mode: 'timestamp_ms' }),
		createdAt: integer('created_at', { mode: 'timestamp_ms' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(table) => [uniqueIndex('api_tokens_hash_unique').on(table.tokenHash)]
);

// LINK PREVIEWS テーブル（WebブックマークのOGPキャッシュ）
// 同じURLを貼り付けるたびに相手サイトへ取りに行かないよう、取得結果を24時間キャッシュする。
// 本文（notes.content）には保存せず、表示用のメタ情報だけをここに持つ。
// url を主キーにすると別ユーザーの閲覧履歴が混ざる（誰がどのURLを見たか）ため、
// (user_id, url) を一意にしてユーザーごとにキャッシュする。
export const linkPreviews = sqliteTable(
	'link_previews',
	{
		id: text('id')
			.notNull()
			.primaryKey()
			.$defaultFn(() => ulid()),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		// 正規化済みURL（new URL().toString()）
		url: text('url').notNull(),
		title: text('title'),
		description: text('description'),
		imageUrl: text('image_url'),
		siteName: text('site_name'),
		fetchedAt: integer('fetched_at', { mode: 'timestamp_ms' }).notNull()
	},
	(table) => [
		uniqueIndex('link_previews_user_url_unique').on(table.userId, table.url),
		index('link_previews_fetched_idx').on(table.fetchedAt)
	]
);

// NOTE EMBEDDINGS テーブル（意味検索用のベクトル）
// Turso ネイティブのベクトル列（FLOAT8）に qwen3-embedding-8b（1024次元・MRL短縮）の埋め込みを保存する。
// 4096次元FLOAT32のJSONテキスト保存（1件38KB・全1920件で74MB、走査4.3秒）が検索のボトルネックだったため、
// 1024次元×FLOAT8のバイナリ（1件1KB・全件2MB）に変更（走査0.05〜0.17秒・順位はFLOAT32とtop10完全一致を実測）。
// ベクトルは JSON 文字列を SQL 側で vector8(vector32(...)) に変換して受け渡す。
// インデックス（libsql_vector_idx）はマイグレーションSQLで手動作成する。
// 次元は src/lib/server/embedding-text.ts の EMBEDDING_DIM と一致させること。
const float8Vector = customType<{ data: string; driverData: string }>({
	dataType() {
		return 'FLOAT8(1024)';
	}
});

export const noteEmbeddings = sqliteTable('note_embeddings', {
	noteId: text('note_id')
		.notNull()
		.primaryKey()
		.references(() => notes.id, { onDelete: 'cascade' }),
	// 埋め込みを生成したモデル（例: qwen/qwen3-embedding-8b）。乗り換え時の再埋め込み判定に使う
	model: text('model').notNull(),
	// 埋め込み対象テキストの SHA-256（内容が変わっていなければ再計算しない）
	contentHash: text('content_hash').notNull(),
	embedding: float8Vector('embedding').notNull(),
	updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull()
});

/**
 * ユーザーごとのWebhook通知先。
 * URL は Discord の https Webhook のみ（アプリ側で isAllowedWebhookUrl により検証）。
 * 同じユーザーに同じ URL は1件だけ（uniqueIndex）。
 */
export const userWebhooks = sqliteTable(
	'user_webhooks',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		// 任意ラベル（未設定なら null）
		name: text('name'),
		url: text('url').notNull(),
		enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
		createdAt: integer('created_at', { mode: 'timestamp_ms' })
			.default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
			.notNull()
	},
	(table) => [uniqueIndex('user_webhooks_user_url_unique').on(table.userId, table.url)]
);

/** 公開・更新の通知キュー（即送信せず、まとめ配信ジョブが2〜3時間ごとに送る） */
export const noteNotificationQueue = sqliteTable('note_notification_queue', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	noteId: text('note_id')
		.notNull()
		.references(() => notes.id, { onDelete: 'cascade' }),
	// 'published' | 'updated'
	kind: text('kind').notNull(),
	createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
	// 送信済みなら日時、未送信なら NULL
	sentAt: integer('sent_at', { mode: 'timestamp_ms' })
});

/**
 * アプリ内フィードバック（設定画面 /settings/feedback から送信）。
 * page_url は path のみに正規化して保存する（外部URLは保存しない）。
 * 乱用防止のため同一ユーザーの直近 created_at を見てレート制限する。
 */
export const feedback = sqliteTable(
	'feedback',
	{
		id: text('id')
			.notNull()
			.primaryKey()
			.$defaultFn(() => ulid()),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		body: text('body').notNull(),
		pageUrl: text('page_url'),
		createdAt: integer('created_at', { mode: 'timestamp_ms' })
			.notNull()
			.$defaultFn(() => new Date()),
		status: text('status').notNull().default('new')
	},
	(table) => [index('feedback_user_created_idx').on(table.userId, table.createdAt)]
);

/**
 * 招待制ベータ用の招待コード。
 * 発行スクリプト（scripts/invite-codes.ts）から一覧できるよう平文で保持する。
 * 使用回数は登録フック（auth.ts の databaseHooks.user.create.before）で原子的に+1する。
 */
export const inviteCodes = sqliteTable(
	'invite_codes',
	{
		id: text('id')
			.notNull()
			.primaryKey()
			.$defaultFn(() => ulid()),
		code: text('code').notNull(),
		note: text('note'),
		maxUses: integer('max_uses').notNull().default(1),
		usedCount: integer('used_count').notNull().default(0),
		expiresAt: integer('expires_at', { mode: 'timestamp_ms' }),
		createdAt: integer('created_at', { mode: 'timestamp_ms' })
			.notNull()
			.$defaultFn(() => new Date()),
		lastUsedAt: integer('last_used_at', { mode: 'timestamp_ms' }),
		lastUsedByUserId: text('last_used_by_user_id')
	},
	(table) => [uniqueIndex('invite_codes_code_unique').on(table.code)]
);

/**
 * メールアドレス変更の確認リクエスト。
 * 設定画面から変更をリクエストすると、新しいメールアドレスへ確認リンクを送る。
 * トークンは SHA-256 ハッシュのみ保存し、有効期限（1時間）・1回限り・ユーザー紐付けで検証する。
 * リンクを開いて変更が完了したら used_at を立て、旧アドレスへ通知メールを送る（ベストエフォート）。
 */
export const emailChangeRequests = sqliteTable(
	'email_change_requests',
	{
		id: text('id')
			.notNull()
			.primaryKey()
			.$defaultFn(() => ulid()),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		oldEmail: text('old_email').notNull(),
		newEmail: text('new_email').notNull(),
		tokenHash: text('token_hash').notNull(),
		expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
		usedAt: integer('used_at', { mode: 'timestamp_ms' }),
		createdAt: integer('created_at', { mode: 'timestamp_ms' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(table) => [
		uniqueIndex('email_change_requests_token_hash_unique').on(table.tokenHash),
		index('email_change_requests_user_id_idx').on(table.userId)
	]
);
