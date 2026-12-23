import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { ulid } from 'ulid';
import { db } from '$lib/server/db';
import { user, themes } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';

import { actions, load } from '../../src/routes/(app)/settings/appearance/+page.server';
import { load as editorLoad } from '../../src/routes/(app)/themes/editor/+page.server';

const { mockAuth } = vi.hoisted(() => ({
	mockAuth: { api: { getSession: vi.fn() } }
}));

vi.mock('$lib/server/auth', () => ({ createAuth: vi.fn(() => mockAuth) }));

const USER_ID = ulid();

const mockSession = {
	user: {
		id: USER_ID,
		email: `theme-settings-${USER_ID}@example.com`,
		name: 'Theme Settings User',
		emailVerified: false,
		createdAt: new Date(),
		updatedAt: new Date()
	},
	session: {
		id: ulid(),
		userId: USER_ID,
		expiresAt: new Date(Date.now() + 1000 * 60 * 60),
		createdAt: new Date(),
		updatedAt: new Date(),
		token: 'session-token'
	}
};

type ActionResultLike = {
	success?: boolean;
	message?: string;
	status?: number;
	data?: { success?: boolean; message?: string };
};

function payloadOf(result: unknown): { success?: boolean; message?: string; status?: number } {
	const r = result as ActionResultLike;
	const inner = r.data ?? r;
	return { success: inner.success, message: inner.message, status: r.status };
}

function actionEvent(fields: Record<string, string>): never {
	const body = new URLSearchParams();
	for (const [key, value] of Object.entries(fields)) body.set(key, value);
	const request = new Request('https://sazanami.test/settings/appearance', {
		method: 'POST',
		headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
		body
	});
	return {
		request,
		url: new URL(request.url),
		params: {},
		locals: { user: mockSession.user, session: mockSession.session },
		platform: { env: {} }
	} as unknown as never;
}

function formDataEvent(formData: FormData): never {
	const request = new Request('https://sazanami.test/settings/appearance', {
		method: 'POST',
		body: formData
	});
	return {
		request,
		url: new URL(request.url),
		params: {},
		locals: { user: mockSession.user, session: mockSession.session },
		platform: { env: {} }
	} as unknown as never;
}

function loadEvent(url = 'https://sazanami.test/settings/appearance'): never {
	const request = new Request(url);
	return {
		request,
		url: new URL(request.url),
		params: {},
		locals: { user: mockSession.user, session: mockSession.session },
		platform: { env: {} }
	} as unknown as never;
}

async function callAction(
	name: 'saveSettings' | 'createTheme' | 'importTheme' | 'deleteTheme',
	fields: Record<string, string>
): Promise<unknown> {
	const action = actions[name];
	if (!action) throw new Error(`action ${name} is not defined`);
	return action(actionEvent(fields));
}

async function rowsForUser() {
	return db.select().from(themes).where(eq(themes.userId, USER_ID));
}

