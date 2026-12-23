-- 0018: 埋め込みモデルを qwen/qwen3-embedding-8b（4096次元）へ切り替える。
--
-- note_embeddings は「ノート本文から再生成できる派生データ」であり、
-- 既存ベクトルは 1024次元（bge-m3）で 4096次元の列にはそのまま入らない。
-- 次元変更は ALTER では表現できないため、テーブルごと DROP → CREATE で作り直す。
-- 移行（コピー）はせず、scripts/backfill-note-embeddings.ts で再埋め込みして復元する。
-- 再埋め込みが済むまでの間、そのノートは意味検索に出ないだけ（ノート本体は無傷）。
DROP INDEX IF EXISTS `note_embeddings_vec_idx`;--> statement-breakpoint
DROP TABLE IF EXISTS `note_embeddings`;--> statement-breakpoint
CREATE TABLE `note_embeddings` (
	`note_id` text PRIMARY KEY NOT NULL,
	`model` text NOT NULL,
	`content_hash` text NOT NULL,
	`embedding` FLOAT32(4096) NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`note_id`) REFERENCES `notes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `note_embeddings_vec_idx` ON `note_embeddings` (libsql_vector_idx(`embedding`));
