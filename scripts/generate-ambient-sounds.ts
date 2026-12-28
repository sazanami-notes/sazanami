/**
 * サイドバー「Wave Sound」用の環境音ループ（雨・焚き火・風）を合成して mp3 に書き出す。
 * 既存の static/sazanami-loop.mp3（波）はそのまま残し、ここでは新しい3音源だけを作る。
 *
 * 使い方:
 *   bun run scripts/generate-ambient-sounds.ts
 *
 * - 外部ライブラリなし（Node標準 + ffmpeg のみ）。乱数はシード固定で再現可能
 * - 末尾と先頭を等パワーでクロスフェードしてループの継ぎ目を無くす
 *   （出力長 LOOP_SECONDS 秒。末尾の直後が先頭のサンプルへ連続的につながる）
 * - ffmpeg は ~/.local/bin/ffmpeg を優先し、無ければ PATH 上の ffmpeg を使う
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SAMPLE_RATE = 44100;
const CHANNELS = 2;
/** 出力するループの長さ（秒） */
const LOOP_SECONDS = 24;
/** ループの継ぎ目用クロスフェード（秒） */
const CROSSFADE_SECONDS = 2;
/** mp3 のビットレート（ファイルサイズを抑えつつ環境音に十分な品質） */
const BITRATE = '96k';

type Rng = () => number;

