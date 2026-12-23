// ロケールを切り替えるクライアント処理。
// POST /api/locale が Cookie を更新し、invalidateAll() で layout load を再実行して
// page.data.locale を更新する（t() は page.data.locale を読むので画面が追従する）。
import { invalidateAll } from '$app/navigation';
import type { Locale } from './index';

export async function setLocale(locale: Locale): Promise<boolean> {
	try {
		const res = await fetch('/api/locale', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ locale })
		});
		if (!res.ok) return false;
		await invalidateAll();
		return true;
	} catch {
		return false;
	}
}
