import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { createRawSnippet } from 'svelte';
import ReaderShell from '$lib/components/reader/ReaderShell.svelte';

// 読者が実際に受け取る SSR の HTML を検証する（クライアント実行なし）。
const children = createRawSnippet(() => ({
	render: () => '<p data-testid="content">本文</p>'
}));

const author = {
	id: 'user-1',
	name: 'みずき',
	username: 'mizuki',
	image: null
};

function ssr(props: Record<string, unknown>) {
	return render(ReaderShell, { props: { children, ...props } }).body;
}

describe('ReaderShell', () => {
	it('サイト名・著者・本文を出し、アプリ共通シェル（drawer）は出さない', () => {
		const html = ssr({ author });

		expect(html).toContain('Sazanami');
		expect(html).toContain('みずき');
		expect(html).toContain('本文');
		// サイドバー/ドロワー（アプリ共通シェル）が混ざっていないこと
		expect(html).not.toContain('drawer');
		expect(html).not.toContain('main-menu-drawer');
	});

	it('著者リンクはプロフィール（/username）を指す', () => {
		const html = ssr({ author });

		expect(html).toContain('href="/mizuki"');
		expect(html).toContain('aria-label="みずき のプロフィールへ"');
	});

	it('username が無い著者は id でプロフィールURLを作る', () => {
		const html = ssr({ author: { ...author, username: null } });

		expect(html).toContain('href="/user-1"');
	});

	it('showAppLink=false の時はアプリへ戻る導線を出さない', () => {
		const html = ssr({ author });

		expect(html).not.toContain('アプリへ');
		expect(html).not.toContain('href="/home"');
	});

	it('showAppLink=true の時だけ「アプリへ」リンクを出す', () => {
		const html = ssr({ author, showAppLink: true });

		expect(html).toContain('href="/home"');
		expect(html).toContain('アプリへ');
	});

	it('maxWidthClass で本文とヘッダーの最大幅を切り替えられる', () => {
		const html = ssr({ author, maxWidthClass: 'max-w-5xl' });

		expect(html).toContain('max-w-5xl');
		expect(html).not.toContain('max-w-3xl');
	});

	it('ヘッダーにユーザーを探す（/explore）へのリンクを出す', () => {
		const html = ssr({ author });

		expect(html).toContain('href="/explore"');
		expect(html).toContain('ユーザーを探す');
	});

	it('ヘッダーのロゴは Sazanami のメインアイコンを使う（文字だけの仮アイコンにしない）', () => {
		const html = ssr({ author });

		expect(html).toContain('src="/sazanami-icon-H185-dark-192x192.png"');
		expect(html).not.toContain('>S</span>');
	});
});
