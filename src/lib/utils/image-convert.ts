/**
 * アップロード前のAVIF変換（ブラウザ側でWASMエンコード）
 *
 * 方針:
 * - JPEG / PNG / WebP のみAVIFへ変換（GIFはアニメーションが消えるので対象外、SVGも対象外）
 * - 変換失敗時は元のファイルをそのまま使う（アップロードは止めない）
 * - 大きい画像は長辺 maxDimension に縮小
 * - 品質・長辺はユーザーが3段階から選べる（localStorage に保存、既定は 'standard'）
 */

const CONVERTIBLE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MIN_SIZE_BYTES = 20 * 1024; // 小さい画像はAVIFにすると逆に重いことがある
const AVIF_SPEED = 6; // 0(遅い/高圧縮)〜10(速い)

export type ImageQuality = 'high' | 'standard' | 'light';

export interface ImageQualityPreset {
	quality: number;
	maxDimension: number;
}

/** 既定は 'standard' = 従来の quality 62 / 長辺2560 と完全一致 */
export const DEFAULT_IMAGE_QUALITY: ImageQuality = 'standard';
export const IMAGE_QUALITY_STORAGE_KEY = 'sazanami:image-quality';

export const IMAGE_QUALITY_PRESETS: Record<ImageQuality, ImageQualityPreset> = {
	high: { quality: 72, maxDimension: 2560 },
	standard: { quality: 62, maxDimension: 2560 },
	light: { quality: 50, maxDimension: 1920 }
};

/** 既定品質（後方互換のため公開を維持） */
export const AVIF_QUALITY = IMAGE_QUALITY_PRESETS[DEFAULT_IMAGE_QUALITY].quality;

/** 未知の値を既定に丸める（localStorage に古い/壊れた値が入っていても安全） */
export function normalizeImageQuality(value: unknown): ImageQuality {
	return value === 'high' || value === 'standard' || value === 'light'
		? value
		: DEFAULT_IMAGE_QUALITY;
}

export function getImageQualityPreset(
	quality: ImageQuality | string | null | undefined
): ImageQualityPreset {
	return IMAGE_QUALITY_PRESETS[normalizeImageQuality(quality)];
}

/**
 * localStorage から設定を読む。SSR では呼ばれても既定値を返す。
 */
export function readImageQuality(): ImageQuality {
	try {
		if (typeof localStorage === 'undefined') return DEFAULT_IMAGE_QUALITY;
		return normalizeImageQuality(localStorage.getItem(IMAGE_QUALITY_STORAGE_KEY));
	} catch {
		// プライベートモード等で localStorage が触れない場合は既定
		return DEFAULT_IMAGE_QUALITY;
	}
}

export function saveImageQuality(quality: ImageQuality): void {
	try {
		if (typeof localStorage === 'undefined') return;
		localStorage.setItem(IMAGE_QUALITY_STORAGE_KEY, normalizeImageQuality(quality));
	} catch {
		// 保存できなくても変換自体は続行できる
	}
}

export function canConvertToAvif(file: File): boolean {
	return CONVERTIBLE_TYPES.has(file.type) && file.size >= MIN_SIZE_BYTES;
}

/** ファイル名の拡張子を差し替える */
function withExtension(name: string, ext: string): string {
	const base = name.replace(/\.[^./\\]+$/, '');
	return `${base}.${ext}`;
}

/**
 * 画像をAVIFに変換する。変換できない場合は null を返す（呼び出し側でフォールバック）。
 * quality を省略した場合はユーザー設定（未設定なら 'standard'）を使う。
 */
export async function convertToAvif(
	file: File,
	quality: ImageQuality | string | null = null
): Promise<File | null> {
	if (!canConvertToAvif(file)) return null;

	const preset = getImageQualityPreset(quality ?? readImageQuality());

	try {
		const bitmap = await createImageBitmap(file);
		const scale = Math.min(1, preset.maxDimension / Math.max(bitmap.width, bitmap.height));
		const width = Math.max(1, Math.round(bitmap.width * scale));
		const height = Math.max(1, Math.round(bitmap.height * scale));

		const canvas = document.createElement('canvas');
		canvas.width = width;
		canvas.height = height;
		const ctx = canvas.getContext('2d', { alpha: true });
		if (!ctx) return null;
		ctx.drawImage(bitmap, 0, 0, width, height);
		bitmap.close?.();

		const imageData = ctx.getImageData(0, 0, width, height);

		// WASMエンコーダは必要になった時だけ読み込む（初回のみ数MB）
		const { default: encode } = await import('@jsquash/avif/encode');
		const buffer = await encode(imageData, { quality: preset.quality, speed: AVIF_SPEED });

		// 変換結果の方が大きい場合は元を優先
		if (buffer.byteLength >= file.size) return null;

		return new File([buffer], withExtension(file.name, 'avif'), {
			type: 'image/avif',
			lastModified: file.lastModified
		});
	} catch (err) {
		console.warn('AVIF conversion failed, falling back to original:', err);
		return null;
	}
}

/** 変換できればAVIF、できなければ元ファイルを返す */
export async function toAvifOrOriginal(
	file: File,
	quality: ImageQuality | string | null = null
): Promise<File> {
	const converted = await convertToAvif(file, quality);
	return converted ?? file;
}
