import { describe, expect, it } from 'vitest';
import { createInviteToken, verifyInviteToken } from '$lib/server/invite';

describe('招待Cookieトークンの署名検証', () => {
	const secret = 'unit-test-secret';

	it('発行したトークンを検証すると元のコードが取れる', async () => {
		const token = await createInviteToken('SZNM-ABCD-EFGH-JKLM', secret);
		expect(await verifyInviteToken(token, secret)).toEqual({ code: 'SZNM-ABCD-EFGH-JKLM' });
	});

	it('別の秘密鍵では検証できない', async () => {
		const token = await createInviteToken('SZNM-ABCD-EFGH-JKLM', secret);
		expect(await verifyInviteToken(token, 'another-secret')).toBeNull();
	});

	it('改ざんされたトークンは拒否する', async () => {
		const token = await createInviteToken('SZNM-ABCD-EFGH-JKLM', secret);
		const [code, exp, sig] = token.split('.');
		const forgedCode = btoa('SZNM-ZZZZ-ZZZZ-ZZZZ').replace(/=+$/g, '');
		expect(await verifyInviteToken(`${forgedCode}.${exp}.${sig}`, secret)).toBeNull();
		expect(await verifyInviteToken(`${code}.${Number(exp) + 60}.${sig}`, secret)).toBeNull();
		expect(await verifyInviteToken('not-a-token', secret)).toBeNull();
	});

	it('期限切れのトークンは拒否する', async () => {
		const expiredAt = Date.now() - 1_000;
		const token = await createInviteToken('SZNM-ABCD-EFGH-JKLM', secret, 600, expiredAt - 600_000);
		expect(await verifyInviteToken(token, secret)).toBeNull();
	});
});
