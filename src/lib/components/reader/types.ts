/**
 * 読者向けヘッダーに出す著者情報。
 * 公開ノート（/p/[id]）とプロフィール（/[username]）で共通に使う。
 */
export type ReaderAuthor = {
	id: string;
	name: string | null;
	username: string | null;
	image: string | null;
};
