import { createFft } from './fft.js';
import { peakAttack } from './attacks.js';

export const RATE = 22050;
const WINDOW = 1024;
const HOP = 128;
const LAG = 4;
export const FRAME_SECONDS = HOP / RATE;
// The lagged difference moves the response forward by half the lag, but
// log compression makes the rising flank of the centered Hann window
// visible early. A unit impulse puts the net centroid about 4 ms early.
export const ONSET_DELAY = LAG * FRAME_SECONDS / 2 - WINDOW / (3 * RATE);
const transform = createFft(WINDOW);
const window = Float64Array.from({ length: WINDOW }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / WINDOW));

const edges = Array.from({ length: 41 }, (_, i) => Math.round(40 * 250 ** (i / 40) * WINDOW / RATE));
const bands = edges.slice(0, -1).map((edge, i) => {
  const lo = Math.max(1, edge);
  const hi = Math.max(lo + 1, edges[i + 1]);
  return { lo, hi, bass: hi * RATE / WINDOW < 200 };
});

function normalizeOnsets(values) {
  const radius = Math.round(0.5 / FRAME_SECONDS);
  const sums = new Float64Array(values.length + 1);
  for (let i = 0; i < values.length; i++) sums[i + 1] = sums[i] + values[i];
  let squares = 0;
  for (let i = 0; i < values.length; i++) {
    const lo = Math.max(0, i - radius);
    const hi = Math.min(values.length, i + radius + 1);
    values[i] = Math.max(0, values[i] - (sums[hi] - sums[lo]) / (hi - lo));
    squares += values[i] ** 2;
  }
  const rms = Math.sqrt(squares / values.length) || 1;
  for (let i = 0; i < values.length; i++) values[i] /= rms;
}

export function atAnalysisRate(pcm, rate) {
  if (rate === RATE) return pcm;
  const scale = rate / RATE;
  const result = new Float32Array(Math.round(pcm.length / scale));
  for (let i = 0; i < result.length; i++) {
    // Average source samples for downsampling, interpolate for upsampling.
    const start = i * scale;
    const first = Math.floor(start);
    if (scale <= 1) {
      const left = pcm[first] ?? 0;
      result[i] = left + (start - first) * ((pcm[first + 1] ?? left) - left);
      continue;
    }
    const end = Math.min(pcm.length, start + scale);
    let sum = 0;
    for (let j = first; j < end; j++) {
      sum += pcm[j] * (Math.min(j + 1, end) - Math.max(j, start));
    }
    result[i] = sum / (end - start);
  }
  return result;
}

