import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
	buildDigestPayload,
	buildDiscordPayload,
	buildPublicNoteUrl,
	buildTestNotificationPayload,
	groupDigestRowsByOwner,
	isAllowedWebhookUrl,
	resolveNotificationKind,
	scheduleNoteNotification,
	selectWebhookDestinations,
	sendTestNotification,
	validateWebhookRegistration,
	type DigestNote,
	type DigestQueueRow,
	type NotificationTarget
} from '$lib/server/notify-webhook';

const { mockDb } = vi.hoisted(() => ({
	mockDb: { select: vi.fn(), insert: vi.fn() }
}));

vi.mock('$lib/server/db', () => ({ db: mockDb }));

const WEBHOOK_URL = 'https://discord.com/api/webhooks/1234567890/abcdef';

const target: NotificationTarget = {
	origin: 'https://sazanami.test',
	note: { id: '01JNOTE0000000000000000AB', title: 'テストノート', content: '# 見出し\n本文' },
	kind: 'published',
	userId: '01JUSER0000000000000000AB'
};

describe('buildDiscordPayload（純粋関数）', () => {
	it('embeds 1件にタイトル・公開URL・ footer=公開 を入れる', () => {
		const payload = buildDiscordPayload(
			{ id: 'n1', title: 'テストノート', content: '本文です' },
			'published',
			'https://sazanami.test/p/n1'
		);

		expect(payload.embeds).toHaveLength(1);
		expect(payload.embeds[0].title).toBe('テストノート');
		expect(payload.embeds[0].url).toBe('https://sazanami.test/p/n1');
		expect(payload.embeds[0].description).toBe('本文です');
		expect(payload.embeds[0].footer.text).toBe('公開');
	});

	it('更新は footer=更新 になる', () => {
		const payload = buildDiscordPayload(
			{ id: 'n1', title: 't', content: 'x' },
			'updated',
			'https://sazanami.test/p/n1'
		);
		expect(payload.embeds[0].footer.text).toBe('更新');
	});

	it('description はMarkdownを落とした本文の先頭200字', () => {
		const content = '# 見出し\n\n**強調**と[リンク](https://example.com)、' + 'あ'.repeat(300);
		const payload = buildDiscordPayload(
			{ id: 'n1', title: 't', content },
			'published',
			'https://sazanami.test/p/n1'
		);

		const description = payload.embeds[0].description;
		expect(description).not.toContain('#');
		expect(description).not.toContain('](');
		expect(description.startsWith('見出し')).toBe(true);
		expect(description.length).toBe(200);
	});

	it('本文が空なら（本文なし）', () => {
		const payload = buildDiscordPayload(
			{ id: 'n1', title: 't', content: null },
			'published',
			'https://sazanami.test/p/n1'
		);
		expect(payload.embeds[0].description).toBe('（本文なし）');
	});
});

describe('buildPublicNoteUrl', () => {
	it('既存の公開ページと同じ /p/<note.id> 形式', () => {
		expect(buildPublicNoteUrl('https://sazanami.test', 'abc')).toBe('https://sazanami.test/p/abc');
		expect(buildPublicNoteUrl('https://sazanami.test/', 'abc')).toBe('https://sazanami.test/p/abc');
	});
});

describe('isAllowedWebhookUrl（SSRF対策）', () => {
	it('DiscordのWebhookホストは許可する', () => {
		for (const host of ['discord.com', 'discordapp.com', 'ptb.discord.com', 'canary.discord.com']) {
			expect(isAllowedWebhookUrl(`https://${host}/api/webhooks/1/x`)).toBe(true);
		}
	});

	it('http・別ホスト・部分一致の偽ホストは拒否する', () => {
		expect(isAllowedWebhookUrl('http://discord.com/api/webhooks/1/x')).toBe(false);
		expect(isAllowedWebhookUrl('https://evil.example.com/api/webhooks/1/x')).toBe(false);
		expect(isAllowedWebhookUrl('https://discord.com.evil.example/api/webhooks/1/x')).toBe(false);
		expect(isAllowedWebhookUrl('https://127.0.0.1/api/webhooks/1/x')).toBe(false);
		expect(isAllowedWebhookUrl('not a url')).toBe(false);
		expect(isAllowedWebhookUrl('')).toBe(false);
	});
});

