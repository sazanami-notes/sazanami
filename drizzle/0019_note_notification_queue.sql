-- 0019: 通知を即送信せずキューに積み、まとめ配信（2〜3時間おき）で送る
CREATE TABLE `note_notification_queue` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`note_id` text NOT NULL,
	`kind` text NOT NULL,
	`created_at` integer NOT NULL,
	`sent_at` integer,
	FOREIGN KEY (`note_id`) REFERENCES `notes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `note_notification_queue_unsent_idx` ON `note_notification_queue` (`sent_at`,`created_at`);
