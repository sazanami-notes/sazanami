// サインアップ前の招待コード確認（/api/invite/redeem）をクライアントから呼ぶヘルパー。
export type RedeemResult = 'ok' | 'invalid' | 'failed';

export async function redeemInviteCode(code: string): Promise<RedeemResult> {
	try {
		const response = await fetch('/api/invite/redeem', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ code })
		});
		if (response.ok) return 'ok';
		return response.status === 400 ? 'invalid' : 'failed';
	} catch {
		return 'failed';
	}
}
