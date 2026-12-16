-- 0021: ノート本文の正本をTiptapのJSONドキュメント（content_doc）にし、contentはMarkdown派生として残す
ALTER TABLE `notes` ADD `content_doc` text;