describe('resolveNotificationKind（発火条件）', () => {
	const vis = (isPublic: boolean, status = 'box') => ({ isPublic, status });

	it('非公開→公開は published・公開のままは updated・非公開化は送らない', () => {
		expect(resolveNotificationKind(vis(false), vis(true))).toBe('published');
		expect(resolveNotificationKind(vis(true), vis(true))).toBe('updated');
		expect(resolveNotificationKind(vis(true), vis(false))).toBeNull();
		expect(resolveNotificationKind(vis(false), vis(false))).toBeNull();
	});

	it('公開ページに出ない status（box以外）では送らない', () => {
		expect(resolveNotificationKind(vis(false, 'inbox'), vis(true, 'inbox'))).toBeNull();
		expect(resolveNotificationKind(vis(true, 'archived'), vis(true, 'archived'))).toBeNull();
		// box に入った時点で「公開」として1回だけ送る
		expect(resolveNotificationKind(vis(true, 'inbox'), vis(true, 'box'))).toBe('published');
	});
});

describe('scheduleNoteNotification', () => {
	let inserted: unknown[];
	let webhookRows: { url: string }[];
	let errorSpy: ReturnType<typeof vi.spyOn>;

	function platformWithTasks() {
		const tasks: Promise<unknown>[] = [];
		const platform = {
			env: {},
			context: { waitUntil: (p: Promise<unknown>) => tasks.push(p) }
		} as unknown as App.Platform;
		return { platform, tasks };
	}

	beforeEach(() => {
		inserted = [];
		webhookRows = [];
		mockDb.select.mockImplementation(() => ({
			from: () => ({ where: async () => webhookRows })
		}));
		mockDb.insert.mockImplementation(() => ({
			values: async (value: unknown) => {
				inserted.push(value);
			}
		}));
		errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
	});

	afterEach(() => {
		vi.clearAllMocks();
		errorSpy.mockRestore();
	});

	it('ユーザーに有効なWebhookが無ければキューに積まない', async () => {
		const { platform, tasks } = platformWithTasks();
		scheduleNoteNotification(platform, target);
		await Promise.all(tasks);
		expect(inserted).toHaveLength(0);
	});

	it('許可外ホストのWebhookしか無ければ積まない', async () => {
		webhookRows = [{ url: 'https://evil.example.com/hook' }];
		const { platform, tasks } = platformWithTasks();
		scheduleNoteNotification(platform, target);
		await Promise.all(tasks);
		expect(inserted).toHaveLength(0);
	});

	it('waitUntil に載せてキューに積む（送信はまとめ配信が行う）', async () => {
		webhookRows = [{ url: WEBHOOK_URL }];
		const { platform, tasks } = platformWithTasks();
		scheduleNoteNotification(platform, target);
		expect(tasks).toHaveLength(1);
		await Promise.all(tasks);
		expect(inserted).toHaveLength(1);
	});
});

describe('validateWebhookRegistration（入力検証）', () => {
	it('名前は任意・前後空白を除いて保存し、空なら null', () => {
		expect(validateWebhookRegistration('  自分用  ', ` ${WEBHOOK_URL} `)).toEqual({
			ok: true,
			name: '自分用',
			url: WEBHOOK_URL
		});
		expect(validateWebhookRegistration('', WEBHOOK_URL)).toEqual({
			ok: true,
			name: null,
			url: WEBHOOK_URL
		});
	});

	it('名前が60文字を超えたら拒否する', () => {
		const result = validateWebhookRegistration('あ'.repeat(61), WEBHOOK_URL);
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.message).toContain('60');
	});

	it('URLが空・http・Discord以外は拒否する', () => {
		expect(validateWebhookRegistration('x', '').ok).toBe(false);
		expect(validateWebhookRegistration('x', 'http://discord.com/api/webhooks/1/a').ok).toBe(false);
		expect(validateWebhookRegistration('x', 'https://evil.example.com/api/webhooks/1/a').ok).toBe(
			false
		);
	});
});

describe('selectWebhookDestinations（宛先解決）', () => {
	const w = (url: string, enabled = true) => ({ url, enabled });
	const hookA = 'https://discord.com/api/webhooks/1/a';
	const hookB = 'https://discordapp.com/api/webhooks/2/b';

	it('有効なユーザーWebhookをすべて返す（無効・重複・許可外は除く）', () => {
		expect(
			selectWebhookDestinations([
				w(hookA),
				w(hookB, false),
				w(hookA),
				w('https://evil.example.com/hook'),
				w(hookB)
			])
		).toEqual([hookA, hookB]);
	});

	it('有効なユーザーWebhookが無ければ宛先ゼロ（全体共通へのフォールバックは無い）', () => {
		expect(selectWebhookDestinations([])).toEqual([]);
		expect(selectWebhookDestinations([w(hookA, false)])).toEqual([]);
	});

	it('許可外のURLしか無ければ宛先ゼロ', () => {
		expect(selectWebhookDestinations([w('https://evil.example.com/hook')])).toEqual([]);
		expect(selectWebhookDestinations([w('http://discord.com/api/webhooks/1/a')])).toEqual([]);
	});
});

