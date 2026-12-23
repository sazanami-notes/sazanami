import { describe, expect, it } from 'vitest';

import { normalizeQuickCaptureInput, quickCaptureTextAfterSave } from '$lib/utils/quick-capture';

describe('normalizeQuickCaptureInput', () => {
	it('末尾の改行・空白だけを落とす', () => {
		expect(normalizeQuickCaptureInput('テスト\n')).toBe('テスト');
		expect(normalizeQuickCaptureInput('テスト\n\n')).toBe('テスト');
		expect(normalizeQuickCaptureInput('テスト  \n')).toBe('テスト');
	});

	it('先頭の空行は落とすが、コードブロックのインデントは残す', () => {
		expect(normalizeQuickCaptureInput('\n\nテスト')).toBe('テスト');
		expect(normalizeQuickCaptureInput('    const x = 1;\n')).toBe('    const x = 1;');
	});

	it('CRLF を LF に揃える', () => {
		expect(normalizeQuickCaptureInput('一行目\r\n二行目\r\n')).toBe('一行目\n二行目');
	});

	it('空白だけの入力は空文字になる', () => {
		expect(normalizeQuickCaptureInput(' \n\t\n')).toBe('');
	});
});

describe('quickCaptureTextAfterSave', () => {
	it('保存成功時は入力欄を空にする', () => {
		expect(quickCaptureTextAfterSave('まだ入力がある', true)).toBe('');
	});

	it('保存失敗時は入力内容を残す', () => {
		expect(quickCaptureTextAfterSave('まだ入力がある', false)).toBe('まだ入力がある');
	});
});
