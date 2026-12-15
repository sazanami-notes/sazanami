-- 0020: 意味検索の埋め込みを 4096次元FLOAT32(JSONテキスト) → 1024次元FLOAT8(バイナリ) に作り直す
-- 1件38KB→1KB（全件74MB→2MB）、vector_top_k の実測 4.3秒→0.05〜0.17秒。全件の再埋め込みが必要。
DROP INDEX IF EXISTS `note_embeddings_vec_idx`;
--> statement-breakpoint
DROP TABLE `note_embeddings`;
--> statement-breakpoint
CREATE TABLE `note_embeddings` (
	`note_id` text PRIMARY KEY NOT NULL,
	`model` text NOT NULL,
	`content_hash` text NOT NULL,
	`embedding` FLOAT8(1024) NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`note_id`) REFERENCES `notes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `note_embeddings_vec_idx` ON `note_embeddings` (libsql_vector_idx(`embedding`));
