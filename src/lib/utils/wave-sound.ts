/**
 * サイドバーの Wave Sound（環境音のBGM）の音源定義と、選択・音量・ON/OFF の保存/読込。
 *
 * - 音源はこのファイルの `WAVE_SOUNDS` が正本（UI・テストはここを見る）
 * - 設定は localStorage に保存する。サイドバーの折りたたみ（sazanami:sidebar-collapsed）と同じ流儀で、
 *   SSR では既定値のまま描画し、ハイドレーション後に localStorage から復元する
 * - 壊れた値・未知の音源IDが入っていても既定値にフォールバックして動き続ける
 */

export interface WaveSound {
	/** 保存に使うID（英小文字） */
	id: string;
	/** 表示名の i18n キー（src/lib/i18n/messages/core.ts） */
	labelKey: string;
	/** static 配下のパス */
	src: string;
}

/** 選べる音源。1つ目は既存の sazanami-loop.mp3（波）。 */
export const WAVE_SOUNDS: readonly WaveSound[] = [
	{ id: 'wave', labelKey: 'core.waveSound.soundWave', src: '/sazanami-loop.mp3' },
	{ id: 'rain', labelKey: 'core.waveSound.soundRain', src: '/sounds/rain.mp3' },
	{ id: 'fire', labelKey: 'core.waveSound.soundFire', src: '/sounds/fire.mp3' },
	{ id: 'wind', labelKey: 'core.waveSound.soundWind', src: '/sounds/wind.mp3' }
];

export const DEFAULT_WAVE_SOUND_ID = 'wave';
/** 音量は 0〜100。既定は従来どおり最大（100） */
export const DEFAULT_WAVE_SOUND_VOLUME = 100;
export const WAVE_SOUND_VOLUME_MIN = 0;
export const WAVE_SOUND_VOLUME_MAX = 100;
export const WAVE_SOUND_STORAGE_KEY = 'sazanami:wave-sound';

export interface WaveSoundSettings {
	enabled: boolean;
	soundId: string;
	/** 0〜100 の整数 */
	volume: number;
}

export const DEFAULT_WAVE_SOUND_SETTINGS: WaveSoundSettings = {
	enabled: false,
	soundId: DEFAULT_WAVE_SOUND_ID,
	volume: DEFAULT_WAVE_SOUND_VOLUME
};

/** 既知の音源IDかどうか */
export function isWaveSoundId(value: unknown): value is string {
	return typeof value === 'string' && WAVE_SOUNDS.some((sound) => sound.id === value);
}

/** 音源IDから音源を引く。未知のIDは既定の音源（波）にフォールバックする */
export function resolveWaveSound(value: unknown): WaveSound {
	return WAVE_SOUNDS.find((sound) => sound.id === value) ?? WAVE_SOUNDS[0];
}

/** 音量を 0〜100 の整数にクランプする。数値にならない値は既定値（100）に寄せる */
export function clampWaveSoundVolume(value: unknown): number {
	let num: number;
	if (typeof value === 'number') {
		num = value;
	} else if (typeof value === 'string' && value.trim() !== '') {
		num = Number(value);
	} else {
		return DEFAULT_WAVE_SOUND_VOLUME;
	}
	if (!Number.isFinite(num)) return DEFAULT_WAVE_SOUND_VOLUME;
	return Math.min(WAVE_SOUND_VOLUME_MAX, Math.max(WAVE_SOUND_VOLUME_MIN, Math.round(num)));
}

/** 音量（0〜100）を HTMLAudioElement.volume（0〜1）に変換する */
export function waveSoundVolumeToGain(volume: unknown): number {
	return clampWaveSoundVolume(volume) / 100;
}

/** localStorage の生文字列を設定に復元する。空・壊れた値は既定値 */
export function parseWaveSoundSettings(raw: string | null | undefined): WaveSoundSettings {
	if (!raw) return { ...DEFAULT_WAVE_SOUND_SETTINGS };
	let data: unknown;
	try {
		data = JSON.parse(raw);
	} catch {
		return { ...DEFAULT_WAVE_SOUND_SETTINGS };
	}
	if (!data || typeof data !== 'object' || Array.isArray(data)) {
		return { ...DEFAULT_WAVE_SOUND_SETTINGS };
	}
	const record = data as Record<string, unknown>;
	return {
		// 文字列の "true" などは有効とみなさない（保存形式は真偽値）
		enabled: record.enabled === true,
		soundId: isWaveSoundId(record.soundId) ? record.soundId : DEFAULT_WAVE_SOUND_ID,
		volume: clampWaveSoundVolume(record.volume)
	};
}

/** 設定を保存用のJSON文字列にする（未知のID・範囲外の音量は正規化してから書く） */
export function serializeWaveSoundSettings(settings: WaveSoundSettings): string {
	return JSON.stringify({
		enabled: settings.enabled === true,
		soundId: resolveWaveSound(settings.soundId).id,
		volume: clampWaveSoundVolume(settings.volume)
	});
}

/** localStorage から設定を読む（SSR・保存不可の環境では既定値） */
export function loadWaveSoundSettings(): WaveSoundSettings {
	if (typeof localStorage === 'undefined') return { ...DEFAULT_WAVE_SOUND_SETTINGS };
	try {
		return parseWaveSoundSettings(localStorage.getItem(WAVE_SOUND_STORAGE_KEY));
	} catch {
		return { ...DEFAULT_WAVE_SOUND_SETTINGS };
	}
}

/** localStorage へ設定を保存する（保存できない環境では何もしない） */
export function saveWaveSoundSettings(settings: WaveSoundSettings): void {
	if (typeof localStorage === 'undefined') return;
	try {
		localStorage.setItem(WAVE_SOUND_STORAGE_KEY, serializeWaveSoundSettings(settings));
	} catch {
		// 保存できない環境でも再生自体は継続する
	}
}
