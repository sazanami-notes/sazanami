CREATE TABLE `link_previews` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`url` text NOT NULL,
	`title` text,
	`description` text,
	`image_url` text,
	`site_name` text,
	`fetched_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `link_previews_user_url_unique` ON `link_previews` (`user_id`,`url`);--> statement-breakpoint
CREATE INDEX `link_previews_fetched_idx` ON `link_previews` (`fetched_at`);