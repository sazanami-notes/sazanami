import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { createRawSnippet } from 'svelte';
import type { Component } from 'svelte';

vi.mock('$app/environment', () => ({
	browser: false,
	dev: false,
	building: false,
	version: ''
}));

vi.mock('$app/state', () => ({
	page: {
		url: new URL('https://sazanami.example/'),
		data: { locale: 'ja' }
	}
}));

import RootLayout from '../../../src/routes/+layout.svelte';
import PublicNotePage from '../../../src/routes/p/[id]/+page.svelte';
import ProfilePage from '../../../src/routes/(reader)/[username]/+page.svelte';
import LandingPage from '../../../src/routes/(standalone)/+page.svelte';

const children = createRawSnippet(() => ({
	render: () => '<p>本文</p>'
}));

const ORIGIN = 'https://sazanami.example';

type JsonLd = Record<string, unknown>;

/** head から application/ld+json の script を全部取り出して JSON として読む。 */
function extractJsonLd(head: string): JsonLd[] {
	const out: JsonLd[] = [];
	const re = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;
	for (const match of head.matchAll(re)) {
		out.push(JSON.parse(match[1]) as JsonLd);
	}
	return out;
}

function renderPublicNote(data: Record<string, unknown> = {}) {
	return render(PublicNotePage as unknown as Component<{ data: Record<string, unknown> }>, {
		props: {
			data: {
				note: {
					id: 'note-1',
					title: '公開ノート',
					content: '本文です。',
					createdAt: new Date('2026-01-01T00:00:00Z'),
					updatedAt: new Date('2026-02-03T04:05:06Z')
				},
				author: {
					id: 'user-1',
					name: 'みずき',
					username: 'mizuki',
					image: null,
					bio: null
				},
				excerpt: '本文です。',
				wikiLinks: {},
				related: {
					linked: [],
					backlinks: [],
					twoHop: [],
					sameAuthor: [],
					otherAuthors: []
				},
				ogp: {
					type: 'article',
					siteName: 'Sazanami',
					title: '公開ノート',
					description: '本文です。',
					url: `${ORIGIN}/p/note-1`,
					image: `${ORIGIN}/ogp-default.png`,
					imageAlt: '公開ノート',
					twitterCard: 'summary',
					hasImage: false
				},
				...data
			}
		}
	});
}

describe('ルートレイアウトの canonical', () => {
	it('canonicalUrl があるときだけ <link rel="canonical"> を出す', () => {
		const settings = {
			themeMode: 'system',
			lightThemeId: 'sazanami-days',
			darkThemeId: 'sazanami-night',
			font: 'Noto Sans',
			blockHandleEnabled: true,
			broadcastMode: false
		};
		const baseData = {
			locale: 'ja',
			session: null,
			user: null,
			settings,
			userThemes: []
		};

		const withCanonical = render(RootLayout as never, {
			props: {
				data: { ...baseData, canonicalUrl: `${ORIGIN}/p/note-1` },
				children
			} as never
		});
		expect(withCanonical.head).toContain(
			'<link rel="canonical" href="https://sazanami.example/p/note-1"/>'
		);

		const withoutCanonical = render(RootLayout as never, {
			props: { data: { ...baseData, canonicalUrl: null }, children } as never
		});
		expect(withoutCanonical.head).not.toContain('rel="canonical"');
	});
});

describe('公開ノート /p/[id] の JSON-LD', () => {
	it('BlogPosting と BreadcrumbList を出力する', () => {
		const { head } = renderPublicNote();
		const jsonLds = extractJsonLd(head);

		const blogPosting = jsonLds.find((entry) => entry['@type'] === 'BlogPosting');
		expect(blogPosting).toBeDefined();
		expect(blogPosting).toMatchObject({
			'@context': 'https://schema.org',
			headline: '公開ノート',
			description: '本文です。',
			datePublished: '2026-01-01T00:00:00.000Z',
			dateModified: '2026-02-03T04:05:06.000Z',
			image: `${ORIGIN}/ogp-default.png`,
			url: `${ORIGIN}/p/note-1`,
			mainEntityOfPage: { '@type': 'WebPage', '@id': `${ORIGIN}/p/note-1` }
		});
		expect(blogPosting?.author).toEqual({
			'@type': 'Person',
			name: 'みずき',
			url: `${ORIGIN}/mizuki`
		});

		const breadcrumb = jsonLds.find((entry) => entry['@type'] === 'BreadcrumbList');
		expect(breadcrumb?.itemListElement).toEqual([
			{ '@type': 'ListItem', position: 1, name: 'Home', item: `${ORIGIN}/` },
			{
				'@type': 'ListItem',
				position: 2,
				name: 'みずき',
				item: `${ORIGIN}/mizuki`
			},
			{
				'@type': 'ListItem',
				position: 3,
				name: '公開ノート',
				item: `${ORIGIN}/p/note-1`
			}
		]);
	});
});

describe('プロフィール /[username] の JSON-LD', () => {
	it('ProfilePage（mainEntity: Person）を出力する', () => {
		const { head } = render(
			ProfilePage as unknown as Component<{ data: Record<string, unknown> }>,
			{
				props: {
					data: {
						profile: {
							id: 'user-1',
							name: 'みずき',
							username: 'mizuki',
							image: null,
							createdAt: new Date('2026-01-01T00:00:00Z'),
							bio: 'ノートを書いています'
						},
						isOwner: false,
						sort: 'updatedAt_desc',
						notes: [],
						ogp: {
							type: 'profile',
							siteName: 'Sazanami',
							title: 'みずき | Sazanami',
							description: 'ノートを書いています',
							url: `${ORIGIN}/mizuki`,
							image: `${ORIGIN}/ogp-default.png`,
							imageAlt: 'みずき',
							twitterCard: 'summary',
							imageWidth: 1200,
							imageHeight: 630
						}
					}
				}
			}
		);
		const jsonLds = extractJsonLd(head);
		const profilePage = jsonLds.find((entry) => entry['@type'] === 'ProfilePage');

		expect(profilePage).toMatchObject({
			'@context': 'https://schema.org',
			url: `${ORIGIN}/mizuki`,
			mainEntity: {
				'@type': 'Person',
				name: 'みずき',
				url: `${ORIGIN}/mizuki`
			}
		});
	});
});

describe('ランディングページ / の JSON-LD', () => {
	it('WebSite と SoftwareApplication を出力する', () => {
		const { head } = render(
			LandingPage as unknown as Component<{ data: Record<string, unknown> }>,
			{
				props: { data: {} }
			}
		);
		const jsonLds = extractJsonLd(head);

		const website = jsonLds.find((entry) => entry['@type'] === 'WebSite');
		expect(website).toMatchObject({
			'@context': 'https://schema.org',
			name: 'Sazanami',
			url: `${ORIGIN}/`,
			inLanguage: 'ja'
		});
		expect(typeof website?.description).toBe('string');
		expect((website?.description as string).length).toBeGreaterThan(0);

		const app = jsonLds.find((entry) => entry['@type'] === 'SoftwareApplication');
		expect(app).toMatchObject({
			'@context': 'https://schema.org',
			name: 'Sazanami',
			applicationCategory: 'WebApplication',
			operatingSystem: 'All',
			url: `${ORIGIN}/`,
			offers: { '@type': 'Offer', price: '0', priceCurrency: 'JPY' }
		});
	});
});
