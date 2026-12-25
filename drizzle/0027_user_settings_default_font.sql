-- 0027: 既定フォントを Noto Sans（全言語フォールバック）に変更する
-- SQLite は ALTER COLUMN SET DEFAULT を持たないため、テーブルを作り直して既定値を差し替える。
-- 既存行の font 値はそのまま移す（明示的に sans-serif / serif / monospace を選んだ人は変えない）。
CREATE TABLE `__new_user_settings` (
	`user_id` text PRIMARY KEY NOT NULL,
	`theme_mode` text DEFAULT 'system' NOT NULL,
	`light_theme_id` text DEFAULT 'sazanami-days' NOT NULL,
	`dark_theme_id` text DEFAULT 'sazanami-night' NOT NULL,
	`font` text DEFAULT 'Noto Sans' NOT NULL,
	`block_handle_enabled` integer DEFAULT true NOT NULL,
	`broadcast_mode` integer DEFAULT false NOT NULL,
	`bio` text,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_user_settings` (`user_id`, `theme_mode`, `light_theme_id`, `dark_theme_id`, `font`, `block_handle_enabled`, `broadcast_mode`, `bio`)
	SELECT `user_id`, `theme_mode`, `light_theme_id`, `dark_theme_id`, `font`, `block_handle_enabled`, `broadcast_mode`, `bio` FROM `user_settings`;
--> statement-breakpoint
DROP TABLE `user_settings`;
--> statement-breakpoint
ALTER TABLE `__new_user_settings` RENAME TO `user_settings`;
