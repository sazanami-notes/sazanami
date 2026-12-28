import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import {
	MAX_NOTION_PAGES,
	NotionImportError,
	notionMarkdownToMarkdown,
	notionTitleFromFileName,
	parseNotionZip
} from '$lib/server/notion-import';

describe('notionTitleFromFileName', () => {
	it('末尾の32文字ハッシュを剥がす', () => {
		expect(notionTitleFromFileName('Project Plan 0123456789abcdef0123456789abcdef.md')).toBe(
			'Project Plan'
		);
		expect(notionTitleFromFileName('メモ [0123456789abcdef0123456789abcdef].md')).toBe('メモ');
		expect(notionTitleFromFileName('Folder/Child 0123456789abcdef0123456789abcdef.md')).toBe(
			'Child'
		);
	});

	it('ハッシュが無いファイル名は拡張子だけを除く', () => {
		expect(notionTitleFromFileName('No Hash.md')).toBe('No Hash');
	});
});

describe('notionMarkdownToMarkdown', () => {
	it('aside・タグ・ダッシュ・チェックボックスをMarkdownへ寄せる', () => {
		const raw = [
			'<aside>',
			'💡 ポイント — 大事',
			'</aside>',
			'',
			'## 見出し',
			'',
			'- [ ] やること',
			'- [x] 完了',
			'',
			'<aside>単行コールアウト<br>2行目</aside>',
			'',
			'<b>太字</b> と <span style="color: red">赤</span> と &nbsp;A &amp; B',
			'',
			'☐ 未完了'
		].join('\r\n');

		const md = notionMarkdownToMarkdown(raw);
		expect(md).toBe(
			[
				'> 💡 ポイント - 大事',
				'',
				'## 見出し',
				'',
				'- [ ] やること',
				'- [x] 完了',
				'',
				'> 単行コールアウト',
				'> 2行目',
				'',
				'**太字** と 赤 と  A & B',
				'',
				'- [ ] 未完了'
			].join('\n')
		);
	});

	it('コードフェンスの内側はそのまま保つ', () => {
		const raw = ['```html', '<aside>code</aside>', '—', '```', 'outside — text'].join('\n');
		expect(notionMarkdownToMarkdown(raw)).toBe(
			['```html', '<aside>code</aside>', '—', '```', 'outside - text'].join('\n')
		);
	});
});

describe('parseNotionZip', () => {
	it('ネストしたページを抽出し、CSVと画像はカウントだけする', async () => {
		const zip = new JSZip();
		zip.file('Export/My Page 0123456789abcdef0123456789abcdef.md', 'parent body');
		zip.file(
			'Export/My Page 0123456789abcdef0123456789abcdef/Child Page fedcba9876543210fedcba9876543210.md',
			'child body'
		);
		zip.file('Export/Database 11111111111111111111111111111111.csv', 'Name\nfoo');
		zip.file('Export/My Page 0123456789abcdef0123456789abcdef/image.png', 'binary');
		zip.file('__MACOSX/._hidden.md', 'ignore');
		zip.file('Export/.hidden.md', 'ignore');

		const buffer = await zip.generateAsync({ type: 'arraybuffer' });
		const parsed = await parseNotionZip(buffer);

		expect(parsed.pages.map((p) => p.title).sort()).toEqual(['Child Page', 'My Page']);
		expect(parsed.pages.find((p) => p.title === 'My Page')?.content).toBe('parent body');
		expect(parsed.pages.find((p) => p.title === 'Child Page')?.content).toBe('child body');
		expect(parsed.csvCount).toBe(1);
		expect(parsed.otherCount).toBe(1);
	});

	it('ZIPでないデータは NotionImportError', async () => {
		await expect(parseNotionZip(new TextEncoder().encode('not a zip'))).rejects.toThrow(
			NotionImportError
		);
	});

	it(`ページ数が ${MAX_NOTION_PAGES} を超える場合は拒否する`, async () => {
		const zip = new JSZip();
		for (let i = 0; i < MAX_NOTION_PAGES + 1; i++) {
			zip.file(`p${i}.md`, 'x');
		}
		const buffer = await zip.generateAsync({ type: 'arraybuffer' });
		await expect(parseNotionZip(buffer)).rejects.toThrow(/ページ数が多すぎます/);
	}, 30000);
});
