import { drizzle } from 'drizzle-orm/libsql';
import { createClient } from '@libsql/client';
import * as schema from '$lib/server/db/schema';

// Create a client for the in-memory database
const client = createClient({ url: 'file::memory:' });
export const db = drizzle(client, { schema });

// Function to create tables from the schema
// NOTE: These CREATE TABLE statements mirror src/lib/server/db/schema.ts
// and src/lib/server/db/auth-schema.ts (see also drizzle/ migrations).
export async function createTables() {
	// Use raw SQL to create tables. This is simpler than using drizzle-kit for tests.
	await client.execute(`
    CREATE TABLE user (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      email_verified INTEGER DEFAULT 0 NOT NULL,
      image TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      two_factor_enabled INTEGER DEFAULT 0,
      username TEXT,
      display_username TEXT
    );
  `);
	await client.execute(`CREATE UNIQUE INDEX user_email_unique ON user (email);`);
	await client.execute(`CREATE UNIQUE INDEX user_username_unique ON user (username);`);
	await client.execute(`
		CREATE TABLE api_tokens (
			id TEXT PRIMARY KEY NOT NULL,
			user_id TEXT NOT NULL,
			name TEXT NOT NULL,
			token_hash TEXT NOT NULL,
			prefix TEXT NOT NULL,
			scopes TEXT DEFAULT 'read' NOT NULL,
			last_used_at INTEGER,
			expires_at INTEGER,
			revoked_at INTEGER,
			created_at INTEGER NOT NULL,
			FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
		);
	`);
	await client.execute(`CREATE UNIQUE INDEX api_tokens_hash_unique ON api_tokens (token_hash);`);
	await client.execute(`
		CREATE TABLE session (
			id TEXT PRIMARY KEY NOT NULL,
			expires_at INTEGER NOT NULL,
			token TEXT NOT NULL,
			created_at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL,
			ip_address TEXT,
			user_agent TEXT,
			user_id TEXT NOT NULL,
			FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
		);
	`);
	await client.execute(`CREATE UNIQUE INDEX session_token_unique ON session (token);`);
	await client.execute(`CREATE INDEX session_userId_idx ON session (user_id);`);
	await client.execute(`
		CREATE TABLE account (
			id TEXT PRIMARY KEY NOT NULL,
			account_id TEXT NOT NULL,
			provider_id TEXT NOT NULL,
			user_id TEXT NOT NULL,
			access_token TEXT,
			refresh_token TEXT,
			id_token TEXT,
			access_token_expires_at INTEGER,
			refresh_token_expires_at INTEGER,
			scope TEXT,
			password TEXT,
			created_at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL,
			FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
		);
	`);
	await client.execute(`CREATE INDEX account_userId_idx ON account (user_id);`);
	await client.execute(`
		CREATE TABLE verification (
			id TEXT PRIMARY KEY NOT NULL,
			identifier TEXT NOT NULL,
			value TEXT NOT NULL,
			expires_at INTEGER NOT NULL,
			created_at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL
		);
	`);
	await client.execute(`CREATE INDEX verification_identifier_idx ON verification (identifier);`);
	await client.execute(`
		CREATE TABLE passkey (
			id TEXT PRIMARY KEY NOT NULL,
			name TEXT,
			public_key TEXT NOT NULL,
			user_id TEXT NOT NULL,
			credential_id TEXT NOT NULL,
			counter INTEGER NOT NULL,
			device_type TEXT NOT NULL,
			backed_up INTEGER NOT NULL,
			transports TEXT,
			created_at INTEGER,
			aaguid TEXT,
			FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
		);
	`);
	await client.execute(`CREATE INDEX passkey_userId_idx ON passkey (user_id);`);
	await client.execute(`CREATE INDEX passkey_credentialID_idx ON passkey (credential_id);`);
	await client.execute(`
		CREATE TABLE two_factor (
			id TEXT PRIMARY KEY NOT NULL,
			secret TEXT NOT NULL,
			backup_codes TEXT NOT NULL,
			user_id TEXT NOT NULL,
			verified INTEGER DEFAULT 1 NOT NULL,
			failed_verification_count INTEGER DEFAULT 0 NOT NULL,
			locked_until INTEGER,
			FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
		);
	`);
	await client.execute(`CREATE INDEX twoFactor_secret_idx ON two_factor (secret);`);
	await client.execute(`CREATE INDEX twoFactor_userId_idx ON two_factor (user_id);`);
	await client.execute(`
    CREATE TABLE notes (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT 'Untitled Note',
      slug TEXT NOT NULL,
      content TEXT,
      content_doc TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      is_public INTEGER DEFAULT 0 NOT NULL,
      is_pinned INTEGER DEFAULT 0 NOT NULL,
      status TEXT DEFAULT 'inbox' NOT NULL,
      resolved_links TEXT,
      last_encountered_at INTEGER,
      encounter_count INTEGER DEFAULT 0 NOT NULL,
      encounter_boost INTEGER DEFAULT 0 NOT NULL,
      context TEXT,
      ai_suggestions TEXT,
      parent_id TEXT,
      last_viewed_at INTEGER,
      FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
    );
  `);
	await client.execute(`
		CREATE UNIQUE INDEX notes_user_title_box_unique ON notes (user_id, title)
		WHERE status = 'box' AND title != '';
	`);
	await client.execute(`
		CREATE TABLE tags (
			id TEXT PRIMARY KEY NOT NULL,
			name TEXT NOT NULL,
			created_at INTEGER NOT NULL,
			is_pinned INTEGER NOT NULL DEFAULT 0
		);
	`);
	await client.execute(`CREATE UNIQUE INDEX tags_name_unique ON tags (name);`);
	await client.execute(`
		CREATE TABLE note_tags (
			note_id TEXT NOT NULL,
			tag_id TEXT NOT NULL,
			PRIMARY KEY (note_id, tag_id),
			FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE,
			FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
		);
	`);
	await client.execute(`
		CREATE TABLE note_links (
			id TEXT PRIMARY KEY NOT NULL,
			source_note_id TEXT NOT NULL,
			target_note_id TEXT NOT NULL,
			created_at INTEGER NOT NULL,
			FOREIGN KEY (source_note_id) REFERENCES notes(id) ON DELETE CASCADE,
			FOREIGN KEY (target_note_id) REFERENCES notes(id) ON DELETE CASCADE
		);
	`);
	await client.execute(`
		CREATE TABLE attachments (
			id TEXT PRIMARY KEY NOT NULL,
			user_id TEXT NOT NULL,
			file_name TEXT NOT NULL,
			file_path TEXT NOT NULL,
			mime_type TEXT NOT NULL,
			file_size INTEGER NOT NULL,
			created_at INTEGER NOT NULL,
			FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
		);
	`);
	await client.execute(`
		CREATE TABLE note_attachments (
			note_id TEXT NOT NULL,
			attachment_id TEXT NOT NULL,
			PRIMARY KEY (note_id, attachment_id),
			FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE,
			FOREIGN KEY (attachment_id) REFERENCES attachments(id) ON DELETE CASCADE
		);
	`);
	await client.execute(`
		CREATE TABLE timeline (
			id TEXT PRIMARY KEY NOT NULL,
			user_id TEXT NOT NULL,
			note_id TEXT,
			type TEXT NOT NULL,
			created_at INTEGER NOT NULL,
			metadata TEXT,
			FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE,
			FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
		);
	`);
	await client.execute(`
		CREATE TABLE themes (
			id TEXT PRIMARY KEY NOT NULL,
			user_id TEXT NOT NULL,
			name TEXT NOT NULL,
			primary_color TEXT,
			secondary_color TEXT,
			accent_color TEXT,
			background_color TEXT,
			text_color TEXT,
			colors_json TEXT,
			created_at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL,
			FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
		);
	`);
	await client.execute(`
		CREATE TABLE user_settings (
			user_id TEXT PRIMARY KEY NOT NULL,
			theme_mode TEXT DEFAULT 'system' NOT NULL,
			light_theme_id TEXT DEFAULT 'sazanami-days' NOT NULL,
			dark_theme_id TEXT DEFAULT 'sazanami-night' NOT NULL,
			font TEXT DEFAULT 'Noto Sans' NOT NULL,
			block_handle_enabled INTEGER DEFAULT 1 NOT NULL,
			broadcast_mode INTEGER DEFAULT 0 NOT NULL,
			bio TEXT,
			FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
		);
	`);
	await client.execute(`
		CREATE TABLE link_previews (
			id TEXT PRIMARY KEY NOT NULL,
			user_id TEXT NOT NULL,
			url TEXT NOT NULL,
			title TEXT,
			description TEXT,
			image_url TEXT,
			site_name TEXT,
			fetched_at INTEGER NOT NULL,
			FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
		);
	`);
	await client.execute(
		`CREATE UNIQUE INDEX link_previews_user_url_unique ON link_previews (user_id, url);`
	);
	await client.execute(`CREATE INDEX link_previews_fetched_idx ON link_previews (fetched_at);`);
	await client.execute(
		`CREATE TABLE user_webhooks (
			id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
			user_id TEXT NOT NULL,
			name TEXT,
			url TEXT NOT NULL,
			enabled INTEGER DEFAULT 1 NOT NULL,
			created_at INTEGER NOT NULL,
			FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
		);`
	);
	await client.execute(
		`CREATE UNIQUE INDEX user_webhooks_user_url_unique ON user_webhooks (user_id, url);`
	);
	await client.execute(
		`CREATE TABLE note_notification_queue (
			id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
			note_id TEXT NOT NULL,
			kind TEXT NOT NULL,
			created_at INTEGER NOT NULL,
			sent_at INTEGER,
			FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
		);`
	);
	await client.execute(
		`CREATE INDEX note_notification_queue_unsent_idx ON note_notification_queue (sent_at, created_at);`
	);
	// 0020 で FLOAT8(1024) に変更されたテーブル。テストではベクトル索引は使わないので
	// libsql_vector_idx は作らない（列定義だけ schema.ts / migration 0020 と揃える）。
	await client.execute(
		`CREATE TABLE note_embeddings (
			note_id TEXT PRIMARY KEY NOT NULL,
			model TEXT NOT NULL,
			content_hash TEXT NOT NULL,
			embedding FLOAT8(1024) NOT NULL,
			updated_at INTEGER NOT NULL,
			FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
		);`
	);
	await client.execute(
		`CREATE TABLE feedback (
			id TEXT PRIMARY KEY NOT NULL,
			user_id TEXT NOT NULL,
			body TEXT NOT NULL,
			page_url TEXT,
			created_at INTEGER NOT NULL,
			status TEXT DEFAULT 'new' NOT NULL,
			FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
		);`
	);
	await client.execute(`CREATE INDEX feedback_user_created_idx ON feedback (user_id, created_at);`);
	await client.execute(`
		CREATE TABLE invite_codes (
			id TEXT PRIMARY KEY NOT NULL,
			code TEXT NOT NULL,
			note TEXT,
			max_uses INTEGER DEFAULT 1 NOT NULL,
			used_count INTEGER DEFAULT 0 NOT NULL,
			expires_at INTEGER,
			created_at INTEGER NOT NULL,
			last_used_at INTEGER,
			last_used_by_user_id TEXT
		);
	`);
	await client.execute(`CREATE UNIQUE INDEX invite_codes_code_unique ON invite_codes (code);`);
	await client.execute(`
		CREATE TABLE email_change_requests (
			id TEXT PRIMARY KEY NOT NULL,
			user_id TEXT NOT NULL,
			old_email TEXT NOT NULL,
			new_email TEXT NOT NULL,
			token_hash TEXT NOT NULL,
			expires_at INTEGER NOT NULL,
			used_at INTEGER,
			created_at INTEGER NOT NULL,
			FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
		);
	`);
	await client.execute(
		`CREATE UNIQUE INDEX email_change_requests_token_hash_unique ON email_change_requests (token_hash);`
	);
	await client.execute(
		`CREATE INDEX email_change_requests_user_id_idx ON email_change_requests (user_id);`
	);
	await client.execute(`
		CREATE TABLE user_login_days (
			user_id TEXT NOT NULL,
			date TEXT NOT NULL,
			created_at INTEGER NOT NULL,
			PRIMARY KEY (user_id, date),
			FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
		);
	`);
}