describe('設定→外観 / テーマJSON追加', () => {
	let errorSpy: ReturnType<typeof vi.spyOn>;

	beforeAll(async () => {
		const now = new Date();
		await db.insert(user).values({
			id: USER_ID,
			name: 'Theme Settings User',
			email: `theme-settings-${USER_ID}@example.com`,
			emailVerified: false,
			createdAt: now,
			updatedAt: now
		});
	});

	afterAll(async () => {
		await db.delete(themes).where(eq(themes.userId, USER_ID));
		await db.delete(user).where(eq(user.id, USER_ID));
	});

	beforeEach(async () => {
		await db.delete(themes).where(eq(themes.userId, USER_ID));
		errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
		mockAuth.api.getSession.mockResolvedValue(mockSession);
	});

	afterEach(() => {
		errorSpy.mockRestore();
	});

	describe('load', () => {
		it('ログインユーザーのテーマを返し、未ログインは /login へリダイレクトする', async () => {
			await db.insert(themes).values({
				userId: USER_ID,
				name: '保存済み',
				primaryColor: '#111111'
			});
			const data = (await load(loadEvent())) as { userThemes: Array<{ name: string }> };
			expect(data.userThemes.map((t) => t.name)).toEqual(['保存済み']);

			mockAuth.api.getSession.mockResolvedValueOnce(null);
			await expect(load(loadEvent())).rejects.toMatchObject({ status: 302, location: '/login' });
		});
	});

	describe('createTheme（既存のマイテーマ作成）', () => {
		it('5色を保存し、colors_json にも保存する', async () => {
			const result = await callAction('createTheme', {
				name: '  旧フォーム  ',
				primaryColor: '#112233',
				secondaryColor: '#445566',
				accentColor: '#778899',
				backgroundColor: '#ffffff',
				textColor: '#111111'
			});
			expect(payloadOf(result)).toMatchObject({ success: true });

			const rows = await rowsForUser();
			expect(rows).toHaveLength(1);
			expect(rows[0]).toMatchObject({
				name: '旧フォーム',
				primaryColor: '#112233',
				secondaryColor: '#445566',
				accentColor: '#778899',
				backgroundColor: '#ffffff',
				textColor: '#111111'
			});
			expect(JSON.parse(rows[0].colorsJson ?? '{}')).toEqual({
				primary: '#112233',
				secondary: '#445566',
				accent: '#778899',
				base100: '#ffffff',
				baseContent: '#111111'
			});
		});

		it('不正な色は 400 で拒否し保存しない', async () => {
			const result = await callAction('createTheme', {
				name: 'bad',
				primaryColor: '#fff; } body { background: red }'
			});
			expect(payloadOf(result).status).toBe(400);
			expect(await rowsForUser()).toHaveLength(0);
		});
	});

	describe('importTheme', () => {
		it('テーマJSONを検証して保存する（旧カラムにも対応色を入れる）', async () => {
			const json = JSON.stringify({
				name: 'オーシャン',
				colors: {
					primary: '#0077cc',
					primaryContent: '#ffffff',
					secondary: '#00aa88',
					accent: '#ffaa00',
					base100: '#f8fbff',
					base200: '#eef4fb',
					base300: '#d9e4f2',
					baseContent: '#122033',
					neutral: '#1f2937',
					neutralContent: '#f9fafb'
				}
			});
			const result = await callAction('importTheme', { themeJson: json });
			expect(payloadOf(result)).toMatchObject({ success: true });
			expect(payloadOf(result).message).toContain('オーシャン');

			const rows = await rowsForUser();
			expect(rows).toHaveLength(1);
			expect(rows[0]).toMatchObject({
				name: 'オーシャン',
				primaryColor: '#0077cc',
				secondaryColor: '#00aa88',
				accentColor: '#ffaa00',
				backgroundColor: '#f8fbff',
				textColor: '#122033'
			});
			expect(JSON.parse(rows[0].colorsJson ?? '{}')).toMatchObject({
				primary: '#0077cc',
				primaryContent: '#ffffff',
				base200: '#eef4fb',
				base300: '#d9e4f2',
				neutral: '#1f2937'
			});
		});

		it('想定外のキーは保存せず、想定キーの色だけ受理する', async () => {
			const json = JSON.stringify({
				name: 'Extra Keys',
				colors: {
					primary: '#ff0000',
					evil: 'url(https://evil.example/x.png)',
					'--color-x': 'red; } body { background: red }'
				}
			});
			const result = await callAction('importTheme', { themeJson: json });
			expect(payloadOf(result)).toMatchObject({ success: true });

			const rows = await rowsForUser();
			expect(rows).toHaveLength(1);
			expect(JSON.parse(rows[0].colorsJson ?? '{}')).toEqual({ primary: '#ff0000' });
			expect(rows[0].colorsJson).not.toContain('evil');
			expect(rows[0].colorsJson).not.toContain('url(');
		});

		it('不正なJSON・不正な色・名前なしは 400 で拒否し保存しない', async () => {
			const invalidInputs = [
				'{broken',
				JSON.stringify({ name: 'bad', colors: { primary: '#fff; } body { background: red' } }),
				JSON.stringify({ name: 'bad', colors: { primary: 'red' } }),
				JSON.stringify({ colors: { primary: '#fff' } }),
				JSON.stringify({ name: 'bad', colors: {} }),
				''
			];
			for (const input of invalidInputs) {
				const result = await callAction('importTheme', { themeJson: input });
				expect(payloadOf(result).status, input).toBe(400);
				expect(payloadOf(result).message, input).toBeTruthy();
			}
			expect(await rowsForUser()).toHaveLength(0);
		});

		it('JSONファイルを選択して追加できる', async () => {
			const formData = new FormData();
			formData.set(
				'themeFile',
				new File(
					[
						JSON.stringify({
							name: 'ファイルから',
							colors: { primary: '#123456', base100: '#ffffff' }
						})
					],
					'theme.json',
					{ type: 'application/json' }
				)
			);
			const result = await (actions.importTheme as (event: never) => Promise<unknown>)(
				formDataEvent(formData)
			);
			expect(payloadOf(result)).toMatchObject({ success: true });

			const rows = await rowsForUser();
			expect(rows).toHaveLength(1);
			expect(rows[0]).toMatchObject({ name: 'ファイルから', primaryColor: '#123456' });
		});

		it('未ログインは 401 で拒否する', async () => {
			mockAuth.api.getSession.mockResolvedValueOnce(null);
			const result = await callAction('importTheme', {
				themeJson: JSON.stringify({ name: 'x', colors: { primary: '#fff' } })
			});
			expect(payloadOf(result).status).toBe(401);
			expect(await rowsForUser()).toHaveLength(0);
		});
	});
});

describe('/themes/editor load', () => {
	beforeEach(() => {
		mockAuth.api.getSession.mockResolvedValue(mockSession);
	});

	it('ログイン必須で、未ログインは /login へリダイレクトする', async () => {
		const data = await editorLoad(loadEvent('https://sazanami.test/themes/editor') as never);
		expect(data).toEqual({});

		mockAuth.api.getSession.mockResolvedValueOnce(null);
		await expect(
			editorLoad(loadEvent('https://sazanami.test/themes/editor') as never)
		).rejects.toMatchObject({ status: 302, location: '/login' });
	});
});
