-- メールアドレス変更の確認リクエスト（トークンはSHA-256ハッシュで保存）
CREATE TABLE `email_change_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`old_email` text NOT NULL,
	`new_email` text NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE UNIQUE INDEX `email_change_requests_token_hash_unique` ON `email_change_requests` (`token_hash`);
--> statement-breakpoint
CREATE INDEX `email_change_requests_user_id_idx` ON `email_change_requests` (`user_id`);
