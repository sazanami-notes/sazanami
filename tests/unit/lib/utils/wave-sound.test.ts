import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { translate } from '$lib/i18n';
import {
	DEFAULT_WAVE_SOUND_ID,
	DEFAULT_WAVE_SOUND_SETTINGS,
	DEFAULT_WAVE_SOUND_VOLUME,
	WAVE_SOUNDS,
	WAVE_SOUND_STORAGE_KEY,
	clampWaveSoundVolume,
	isWaveSoundId,
	loadWaveSoundSettings,
	parseWaveSoundSettings,
	resolveWaveSound,
	saveWaveSoundSettings,
	serializeWaveSoundSettings,
	waveSoundVolumeToGain
} from '$lib/utils/wave-sound';

function installLocalStorage(initial: Record<string, string> = {}) {
	const store = new Map<string, string>(Object.entries(initial));
	const mock = {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => {
			store.set(key, value);
		},
		removeItem: (key: string) => {
			store.delete(key);
		}
	};
	vi.stubGlobal('localStorage', mock);
	return store;
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('Wave Sound の音源リスト', () => {
	it('4音源あり、1つ目は既存の sazanami-loop.mp3（仕様どおり残す）', () => {
		expect(WAVE_SOUNDS).toHaveLength(4);
		expect(WAVE_SOUNDS[0]).toEqual({
			id: 'wave',
			labelKey: 'core.waveSound.soundWave',
			src: '/sazanami-loop.mp3'
		});
		expect(DEFAULT_WAVE_SOUND_ID).toBe('wave');
	});

	it('IDは重複せず、音源ファイルが static 配下に実在する', () => {
		const ids = WAVE_SOUNDS.map((sound) => sound.id);
		expect(new Set(ids).size).toBe(ids.length);
		for (const sound of WAVE_SOUNDS) {
			expect(sound.src.startsWith('/')).toBe(true);
			const file = join(process.cwd(), 'static', sound.src);
			expect({ src: sound.src, exists: existsSync(file) }).toEqual({
				src: sound.src,
				exists: true
			});
		}
	});

	it('表示名の i18n キーが ja に定義されている', () => {
		for (const sound of WAVE_SOUNDS) {
			expect(sound.labelKey.startsWith('core.waveSound.')).toBe(true);
			expect(translate('ja', sound.labelKey)).not.toBe(sound.labelKey);
		}
	});

	it('isWaveSoundId は既知のIDだけを受け付ける', () => {
		for (const sound of WAVE_SOUNDS) expect(isWaveSoundId(sound.id)).toBe(true);
		expect(isWaveSoundId('unknown')).toBe(false);
		expect(isWaveSoundId(1)).toBe(false);
		expect(isWaveSoundId(null)).toBe(false);
		expect(isWaveSoundId(undefined)).toBe(false);
	});

	it('未知の音源IDは既定の音源（波）にフォールバックする', () => {
		expect(resolveWaveSound('rain').id).toBe('rain');
		expect(resolveWaveSound('nope').id).toBe('wave');
		expect(resolveWaveSound(undefined).id).toBe('wave');
		expect(resolveWaveSound(null).id).toBe('wave');
	});
});

describe('Wave Sound の音量', () => {
	it('0〜100 の整数にクランプする', () => {
		expect(clampWaveSoundVolume(0)).toBe(0);
		expect(clampWaveSoundVolume(100)).toBe(100);
		expect(clampWaveSoundVolume(-10)).toBe(0);
		expect(clampWaveSoundVolume(150)).toBe(100);
		expect(clampWaveSoundVolume(33.3)).toBe(33);
		expect(clampWaveSoundVolume(49.6)).toBe(50);
	});

	it('数値にならない値は既定値（100）にする', () => {
		expect(DEFAULT_WAVE_SOUND_VOLUME).toBe(100);
		expect(clampWaveSoundVolume(undefined)).toBe(100);
		expect(clampWaveSoundVolume(null)).toBe(100);
		expect(clampWaveSoundVolume('')).toBe(100);
		expect(clampWaveSoundVolume('abc')).toBe(100);
		expect(clampWaveSoundVolume(Number.NaN)).toBe(100);
		expect(clampWaveSoundVolume(Number.POSITIVE_INFINITY)).toBe(100);
	});

	it('数字の文字列も受け付ける（入力値の復元用）', () => {
		expect(clampWaveSoundVolume('40')).toBe(40);
		expect(clampWaveSoundVolume(' 0 ')).toBe(0);
		expect(clampWaveSoundVolume('200')).toBe(100);
	});

	it('audio.volume 用の 0〜1 に変換する', () => {
		expect(waveSoundVolumeToGain(0)).toBe(0);
		expect(waveSoundVolumeToGain(50)).toBe(0.5);
		expect(waveSoundVolumeToGain(100)).toBe(1);
		expect(waveSoundVolumeToGain(150)).toBe(1);
		expect(waveSoundVolumeToGain(-5)).toBe(0);
		expect(waveSoundVolumeToGain(undefined)).toBe(1);
	});
});

describe('Wave Sound 設定のシリアライズ/パース', () => {
	it('空・壊れた値は既定値になる', () => {
		for (const raw of [null, undefined, '', 'not json', 'null', '[]', '"str"', '42']) {
			expect(parseWaveSoundSettings(raw)).toEqual(DEFAULT_WAVE_SOUND_SETTINGS);
		}
	});

	it('保存した内容をそのまま復元する', () => {
		const raw = JSON.stringify({ enabled: true, soundId: 'rain', volume: 40 });
		expect(parseWaveSoundSettings(raw)).toEqual({ enabled: true, soundId: 'rain', volume: 40 });
	});

	it('enabled は真偽値の true だけを有効とみなす', () => {
		expect(parseWaveSoundSettings('{"enabled":"true"}').enabled).toBe(false);
		expect(parseWaveSoundSettings('{"enabled":1}').enabled).toBe(false);
		expect(parseWaveSoundSettings('{"enabled":true}').enabled).toBe(true);
	});

	it('未知の音源IDと範囲外の音量は正規化する', () => {
		expect(parseWaveSoundSettings('{"soundId":"nope","volume":250}')).toEqual({
			enabled: false,
			soundId: 'wave',
			volume: 100
		});
		expect(parseWaveSoundSettings('{"volume":-5}').volume).toBe(0);
		expect(parseWaveSoundSettings('{"volume":"30"}').volume).toBe(30);
		expect(parseWaveSoundSettings('{}')).toEqual(DEFAULT_WAVE_SOUND_SETTINGS);
	});

	it('シリアライズは正規化してから書き、往復しても変わらない', () => {
		const normalized = serializeWaveSoundSettings({
			enabled: true,
			soundId: 'nope',
			volume: 999
		});
		expect(JSON.parse(normalized)).toEqual({ enabled: true, soundId: 'wave', volume: 100 });
		const settings = { enabled: true, soundId: 'fire', volume: 65 };
		expect(parseWaveSoundSettings(serializeWaveSoundSettings(settings))).toEqual(settings);
	});
});

describe('Wave Sound 設定の localStorage 保存/読込', () => {
	it('未保存なら既定値（OFF・波・100%）', () => {
		installLocalStorage();
		expect(loadWaveSoundSettings()).toEqual(DEFAULT_WAVE_SOUND_SETTINGS);
	});

	it('保存した設定を読み戻せる', () => {
		const store = installLocalStorage();
		saveWaveSoundSettings({ enabled: true, soundId: 'wind', volume: 35 });
		expect(store.get(WAVE_SOUND_STORAGE_KEY)).toBe(
			JSON.stringify({ enabled: true, soundId: 'wind', volume: 35 })
		);
		expect(loadWaveSoundSettings()).toEqual({ enabled: true, soundId: 'wind', volume: 35 });
	});

	it('保存値が壊れていても既定値で動く', () => {
		installLocalStorage({ [WAVE_SOUND_STORAGE_KEY]: '{broken' });
		expect(loadWaveSoundSettings()).toEqual(DEFAULT_WAVE_SOUND_SETTINGS);
	});

	it('localStorage が無い環境（SSR）では既定値を返し、保存しても落ちない', () => {
		vi.stubGlobal('localStorage', undefined);
		expect(loadWaveSoundSettings()).toEqual(DEFAULT_WAVE_SOUND_SETTINGS);
		expect(() =>
			saveWaveSoundSettings({ enabled: true, soundId: 'rain', volume: 10 })
		).not.toThrow();
	});

	it('localStorage が例外を投げても落ちない', () => {
		vi.stubGlobal('localStorage', {
			getItem: () => {
				throw new Error('denied');
			},
			setItem: () => {
				throw new Error('denied');
			}
		});
		expect(loadWaveSoundSettings()).toEqual(DEFAULT_WAVE_SOUND_SETTINGS);
		expect(() =>
			saveWaveSoundSettings({ enabled: true, soundId: 'rain', volume: 10 })
		).not.toThrow();
	});
});