describe('buildTestNotificationPayload', () => {
	it('Discord embed 1件・タイトル「Sazanami テスト通知」を返す', () => {
		const payload = buildTestNotificationPayload();
		expect(payload.embeds).toHaveLength(1);
		expect(payload.embeds[0].title).toBe('Sazanami テスト通知');
		expect(payload.embeds[0].description.length).toBeGreaterThan(0);
		expect(payload.embeds[0].footer.text).toBe('テスト通知');
	});
});

describe('groupDigestRowsByOwner（所有者ごとの振り分け）', () => {
	const row = (overrides: Partial<DigestQueueRow> = {}): DigestQueueRow => ({
		id: 1,
		noteId: 'n1',
		kind: 'published',
		title: 'ノート',
		content: '本文',
		userId: 'u1',
		isPublic: true,
		status: 'box',
		...overrides
	});

	it('所有者ごとに分け、同じノートの複数イベントを畳む（公開優先）', () => {
		const groups = groupDigestRowsByOwner([
			row({ id: 1, noteId: 'n1', kind: 'updated' }),
			row({ id: 2, noteId: 'n1', kind: 'published' }),
			row({ id: 3, noteId: 'n2', kind: 'updated' }),
			row({ id: 4, userId: 'u2', noteId: 'n3' })
		]);

		expect(groups.map((g) => g.userId)).toEqual(['u1', 'u2']);
		const u1 = groups[0];
		expect(u1.eventCount).toBe(3);
		expect(u1.droppedIds).toEqual([]);
		expect(u1.notes).toHaveLength(2);
		expect(u1.notes[0]).toMatchObject({ noteId: 'n1', kind: 'published', ids: [1, 2] });
		expect(u1.notes[1]).toMatchObject({ noteId: 'n2', kind: 'updated', ids: [3] });
		expect(groups[1].notes.map((n) => n.noteId)).toEqual(['n3']);
	});

	it('非公開・box以外の行は notes に入れず droppedIds に入れる', () => {
		const [group] = groupDigestRowsByOwner([
			row({ id: 1, noteId: 'n1', isPublic: false }),
			row({ id: 2, noteId: 'n2', status: 'inbox' }),
			row({ id: 3, noteId: 'n3' })
		]);

		expect(group.droppedIds).toEqual([1, 2]);
		expect(group.notes.map((n) => n.noteId)).toEqual(['n3']);
		expect(group.eventCount).toBe(3);
	});
});

describe('buildDigestPayload', () => {
	it('件数と最大10件のembedを組み立てる', () => {
		const digestNotes: DigestNote[] = Array.from({ length: 12 }, (_, i) => ({
			noteId: `n${i}`,
			kind: 'published',
			title: `タイトル${i}`,
			content: '本文',
			ids: [i + 1]
		}));

		const payload = buildDigestPayload(digestNotes, 'https://sazanami.test');
		expect(payload.content).toContain('12件');
		expect(payload.embeds).toHaveLength(10);
		expect(payload.embeds[0].title).toBe('タイトル0');
		expect(payload.embeds[0].url).toBe('https://sazanami.test/p/n0');
	});
});

describe('sendTestNotification', () => {
	let fetchMock: ReturnType<typeof vi.fn>;
	let errorSpy: ReturnType<typeof vi.spyOn>;

	beforeEach(() => {
		fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
		vi.stubGlobal('fetch', fetchMock);
		errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		errorSpy.mockRestore();
	});

	it('許可されたDiscord URLへテスト通知を送る', async () => {
		const result = await sendTestNotification(WEBHOOK_URL);

		expect(result).toEqual({ ok: true, status: 204 });
		expect(fetchMock).toHaveBeenCalledTimes(1);
		const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
		expect(url).toBe(WEBHOOK_URL);
		const body = JSON.parse(String(init.body)) as { embeds: { title: string }[] };
		expect(body.embeds[0].title).toBe('Sazanami テスト通知');
	});

	it('許可外URLには送らない（SSRF検証）', async () => {
		const result = await sendTestNotification('https://evil.example.com/hook');
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toBe('invalid_url');
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('HTTPエラー・ネットワークエラーは失敗として返す', async () => {
		fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
		expect(await sendTestNotification(WEBHOOK_URL)).toEqual({
			ok: false,
			status: 500,
			error: 'http_error'
		});

		fetchMock.mockRejectedValueOnce(new Error('boom'));
		expect(await sendTestNotification(WEBHOOK_URL)).toEqual({
			ok: false,
			error: 'network_error'
		});
	});
});
