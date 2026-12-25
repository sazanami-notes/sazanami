-- 0028: ログインした日（JSTのYYYY-MM-DD）の記録。連続ログイン日数の計算用。
-- セッション削除・ログアウトで欠けないよう専用テーブルに1日1行で残す。
CREATE TABLE `user_login_days` (
	`user_id` text NOT NULL,
	`date` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `date`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
