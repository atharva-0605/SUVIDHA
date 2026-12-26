/**
 * SUVIDHA — Client-Side Web Audio Acoustic Feature Extraction
 *
 * Extracts real time- and frequency-domain acoustic features from recorded or
 * uploaded audio blobs using the browser's native Web Audio API (zero external
 * dependencies, zero ffmpeg requirement, zero simulated/fallback numbers).
 */

export interface AcousticFeatures {
  rms_energy: number;
  spectral_centroid: number;
  dominant_frequency_peaks: number[];
  zero_crossing_rate: number;
  band_energies: number[];
}

export interface AudioFeatureMetadata {
  duration_sec: number;
  sample_rate: number;
  peak_amplitude: number;
  frames_analyzed: number;
  source_name: string;
}

// 8 industrial frequency bands (Hz)
export const ACOUSTIC_BAND_LABELS = [
  '20–100',
  '100–250',
  '250–500',
  '500–1k',
  '1k–2k',
  '2k–4k',
  '4k–8k',
  '8k+',
] as const;

const BAND_EDGES_HZ: Array<[number, number]> = [
  [20, 100],
  [100, 250],
  [250, 500],
  [500, 1000],
  [1000, 2000],
  [2000, 4000],
  [4000, 8000],
  [8000, Infinity],
];

const SILENCE_RMS_THRESHOLD = 0.0005;
const MIN_DURATION_SEC = 0.1;

function round(value: number, digits: number): number {
  const factor = Math.pow(10, digits);
  return Math.round(value * factor) / factor;
}

/**
 * In-place iterative Cooley-Tukey radix-2 FFT.
 * `re` and `im` must have length equal to a power of 2.
 */
function fftRadix2(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  // Bit-reversal permutation
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) {
      j ^= bit;
    }
    j ^= bit;
    if (i < j) {
      const tr = re[i]; re[i] = re[j]; re[j] = tr;
      const ti = im[i]; im[i] = im[j]; im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const angle = (-2 * Math.PI) / len;
    const wReStep = Math.cos(angle);
    const wImStep = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      for (let j = 0; j < half; j++) {
        const uIdx = i + j;
        const vIdx = uIdx + half;
        const vRe = re[vIdx] * wRe - im[vIdx] * wIm;
        const vIm = re[vIdx] * wIm + im[vIdx] * wRe;
        re[vIdx] = re[uIdx] - vRe;
        im[vIdx] = im[uIdx] - vIm;
        re[uIdx] += vRe;
        im[uIdx] += vIm;
        const nextWRe = wRe * wReStep - wIm * wImStep;
        wIm = wRe * wImStep + wIm * wReStep;
        wRe = nextWRe;
      }
    }
  }
}

export function isEffectivelySilent(features: AcousticFeatures): boolean {
  return (
    !Number.isFinite(features.rms_energy) ||
    features.rms_energy < SILENCE_RMS_THRESHOLD ||
    features.band_energies.every((b) => b <= 0)
  );
}

/**
 * Pure PCM sample extractor (shared between browser Web Audio decode and automated unit checks).
 */
