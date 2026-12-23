import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import type { Component } from 'svelte';
// ルートコンポーネントを直接 SSR して、読者に届く HTML を検証する。
import TermsPage from '../../../src/routes/(standalone)/terms/+page.svelte';
import PrivacyPage from '../../../src/routes/(standalone)/privacy/+page.svelte';
import AboutPage from '../../../src/routes/(standalone)/about/+page.svelte';

const Terms = TermsPage as unknown as Component<{ data: Record<string, unknown> }>;
const Privacy = PrivacyPage as unknown as Component<{ data: Record<string, unknown> }>;
const About = AboutPage as unknown as Component<{ data: Record<string, unknown> }>;

describe('利用規約ページ /terms', () => {
	it('見出し・主要な条項・プレースホルダを出す', () => {
		const html = render(Terms, { props: { data: {} } }).body;

		expect(html).toContain('利用規約');
		expect(html).toContain('第1条（適用）');
		expect(html).toContain('第3条（投稿コンテンツの権利）');
		expect(html).toContain('第4条（禁止事項）');
		expect(html).toContain('第8条（準拠法・管轄）');
		expect(html).toContain('日本法');
		expect(html).toContain('〔運営者名〕（※公開前に記入）');
		expect(html).toContain('〔連絡先メールアドレス〕（※公開前に記入）');
	});

	it('戻り導線とフッターのリンクを出す', () => {
		const html = render(Terms, { props: { data: {} } }).body;

		expect(html).toContain('href="/about"');
		expect(html).toContain('href="/privacy"');
		expect(html).toContain('href="/login"');
		expect(html).toContain('href="/"');
		expect(html).not.toContain('drawer');
	});

	it('タイトルと説明のメタ情報を出す', () => {
		const { head } = render(Terms, { props: { data: {} } });

		expect(head).toContain('<title>利用規約 - Sazanami</title>');
		expect(head).toContain('name="description"');
	});
});

describe('プライバシーポリシーページ /privacy', () => {
	it('見出し・取得情報・外部サービス・連絡先を出す', () => {
		const html = render(Privacy, { props: { data: {} } }).body;

		expect(html).toContain('プライバシーポリシー');
		expect(html).toContain('1. 取得する情報');
		expect(html).toContain('メールアドレス');
		expect(html).toContain('Cloudflare Workers');
		expect(html).toContain('Turso');
		expect(html).toContain('Plunk');
		expect(html).toContain('OpenRouter');
		expect(html).toContain('第三者に提供しません');
		expect(html).toContain('〔運営者名〕（※公開前に記入）');
		expect(html).toContain('〔連絡先メールアドレス〕（※公開前に記入）');
	});

	it('戻り導線と関連ページへのリンクを出す', () => {
		const html = render(Privacy, { props: { data: {} } }).body;

		expect(html).toContain('href="/about"');
		expect(html).toContain('href="/terms"');
		expect(html).toContain('href="/login"');
		expect(html).toContain('href="/"');
		// アプリ共通シェル（サイドバー/ドロワー）は出さない
		expect(html).not.toContain('drawer');
	});

	it('タイトルと説明のメタ情報を出す', () => {
		const { head } = render(Privacy, { props: { data: {} } });

		expect(head).toContain('<title>プライバシーポリシー - Sazanami</title>');
		expect(head).toContain('name="description"');
	});
});

describe('Sazanamiについて /about の規約導線', () => {
	it('/terms と /privacy へのリンクを出す', () => {
		const html = render(About, { props: { data: {} } }).body;

		expect(html).toContain('href="/terms"');
		expect(html).toContain('href="/privacy"');
		expect(html).not.toContain('現在準備中');
	});
});