export function extractFeatures(pcm) {
  const frames = Math.ceil(pcm.length / HOP);
  const features = Object.fromEntries(
    ['onset', 'bass', 'brightness', 'loudness', 'pitch', 'pitchConfidence', 'harmony']
      .map(key => [key, new Float32Array(frames)]),
  );
  const { onset, bass, brightness, loudness, pitch, pitchConfidence, harmony } = features;
  const real = new Float64Array(WINDOW);
  const imaginary = new Float64Array(WINDOW);
  const magnitude = new Float64Array(edges.at(-1));
  const history = Array.from({ length: LAG }, () => new Float64Array(bands.length));
  const pitchClass = new Uint8Array(113);
  for (let bin = 3; bin < pitchClass.length; bin++) {
    pitchClass[bin] = Math.round(69 + 12 * Math.log2(bin * RATE / (WINDOW * 440))) % 12;
  }
  const chroma = new Float64Array(12);
  const previousChroma = new Float64Array(12);
  const chromaWeight = 0.055;

  for (let frame = 0; frame < frames; frame++) {
    const start = frame * HOP - WINDOW / 2;
    let energy = 0;
    for (let i = 0; i < WINDOW; i++) {
      const sample = pcm[start + i] || 0;
      real[i] = sample * window[i];
      energy += real[i] ** 2;
    }
    loudness[frame] = Math.sqrt(energy / (WINDOW * 0.375));
    imaginary.fill(0);
    if (energy > 0) {
      transform(real, imaginary);
      for (let i = 1; i < magnitude.length; i++) magnitude[i] = Math.sqrt(real[i] ** 2 + imaginary[i] ** 2);
    } else {
      magnitude.fill(0);
    }

    const previous = history[frame % LAG];
    let total = 0;
    let bright = 0;
    let low = 0;
    for (let i = 0; i < bands.length; i++) {
      const { lo, hi, bass: isBass } = bands[i];
      let sum = 0;
      for (let bin = lo; bin < hi; bin++) sum += magnitude[bin];
      const level = Math.log1p(10 * sum / (hi - lo));
      const rise = Math.max(0, level - previous[i]);
      total += rise;
      bright += rise * i;
      if (isBass) low += rise;
      previous[i] = level;
    }
    onset[frame] = total;
    bass[frame] = low;
    brightness[frame] = total > 0 ? bright / (total * (bands.length - 1)) : 0;

    chroma.fill(0);
    let strongest = 0;
    let dominant = 0;
    let sumPeaks = 0;
    for (let bin = 3; bin < pitchClass.length; bin++) {
      const peak = magnitude[bin];
      if (peak <= magnitude[bin - 1] || peak <= magnitude[bin + 1]) continue;
      chroma[pitchClass[bin]] += peak;
      sumPeaks += peak;
      // Favor midrange fundamentals over kick and sub-bass.
      const strength = peak * Math.min(1, bin / 8);
      if (strength > strongest) {
        strongest = strength;
        dominant = bin;
      }
    }
    if (dominant > 0) {
      const left = magnitude[dominant - 1];
      const center = magnitude[dominant];
      const right = magnitude[dominant + 1];
      const fraction = 0.5 * (left - right) / (left - 2 * center + right);
      pitch[frame] = 69 + 12 * Math.log2((dominant + fraction) * RATE / (WINDOW * 440));
      pitchConfidence[frame] = strongest / sumPeaks;
    }
    if (sumPeaks > 0) {
      for (let i = 0; i < chroma.length; i++) {
        const current = chroma[i] / sumPeaks;
        harmony[frame] += Math.abs(current - previousChroma[i]) * chromaWeight;
        previousChroma[i] += (current - previousChroma[i]) * chromaWeight;
      }
    }
  }

  normalizeOnsets(onset);
  normalizeOnsets(bass);
  return features;
}

export function gridFeatures(features, times, step, attacks = null) {
  const cells = { times };
  for (const key of ['onset', 'bass', 'brightness', 'loudness', 'sustain', 'pitch', 'pitchConfidence']) {
    cells[key] = new Float32Array(times.length);
  }
  const { onset, bass, brightness, loudness, pitch, pitchConfidence } = features;
  for (let i = 0; i < times.length; i++) {
    const time = times[i];
    const lo = Math.max(0, Math.ceil((time - step * 0.43 + ONSET_DELAY) / FRAME_SECONDS));
    const hi = Math.min(onset.length, Math.ceil((time + step * 0.43 + ONSET_DELAY) / FRAME_SECONDS));
    let strongest = 0;
    for (let frame = lo; frame < hi; frame++) {
      const strength = onset[frame] * (1 - 0.35 * Math.abs(frame * FRAME_SECONDS - ONSET_DELAY - time) / step);
      if (strength > strongest) {
        strongest = strength;
        cells.brightness[i] = brightness[frame];
      }
      cells.bass[i] = Math.max(cells.bass[i], bass[frame]);
    }
    cells.onset[i] = attacks ? strongest + 0.65 * peakAttack(attacks, time, step * 0.33) : strongest;

    const begin = Math.max(0, Math.round(time / FRAME_SECONDS));
    const end = Math.min(loudness.length, Math.round((time + step) / FRAME_SECONDS));
    if (end <= begin) continue;
    let energy = 0;
    let tail = 0;
    let weightedPitch = 0;
    let pitchWeight = 0;
    for (let frame = begin; frame < end; frame++) {
      energy += loudness[frame];
      if (frame >= (begin + end) / 2) tail += loudness[frame];
      const weight = loudness[frame] * pitchConfidence[frame];
      pitchWeight += weight;
      weightedPitch += weight * pitch[frame];
    }
    cells.loudness[i] = energy / (end - begin);
    cells.sustain[i] = 2 * tail / (end - begin);
    cells.pitch[i] = pitchWeight > 0 ? weightedPitch / pitchWeight : 0;
    cells.pitchConfidence[i] = energy > 0 ? pitchWeight / energy : 0;
  }
  return cells;
}