export function computeAcousticFeaturesFromSamples(
  mono: Float32Array,
  sampleRate: number,
  sourceName = 'audio'
): { features: AcousticFeatures; metadata: AudioFeatureMetadata } {
  if (!mono || mono.length === 0 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new Error('Audio contains no decodable samples.');
  }
  const durationSec = mono.length / sampleRate;
  if (durationSec < MIN_DURATION_SEC) {
    throw new Error(`Audio is too short (${durationSec.toFixed(2)}s). Record at least 0.5 seconds of machine audio.`);
  }

  // Time-domain RMS energy, peak amplitude, and zero-crossing rate
  let sumSq = 0;
  let peakAmp = 0;
  let zeroCrossings = 0;
  for (let i = 0; i < mono.length; i++) {
    const s = mono[i];
    sumSq += s * s;
    const abs = Math.abs(s);
    if (abs > peakAmp) peakAmp = abs;
    if (i > 0 && ((mono[i - 1] >= 0 && s < 0) || (mono[i - 1] < 0 && s >= 0))) {
      zeroCrossings++;
    }
  }
  const rmsEnergy = Math.sqrt(sumSq / mono.length);
  const zcr = zeroCrossings / Math.max(1, mono.length - 1);

  // Choose FFT size (power of 2, capped at 2048)
  let fftSize = 2048;
  while (fftSize > mono.length && fftSize > 256) {
    fftSize >>= 1;
  }
  const halfBins = fftSize >> 1;
  const binHz = sampleRate / fftSize;

  // Precompute Hann window
  const hann = new Float64Array(fftSize);
  for (let i = 0; i < fftSize; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / Math.max(1, fftSize - 1)));
  }

  // Analyze up to 24 evenly spaced frames across the full clip
  const maxStart = Math.max(0, mono.length - fftSize);
  const frameCount = maxStart === 0 ? 1 : Math.min(24, Math.max(1, Math.floor(mono.length / (fftSize / 2))));
  const avgMag = new Float64Array(halfBins);
  const re = new Float64Array(fftSize);
  const im = new Float64Array(fftSize);

  for (let f = 0; f < frameCount; f++) {
    const start = frameCount === 1 ? 0 : Math.floor((f * maxStart) / (frameCount - 1));
    for (let i = 0; i < fftSize; i++) {
      re[i] = (mono[start + i] || 0) * hann[i];
      im[i] = 0;
    }
    fftRadix2(re, im);
    for (let k = 1; k < halfBins; k++) {
      avgMag[k] += Math.hypot(re[k], im[k]) / frameCount;
    }
  }

  // Spectral centroid (Hz)
  let weightedSum = 0;
  let magSum = 0;
  for (let k = 1; k < halfBins; k++) {
    const freq = k * binHz;
    const mag = avgMag[k];
    weightedSum += freq * mag;
    magSum += mag;
  }
  // Backend requires spectral_centroid > 0; report a truthful small minimum only when rejecting silent audio separately
  const spectralCentroid = magSum > 0 ? weightedSum / magSum : 0;

  // 8 band energies (normalized RMS magnitude per band so values are comparable across sample rates)
  const bandSums = new Float64Array(BAND_EDGES_HZ.length);
  for (let k = 1; k < halfBins; k++) {
    const freq = k * binHz;
    const power = avgMag[k] * avgMag[k];
    for (let b = 0; b < BAND_EDGES_HZ.length; b++) {
      const [lo, hi] = BAND_EDGES_HZ[b];
      if (freq >= lo && freq < hi) {
        bandSums[b] += power;
        break;
      }
    }
  }
  const totalBandPower = bandSums.reduce((acc, v) => acc + v, 0);
  const bandEnergies = Array.from(bandSums, (p) =>
    totalBandPower > 0 ? round(p / totalBandPower, 5) : 0
  );

  // Top 3 dominant frequency peaks (local maxima above DC bin)
  const peakCandidates: Array<{ freq: number; mag: number }> = [];
  for (let k = 2; k < halfBins - 1; k++) {
    if (avgMag[k] > avgMag[k - 1] && avgMag[k] >= avgMag[k + 1] && avgMag[k] > 0) {
      peakCandidates.push({ freq: k * binHz, mag: avgMag[k] });
    }
  }
  peakCandidates.sort((a, b) => b.mag - a.mag);
  const dominantPeaks = peakCandidates.slice(0, 3).map((p) => Math.round(p.freq));

  return {
    features: {
      rms_energy: round(rmsEnergy, 6),
      spectral_centroid: round(spectralCentroid, 1),
      zero_crossing_rate: round(zcr, 5),
      dominant_frequency_peaks: dominantPeaks,
      band_energies: bandEnergies,
    },
    metadata: {
      duration_sec: round(durationSec, 2),
      sample_rate: sampleRate,
      peak_amplitude: round(peakAmp, 5),
      frames_analyzed: frameCount,
      source_name: sourceName,
    },
  };
}

/**
 * Decodes a recorded or uploaded audio Blob via Web Audio API and computes real acoustic features.
 */
export async function extractAudioFeaturesFromBlob(
  blob: Blob,
  sourceName = 'recording'
): Promise<{ features: AcousticFeatures; metadata: AudioFeatureMetadata }> {
  if (!blob || blob.size === 0) {
    throw new Error('Selected audio file is empty.');
  }

  const AudioCtx = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext | undefined;
  if (!AudioCtx) {
    throw new Error('Web Audio API is not supported in this browser.');
  }

  const arrayBuffer = await blob.arrayBuffer();
  const ctx = new AudioCtx();
  try {
    let audioBuffer: AudioBuffer;
    try {
      audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
    } catch {
      throw new Error('Unable to decode this audio file. Upload a valid WAV, WebM, MP3, OGG, or M4A recording.');
    }

    const { numberOfChannels, length, sampleRate } = audioBuffer;
    if (length === 0) {
      throw new Error('Audio recording contains no samples.');
    }

    const mono = new Float32Array(length);
    for (let ch = 0; ch < numberOfChannels; ch++) {
      const chData = audioBuffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        mono[i] += chData[i] / numberOfChannels;
      }
    }

    return computeAcousticFeaturesFromSamples(mono, sampleRate, sourceName);
  } finally {
    await ctx.close().catch(() => {});
  }
}
