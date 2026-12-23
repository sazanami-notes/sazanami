import { describe, expect, it } from 'vitest';
import { GET } from '../../../src/routes/robots.txt/+server';

async function getRobots(origin: string) {
	return GET({
		url: new URL(`${origin}/robots.txt`)
	} as unknown as Parameters<typeof GET>[0]);
}

describe('GET /robots.txt', () => {
	it('公開環境では Sitemap 行を origin 付きで返す', async () => {
		const response = await getRobots('https://sazanami.example');
		const body = await response.text();

		expect(response.status).toBe(200);
		expect(body).toContain('Allow: /');
		expect(body).toContain('Sitemap: https://sazanami.example/sitemap.xml');
		expect(body).not.toContain('Disallow: /');
	});

	it('dev/betaホストでは Disallow のみで Sitemap 行を返さない', async () => {
		for (const host of [
			'sazanami-dev.example',
			'dev.sznm.f5.si',
			'dev.sazanami-note.app',
			'beta.sazanami-note.app'
		]) {
			const response = await getRobots(`https://${host}`);
			const body = await response.text();

			expect(body).toContain('Disallow: /');
			expect(body).not.toContain('Sitemap:');
		}
	});
});
