import { describe, it, expect } from 'vitest';
import { isRedirect } from '@sveltejs/kit';

import { load } from '../../src/routes/(standalone)/+page.server';

/**
 * `/` は未ログインならLP、ログイン済みなら /home へ。
 * ブックマークから開いた時にLPへ着地して「ログアウトした」ように見えるのを防ぐ。
 */
const callLoad = (user: unknown): unknown => {
	const event = { locals: { user, session: null } };
	try {
		return load(event as never);
	} catch (error) {
		return error;
	}
};

describe('ランディングページの振り分け', () => {
	it('ログイン済みなら /home へ302', () => {
		const result = callLoad({ id: 'u1', email: 'a@example.com' });
		expect(isRedirect(result)).toBe(true);
		expect((result as { location: string }).location).toBe('/home');
		expect((result as { status: number }).status).toBe(302);
	});

	it('未ログインなら何も返さない（LPを表示）', () => {
		expect(callLoad(null)).toBeUndefined();
	});
});
