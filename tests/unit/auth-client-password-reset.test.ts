import { afterEach, describe, expect, it, vi } from 'vitest';

// パスワード再設定のPOST先が存在しない /api/auth/email-password/... ではなく
// better-auth のコアエンドポイント（/api/auth/reset-password・/request-password-reset）に
// なることを固定する回帰テスト。
// better-auth のクライアントは生成時に fetch を掴むため、差し替えてから動的importする。
describe('auth-client のパスワード再設定エンドポイント', () => {
	const originalFetch = globalThis.fetch;

	afterEach(() => {
		globalThis.fetch = originalFetch;
		vi.resetModules();
	});

	async function loadClientWithCapturedFetch() {
		const calls: string[] = [];
		globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
			const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
			calls.push(url);
			return new Response(JSON.stringify({ status: true }), {
				status: 200,
				headers: { 'content-type': 'application/json' }
			});
		}) as unknown as typeof fetch;
		vi.resetModules();
		const mod = await import('$lib/auth-client');
		return { mod, calls };
	}

	it('resetPassword は POST /api/auth/reset-password に送る', async () => {
		const { mod, calls } = await loadClientWithCapturedFetch();
		await mod.resetPassword({ newPassword: 'new-password-123', token: 'reset-token' });

		expect(calls.length).toBe(1);
		expect(calls[0]).toMatch(/\/api\/auth\/reset-password$/);
		expect(calls[0]).not.toContain('email-password');
	});

	it('requestPasswordReset は POST /api/auth/request-password-reset に送る', async () => {
		const { mod, calls } = await loadClientWithCapturedFetch();
		await mod.requestPasswordReset({
			email: 'mizuki@example.com',
			redirectTo: '/reset-password'
		});

		expect(calls.length).toBe(1);
		expect(calls[0]).toMatch(/\/api\/auth\/request-password-reset$/);
		expect(calls[0]).not.toContain('email-password');
	});

	it('壊れた emailPassword エクスポートは持たない', async () => {
		const { mod } = await loadClientWithCapturedFetch();
		expect('emailPassword' in mod).toBe(false);
	});
});
