import type { PageServerLoad } from './$types';

/**
 * パスワード再設定画面の「戻る」導線を出し分けるため、
 * ログイン済みかどうかだけを画面へ渡す（ログイン済みなら設定画面へ戻す）。
 */
export const load: PageServerLoad = ({ locals }) => {
	return { signedIn: !!locals.user };
};
