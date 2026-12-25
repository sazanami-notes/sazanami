import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import TagInput from '$lib/components/TagInput.svelte';

// SSRで落ちないこと・既存のチップ表示と入力欄の props が維持されていることを確認する。
// 候補ドロップダウンの絞り込みロジックは tag-suggestions.test.ts で検証する。
describe('TagInput', () => {
	it('付与済みタグのチップと入力欄を表示し、pinnedTags を受け取っても壊れない', () => {
		const html = render(TagInput, {
			props: {
				tags: ['既存', 'りんご'],
				suggestions: ['既存', 'りんご', 'バナナ'],
				pinnedTags: ['ピンA', 'ピンB']
			}
		}).body;

		expect(html).toContain('既存');
		expect(html).toContain('りんご');
		expect(html).toContain('placeholder="タグを追加"');
		// 候補ドロップダウンはフォーカス前には出さない（既存挙動）
		expect(html).not.toContain('ピン留めされたタグ');
	});
});
