import { describe, expect, it, vi } from 'vitest';
import { changeLocaleAndReturn, type LocaleSwitchDeps } from '$lib/i18n/switch';

function deps(overrides: Partial<LocaleSwitchDeps> = {}): LocaleSwitchDeps {
	return {
		switchLocale: vi.fn(async () => true),
		canGoBack: () => false,
		goBack: vi.fn(),
		goHome: vi.fn(async () => {}),
		...overrides
	};
}

describe('changeLocaleAndReturn（言語切替メニューの切替処理）', () => {
	it('選んだロケールを保存し、履歴が無ければ /home へ移動する', async () => {
		const d = deps();
		const ok = await changeLocaleAndReturn('ko', d);

		expect(ok).toBe(true);
		expect(d.switchLocale).toHaveBeenCalledWith('ko');
		expect(d.goBack).not.toHaveBeenCalled();
		expect(d.goHome).toHaveBeenCalledTimes(1);
	});

	it('履歴がある時は元の画面へ戻る（/home には移動しない）', async () => {
		const d = deps({ canGoBack: () => true });
		const ok = await changeLocaleAndReturn('es', d);

		expect(ok).toBe(true);
		expect(d.switchLocale).toHaveBeenCalledWith('es');
		expect(d.goBack).toHaveBeenCalledTimes(1);
		expect(d.goHome).not.toHaveBeenCalled();
	});

	it('切り替えに失敗したら移動せず false を返す', async () => {
		const d = deps({ switchLocale: vi.fn(async () => false), canGoBack: () => true });
		const ok = await changeLocaleAndReturn('zh-TW', d);

		expect(ok).toBe(false);
		expect(d.goBack).not.toHaveBeenCalled();
		expect(d.goHome).not.toHaveBeenCalled();
	});
});