// Function to drop tables for test cleanup
export async function dropTables() {
	await client.execute(`DROP TABLE IF EXISTS user_login_days;`);
	await client.execute(`DROP TABLE IF EXISTS email_change_requests;`);
	await client.execute(`DROP TABLE IF EXISTS invite_codes;`);
	await client.execute(`DROP TABLE IF EXISTS feedback;`);
	await client.execute(`DROP TABLE IF EXISTS note_embeddings;`);
	await client.execute(`DROP TABLE IF EXISTS note_notification_queue;`);
	await client.execute(`DROP TABLE IF EXISTS user_webhooks;`);
	await client.execute(`DROP TABLE IF EXISTS link_previews;`);
	await client.execute(`DROP TABLE IF EXISTS api_tokens;`);
	await client.execute(`DROP TABLE IF EXISTS user_settings;`);
	await client.execute(`DROP TABLE IF EXISTS themes;`);
	await client.execute(`DROP TABLE IF EXISTS timeline;`);
	await client.execute(`DROP TABLE IF EXISTS note_attachments;`);
	await client.execute(`DROP TABLE IF EXISTS attachments;`);
	await client.execute(`DROP TABLE IF EXISTS note_links;`);
	await client.execute(`DROP TABLE IF EXISTS note_tags;`);
	await client.execute(`DROP TABLE IF EXISTS tags;`);
	await client.execute(`DROP TABLE IF EXISTS notes;`);
	await client.execute(`DROP TABLE IF EXISTS two_factor;`);
	await client.execute(`DROP TABLE IF EXISTS passkey;`);
	await client.execute(`DROP TABLE IF EXISTS verification;`);
	await client.execute(`DROP TABLE IF EXISTS account;`);
	await client.execute(`DROP TABLE IF EXISTS session;`);
	await client.execute(`DROP TABLE IF EXISTS user;`);
}
