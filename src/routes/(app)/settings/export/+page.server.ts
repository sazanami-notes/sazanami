import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// インポートとエクスポートは /settings/import に統合した。
// 旧URL（ブックマーク等）は統合ページへ恒久リダイレクトする。
export const load: PageServerLoad = () => {
	throw redirect(301, '/settings/import');
};
