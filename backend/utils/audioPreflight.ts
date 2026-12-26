/**
 * SUVIDHA — Lightweight Server-Side Audio Preflight Validation
 *
 * - Decodes uncompressed WAV (PCM 8/16/24/32-bit & IEEE float 32-bit) in pure Node.js
 *   to compute real duration, RMS energy, and peak amplitude.
 * - For compressed formats (WebM, MP3, M4A, OGG, FLAC, AAC):
 *   • Uses `ffmpeg` (if installed on PATH) to decode real PCM samples.
 *   • NEVER interprets compressed file bytes directly as PCM samples.
 *   • Validates container magic bytes to catch obvious malformed/spoofed files.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface AudioPreflightMetrics {
  durationSec: number;
  rmsEnergy: number;
  peakAmplitude: number;
  sampleRate: number;
  channels: number;
  decoder: 'wav_pcm' | 'ffmpeg_pcm' | 'none';
}

export type AudioPreflightResult =
  | {
      ok: true;
      metrics: AudioPreflightMetrics | null;
      note?: string;
    }
  | {
      ok: false;
      httpStatus: 400 | 422;
      code: 'empty' | 'malformed' | 'too_short' | 'silent';
      error: string;
      metrics?: AudioPreflightMetrics;
    };

export const MIN_AUDIO_DURATION_SEC = 0.25;
// Conservative thresholds so valid quiet speech (~0.01–0.05 RMS, >0.05 peak) always passes,
// while digital silence (0.0) and effectively silent noise floor (< -54 dBFS RMS & < -40 dBFS peak) are rejected.
export const SILENCE_RMS_THRESHOLD = 0.002;
export const SILENCE_PEAK_THRESHOLD = 0.01;

let cachedFfmpegAvailable: boolean | null = null;

function isFfmpegAvailable(): boolean {
  if (cachedFfmpegAvailable !== null) return cachedFfmpegAvailable;
  const check = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore', timeout: 3000 });
  cachedFfmpegAvailable = check.status === 0;
  return cachedFfmpegAvailable;
}

function isWavMime(mime: string): boolean {
  return mime === 'audio/wav' || mime === 'audio/x-wav' || mime === 'audio/wave';
}

function hasValidContainerSignature(buffer: Buffer, mime: string): boolean {
  if (buffer.length < 12) return false;
  if (isWavMime(mime)) {
    return buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WAVE';
  }
  if (mime === 'audio/webm') {
    return buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3;
  }
  if (mime === 'audio/ogg' || mime === 'audio/opus') {
    return buffer.toString('ascii', 0, 4) === 'OggS';
  }
  if (mime === 'audio/flac') {
    return buffer.toString('ascii', 0, 4) === 'fLaC';
  }
  if (mime === 'audio/mp4' || mime === 'audio/m4a' || mime === 'audio/x-m4a') {
    return buffer.toString('ascii', 4, 8) === 'ftyp';
  }
  if (mime === 'audio/mpeg' || mime === 'audio/mp3') {
    const isId3 = buffer.toString('ascii', 0, 3) === 'ID3';
    const isSync = buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0;
    return isId3 || isSync;
  }
  if (mime === 'audio/aac') {
    const isAdts = buffer[0] === 0xff && (buffer[1] & 0xf0) === 0xf0;
    const isAdif = buffer.toString('ascii', 0, 4) === 'ADIF';
    const isMp4 = buffer.toString('ascii', 4, 8) === 'ftyp';
    return isAdts || isAdif || isMp4;
  }
  return true;
}

function evaluatePcmMetrics(metrics: AudioPreflightMetrics): AudioPreflightResult {
  if (!Number.isFinite(metrics.durationSec) || metrics.durationSec < MIN_AUDIO_DURATION_SEC) {
    return {
      ok: false,
      httpStatus: 422,
      code: 'too_short',
      error: `Recording is too short (${metrics.durationSec.toFixed(2)}s). Please record at least 0.5 seconds of speech.`,
      metrics,
    };
  }
  if (metrics.rmsEnergy < SILENCE_RMS_THRESHOLD && metrics.peakAmplitude < SILENCE_PEAK_THRESHOLD) {
    return {
      ok: false,
      httpStatus: 422,
      code: 'silent',
      error: 'Recording appears silent or contains no detectable speech. Check your microphone and re-record closer to the source.',
      metrics,
    };
  }
  return { ok: true, metrics };
}

function analyzeWavPcm(buffer: Buffer): AudioPreflightResult {
  if (buffer.length < 44 || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
    return {
      ok: false,
      httpStatus: 400,
      code: 'malformed',
      error: 'Malformed WAV audio file: invalid RIFF/WAVE header.',
    };
  }

  let offset = 12;
  let audioFormat = 0;
  let numChannels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let dataStart = -1;
  let dataSize = 0;

  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const bodyStart = offset + 8;

    if (chunkId === 'fmt ') {
      if (chunkSize < 16 || bodyStart + 16 > buffer.length) {
        return { ok: false, httpStatus: 400, code: 'malformed', error: 'Malformed WAV file: truncated fmt chunk.' };
      }
      audioFormat = buffer.readUInt16LE(bodyStart);
      numChannels = buffer.readUInt16LE(bodyStart + 2);
      sampleRate = buffer.readUInt32LE(bodyStart + 4);
      bitsPerSample = buffer.readUInt16LE(bodyStart + 14);
    } else if (chunkId === 'data') {
      dataStart = bodyStart;
      dataSize = Math.min(chunkSize, buffer.length - bodyStart);
      break;
    }

    const padded = chunkSize + (chunkSize % 2);
    offset = bodyStart + padded;
  }

  if (dataStart < 0 || sampleRate <= 0 || numChannels <= 0 || bitsPerSample <= 0) {
    return {
      ok: false,
      httpStatus: 400,
      code: 'malformed',
      error: 'Malformed WAV file: missing fmt or data chunk.',
    };
  }

  // Only decode uncompressed PCM (1) or IEEE float (3); never read compressed WAV payloads as PCM
  const isPcm = audioFormat === 1 && [8, 16, 24, 32].includes(bitsPerSample);
  const isFloat = audioFormat === 3 && bitsPerSample === 32;
  if (!isPcm && !isFloat) {
    return {
      ok: true,
      metrics: null,
      note: `Non-PCM WAV codec (format=${audioFormat}, bits=${bitsPerSample}); skipped raw PCM decode.`,
    };
  }

  const bytesPerSample = bitsPerSample / 8;
  const frameSize = bytesPerSample * numChannels;
  const totalFrames = Math.floor(dataSize / frameSize);
  if (totalFrames <= 0) {
    return {
      ok: false,
      httpStatus: 422,
      code: 'silent',
      error: 'WAV recording contains zero audio frames.',
    };
  }

  const totalSamples = totalFrames * numChannels;
  let sumSq = 0;
  let peak = 0;

  for (let i = 0; i < totalSamples; i++) {
    const pos = dataStart + i * bytesPerSample;
    let sample = 0;
    if (isFloat) {
      sample = buffer.readFloatLE(pos);
    } else if (bitsPerSample === 8) {
      sample = (buffer.readUInt8(pos) - 128) / 128;
    } else if (bitsPerSample === 16) {
      sample = buffer.readInt16LE(pos) / 32768;
    } else if (bitsPerSample === 24) {
      const b0 = buffer[pos];
      const b1 = buffer[pos + 1];
      const b2 = buffer[pos + 2];
      let val = b0 | (b1 << 8) | (b2 << 16);
      if (val & 0x800000) val |= 0xff000000;
      sample = val / 8388608;
    } else if (bitsPerSample === 32) {
      sample = buffer.readInt32LE(pos) / 2147483648;
    }
    const abs = Math.abs(sample);
    if (abs > peak) peak = abs;
    sumSq += sample * sample;
  }

  const rmsEnergy = Number(Math.sqrt(sumSq / totalSamples).toFixed(6));
  const peakAmplitude = Number(peak.toFixed(6));
  const durationSec = Number((totalFrames / sampleRate).toFixed(3));

  return evaluatePcmMetrics({
    durationSec,
    rmsEnergy,
    peakAmplitude,
    sampleRate,
    channels: numChannels,
    decoder: 'wav_pcm',
  });
}

function analyzeWithFfmpeg(buffer: Buffer, mime: string): AudioPreflightResult {
  const ext =
    mime === 'audio/mpeg' || mime === 'audio/mp3'
      ? '.mp3'
      : mime === 'audio/mp4' || mime === 'audio/m4a' || mime === 'audio/x-m4a'
      ? '.m4a'
      : mime === 'audio/ogg' || mime === 'audio/opus'
      ? '.ogg'
      : mime === 'audio/flac'
      ? '.flac'
      : mime === 'audio/aac'
      ? '.aac'
      : '.webm';

  const tmpPath = path.join(os.tmpdir(), `suvidha_audio_${Date.now()}_${Math.random().toString(36).slice(2)}${ext}`);
  try {
    fs.writeFileSync(tmpPath, buffer);
    const proc = spawnSync(
      'ffmpeg',
      ['-v', 'error', '-i', tmpPath, '-f', 's16le', '-ac', '1', '-ar', '16000', 'pipe:1'],
      { maxBuffer: 64 * 1024 * 1024, timeout: 15000 }
    );
    if (proc.status !== 0 || !proc.stdout || proc.stdout.length < 2) {
      return {
        ok: false,
        httpStatus: 400,
        code: 'malformed',
        error: 'Malformed or unreadable audio file. Please upload a valid audio recording.',
      };
    }

    const pcm = proc.stdout;
    const totalSamples = Math.floor(pcm.length / 2);
    let sumSq = 0;
    let peak = 0;
    for (let i = 0; i < totalSamples; i++) {
      const s = pcm.readInt16LE(i * 2) / 32768;
      const abs = Math.abs(s);
      if (abs > peak) peak = abs;
      sumSq += s * s;
    }

    return evaluatePcmMetrics({
      durationSec: Number((totalSamples / 16000).toFixed(3)),
      rmsEnergy: Number(Math.sqrt(sumSq / totalSamples).toFixed(6)),
      peakAmplitude: Number(peak.toFixed(6)),
      sampleRate: 16000,
      channels: 1,
      decoder: 'ffmpeg_pcm',
    });
  } finally {
    try {
      fs.unlinkSync(tmpPath);
    } catch {}
  }
}

export function validateAudioPreflight(buffer: Buffer, mime: string): AudioPreflightResult {
  if (!buffer || buffer.length === 0) {
    return {
      ok: false,
      httpStatus: 400,
      code: 'empty',
      error: 'Uploaded audio file is empty.',
    };
  }

  if (!hasValidContainerSignature(buffer, mime)) {
    return {
      ok: false,
      httpStatus: 400,
      code: 'malformed',
      error: `Malformed or corrupted audio file for format ${mime}. Please re-record or upload a valid audio file.`,
    };
  }

  if (isWavMime(mime)) {
    return analyzeWavPcm(buffer);
  }

  if (isFfmpegAvailable()) {
    return analyzeWithFfmpeg(buffer, mime);
  }

  return {
    ok: true,
    metrics: null,
    note: 'Compressed audio decoder (ffmpeg) is not installed on this server; container signature verified, delegating speech check to Gemini.',
  };
}
