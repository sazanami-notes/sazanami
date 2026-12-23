import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

/**
 * ランディングページ（/）。
 * ログイン済みならアプリ本体（/home）へ送る。未ログインのときだけLPを見せる。
 * ブックマークやPWAの起動URLが / のままだと、毎回LPに着地して「ログインしてない」ように
 * 見えるため（2026-12-12 修正）。
 */
export const load: PageServerLoad = ({ locals }) => {
	if (locals.user) {
		throw redirect(302, '/home');
	}
};