/** シード固定の擬似乱数（mulberry32）。生成結果を毎回同じにするため */
function mulberry32(seed: number): Rng {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function totalSamples(): number {
	return Math.round((LOOP_SECONDS + CROSSFADE_SECONDS) * SAMPLE_RATE);
}

function loopSamples(): number {
	return Math.round(LOOP_SECONDS * SAMPLE_RATE);
}

function fillNoise(buf: Float64Array, rng: Rng): void {
	for (let i = 0; i < buf.length; i++) buf[i] = rng() * 2 - 1;
}

/** 1極ローパス（y += a * (x - y)） */
function lowpass(buf: Float64Array, cutoff: number): void {
	const a = 1 - Math.exp((-2 * Math.PI * cutoff) / SAMPLE_RATE);
	let y = 0;
	for (let i = 0; i < buf.length; i++) {
		y += a * (buf[i] - y);
		buf[i] = y;
	}
}

/** 1極ハイパス（元の信号 − ローパス） */
function highpass(buf: Float64Array, cutoff: number): void {
	const a = 1 - Math.exp((-2 * Math.PI * cutoff) / SAMPLE_RATE);
	let y = 0;
	for (let i = 0; i < buf.length; i++) {
		const x = buf[i];
		y += a * (x - y);
		buf[i] = x - y;
	}
}

/** 定ピークゲインのバンドパス（RBJ biquad・Q で帯域幅を決める） */
function bandpass(buf: Float64Array, freq: number, q: number): void {
	const w0 = (2 * Math.PI * freq) / SAMPLE_RATE;
	const alpha = Math.sin(w0) / (2 * q);
	const b0 = alpha;
	const b2 = -alpha;
	const a0 = 1 + alpha;
	const a1 = -2 * Math.cos(w0);
	const a2 = 1 - alpha;
	let x1 = 0;
	let x2 = 0;
	let y1 = 0;
	let y2 = 0;
	for (let i = 0; i < buf.length; i++) {
		const x0 = buf[i];
		const y0 = (b0 * x0 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
		x2 = x1;
		x1 = x0;
		y2 = y1;
		y1 = y0;
		buf[i] = y0;
	}
}

/** 0〜1を返すゆっくりしたうねり（周期の違う正弦波の合成） */
function lfo(t: number, phases: number[]): number {
	const v =
		Math.sin(2 * Math.PI * 0.055 * t + phases[0]) +
		0.6 * Math.sin(2 * Math.PI * 0.091 * t + phases[1]) +
		0.35 * Math.sin(2 * Math.PI * 0.021 * t + phases[2]);
	return (v / 1.95 + 1) / 2;
}

/** 指数関数的に減衰する正弦波の粒（雨粒・焚き火のはぜ）をランダムに散らす */
function addParticles(
	buf: Float64Array,
	rng: Rng,
	options: { rate: number; amp: number; minFreq: number; maxFreq: number; decayMs: number }
): void {
	const total = buf.length;
	const decay = 1 / ((options.decayMs / 1000) * SAMPLE_RATE);
	const length = Math.ceil(decay * 5);
	let time = -Math.log(1 - rng()) / options.rate;
	while (time < total / SAMPLE_RATE) {
		const start = Math.floor(time * SAMPLE_RATE);
		const freq = options.minFreq + (options.maxFreq - options.minFreq) * rng();
		const sign = rng() < 0.5 ? -1 : 1;
		const amp = options.amp * (0.25 + 0.75 * rng()) * sign;
		for (let k = 0; k < length && start + k < total; k++) {
			const env = Math.exp(-k * decay);
			buf[start + k] +=
				amp * env * Math.sin((2 * Math.PI * freq * k) / SAMPLE_RATE) * (1 - k / length);
		}
		time += -Math.log(1 - rng()) / options.rate;
	}
}

function crossfadeLoop(raw: Float64Array, loop: number, fade: number): Float64Array {
	const out = new Float64Array(loop);
	for (let i = 0; i < loop; i++) {
		if (i < fade) {
			// 等パワー（sin/cos）で先頭と末尾を重ねる。i=0 は raw[loop] になり末尾 raw[loop-1] と連続する
			const theta = (Math.PI / 2) * (i / fade);
			out[i] = raw[i] * Math.sin(theta) + raw[loop + i] * Math.cos(theta);
		} else {
			out[i] = raw[i];
		}
	}
	return out;
}

/** RMS を targetDb に合わせて正規化し、ピークは 0.95 以下に抑える */
function normalize(channels: Float64Array[], targetDb: number): void {
	const n = channels[0].length;
	let sum = 0;
	for (const buf of channels) {
		for (let i = 0; i < n; i++) sum += buf[i] * buf[i];
	}
	const rms = Math.sqrt(sum / (n * channels.length));
	const target = Math.pow(10, targetDb / 20);
	const gain = rms > 0 ? target / rms : 1;
	let peak = 0;
	for (const buf of channels) {
		for (let i = 0; i < n; i++) {
			buf[i] *= gain;
			peak = Math.max(peak, Math.abs(buf[i]));
		}
	}
	if (peak > 0.95) {
		const scale = 0.95 / peak;
		for (const buf of channels) {
			for (let i = 0; i < n; i++) buf[i] *= scale;
		}
	}
}

function channelBuffers(): [Float64Array, Float64Array] {
	const total = totalSamples();
	return [new Float64Array(total), new Float64Array(total)];
}

/** 雨: 広帯域のノイズに雨粒のパラパラを重ね、ゆっくり強弱をつける */
function synthesizeRain(): Float64Array[] {
	const rng = mulberry32(0x5a1a_0001);
	const [left, right] = channelBuffers();
	for (const buf of [left, right]) {
		fillNoise(buf, rng);
		highpass(buf, 500);
		lowpass(buf, 8000);
	}
	for (const ch of [0, 1]) {
		const buf = ch === 0 ? left : right;
		const phases = [rng() * Math.PI * 2, rng() * Math.PI * 2, rng() * Math.PI * 2];
		for (let i = 0; i < buf.length; i++) {
			const t = i / SAMPLE_RATE;
			buf[i] *= 0.55 + 0.45 * lfo(t, phases);
		}
		addParticles(buf, rng, { rate: 34, amp: 0.1, minFreq: 2400, maxFreq: 6500, decayMs: 3 });
		addParticles(buf, rng, { rate: 9, amp: 0.14, minFreq: 900, maxFreq: 2200, decayMs: 6 });
	}
	const out = [left, right].map((buf) => crossfadeLoop(buf, loopSamples(), crossfadeSamples()));
	normalize(out, -20);
	return out;
}

/** 焚き火: 低い唸り＋かすかなシューという音＋はぜる粒 */
function synthesizeFire(): Float64Array[] {
	const rng = mulberry32(0x5a1a_0002);
	const [left, right] = channelBuffers();
	for (const buf of [left, right]) {
		const rumbleBase = new Float64Array(buf.length);
		fillNoise(rumbleBase, rng);
		lowpass(rumbleBase, 240);
		lowpass(rumbleBase, 240);
		const hissBase = new Float64Array(buf.length);
		fillNoise(hissBase, rng);
		bandpass(hissBase, 1400, 0.6);
		const phases = [rng() * Math.PI * 2, rng() * Math.PI * 2, rng() * Math.PI * 2];
		for (let i = 0; i < buf.length; i++) {
			const t = i / SAMPLE_RATE;
			const swell = 0.45 + 0.55 * lfo(t, phases);
			buf[i] = rumbleBase[i] * 3.2 * swell + hissBase[i] * 0.16 * (0.6 + 0.4 * swell);
		}
		addParticles(buf, rng, { rate: 13, amp: 0.55, minFreq: 1400, maxFreq: 4200, decayMs: 2 });
		addParticles(buf, rng, { rate: 5, amp: 0.4, minFreq: 600, maxFreq: 1500, decayMs: 4 });
		addParticles(buf, rng, { rate: 2.2, amp: 0.32, minFreq: 140, maxFreq: 380, decayMs: 14 });
	}
	const out = [left, right].map((buf) => crossfadeLoop(buf, loopSamples(), crossfadeSamples()));
	normalize(out, -22);
	return out;
}

/** 風: 低い唸りと中域のざわめきを、ゆっくりした突風のうねりで揺らす */
function synthesizeWind(): Float64Array[] {
	const rng = mulberry32(0x5a1a_0003);
	const [left, right] = channelBuffers();
	for (const buf of [left, right]) {
		const lowBase = new Float64Array(buf.length);
		fillNoise(lowBase, rng);
		lowpass(lowBase, 300);
		lowpass(lowBase, 300);
		const midBase = new Float64Array(buf.length);
		fillNoise(midBase, rng);
		bandpass(midBase, 780, 0.7);
		const lowPhases = [rng() * Math.PI * 2, rng() * Math.PI * 2, rng() * Math.PI * 2];
		const midPhases = [rng() * Math.PI * 2, rng() * Math.PI * 2, rng() * Math.PI * 2];
		for (let i = 0; i < buf.length; i++) {
			const t = i / SAMPLE_RATE;
			const lowSwell = 0.25 + 0.75 * Math.pow(lfo(t, lowPhases), 1.6);
			const midSwell = 0.15 + 0.85 * Math.pow(lfo(t, midPhases), 2.2);
			buf[i] = lowBase[i] * 4.2 * lowSwell + midBase[i] * 0.9 * midSwell;
		}
	}
	const out = [left, right].map((buf) => crossfadeLoop(buf, loopSamples(), crossfadeSamples()));
	normalize(out, -22);
	return out;
}

function crossfadeSamples(): number {
	return Math.round(CROSSFADE_SECONDS * SAMPLE_RATE);
}

function writeWav(channels: Float64Array[]): Uint8Array {
	const frames = channels[0].length;
	const bytesPerSample = 2;
	const dataSize = frames * CHANNELS * bytesPerSample;
	const buffer = new ArrayBuffer(44 + dataSize);
	const view = new DataView(buffer);
	const writeTag = (offset: number, tag: string) => {
		for (let i = 0; i < tag.length; i++) view.setUint8(offset + i, tag.charCodeAt(i));
	};
	writeTag(0, 'RIFF');
	view.setUint32(4, 36 + dataSize, true);
	writeTag(8, 'WAVE');
	writeTag(12, 'fmt ');
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true);
	view.setUint16(22, CHANNELS, true);
	view.setUint32(24, SAMPLE_RATE, true);
	view.setUint32(28, SAMPLE_RATE * CHANNELS * bytesPerSample, true);
	view.setUint16(32, CHANNELS * bytesPerSample, true);
	view.setUint16(34, 16, true);
	writeTag(36, 'data');
	view.setUint32(40, dataSize, true);
	let offset = 44;
	for (let i = 0; i < frames; i++) {
		for (let ch = 0; ch < CHANNELS; ch++) {
			const sample = Math.max(-1, Math.min(1, channels[ch][i]));
			view.setInt16(offset, Math.round(sample * 32767), true);
			offset += 2;
		}
	}
	return new Uint8Array(buffer);
}

function ffmpegPath(): string {
	const local = join(homedir(), '.local/bin/ffmpeg');
	return existsSync(local) ? local : 'ffmpeg';
}

function seamError(channels: Float64Array[]): number {
	let worst = 0;
	for (const buf of channels) {
		worst = Math.max(worst, Math.abs(buf[0] - buf[buf.length - 1]));
	}
	return worst;
}

function main(): void {
	const root = join(dirname(fileURLToPath(import.meta.url)), '..');
	const outDir = join(root, 'static/sounds');
	mkdirSync(outDir, { recursive: true });
	const workDir = mkdtempSync(join(tmpdir(), 'sazanami-sounds-'));
	const sounds: { file: string; channels: Float64Array[] }[] = [
		{ file: 'rain.mp3', channels: synthesizeRain() },
		{ file: 'fire.mp3', channels: synthesizeFire() },
		{ file: 'wind.mp3', channels: synthesizeWind() }
	];
	try {
		for (const { file, channels } of sounds) {
			const wavPath = join(workDir, `${file}.wav`);
			writeFileSync(wavPath, writeWav(channels));
			const mp3Path = join(outDir, file);
			const result = spawnSync(
				ffmpegPath(),
				[
					'-y',
					'-hide_banner',
					'-loglevel',
					'error',
					'-i',
					wavPath,
					'-map_metadata',
					'-1',
					'-codec:a',
					'libmp3lame',
					'-b:a',
					BITRATE,
					'-ar',
					String(SAMPLE_RATE),
					'-ac',
					String(CHANNELS),
					mp3Path
				],
				{ stdio: 'inherit' }
			);
			if (result.status !== 0) throw new Error(`ffmpeg failed for ${file}`);
			console.log(
				`wrote static/sounds/${file} (${LOOP_SECONDS}s loop, seam Δ=${seamError(channels).toFixed(4)})`
			);
		}
	} finally {
		rmSync(workDir, { recursive: true, force: true });
	}
}

main();
