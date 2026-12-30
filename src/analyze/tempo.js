import { FRAME_SECONDS, ONSET_DELAY } from './features.js';
import { fitAttackPhase } from './attacks.js';

const TAU = 2 * Math.PI;
const WINDOW_FRAMES = Math.round(12 / FRAME_SECONDS);
const wrap = (value, period) => value - Math.round(value / period) * period;

function spectrum(values, bpm, start = 0, end = values.length) {
  const angle = TAU * bpm * FRAME_SECONDS / 60;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  let real = Math.cos(angle * start);
  let imaginary = Math.sin(angle * start);
  let x = 0;
  let y = 0;
  for (let i = start; i < end; i++) {
    const value = values[i];
    x += value * real;
    y += value * imaginary;
    const next = real * cos - imaginary * sin;
    imaginary = real * sin + imaginary * cos;
    real = next;
  }
  return { strength: Math.hypot(x, y) / Math.max(1, end - start), phase: Math.atan2(y, x) };
}

function tempoScore({ onset, bass }, bpm, start, end) {
  return spectrum(onset, bpm, start, end).strength +
    0.5 * spectrum(onset, bpm * 2, start, end).strength +
    0.65 * spectrum(bass, bpm, start, end).strength;
}

function findTempo(features) {
  const length = features.onset.length;
  const width = Math.min(length, WINDOW_FRAMES);
  const stride = Math.max(1, Math.floor(width / 2));
  const starts = [];
  for (let start = 0; start + width <= length; start += stride) starts.push(start);
  if (starts.at(-1) !== length - width) starts.push(length - width);

  const coarse = [];
  for (let bpm = 60; bpm <= 240; bpm += 0.5) {
    let score = 0;
    for (const start of starts) score += tempoScore(features, bpm, start, start + width);
    coarse.push({ bpm, score: score / starts.length });
  }
  const peaks = coarse.filter(({ score }, i) =>
    score >= (coarse[i - 1]?.score ?? -Infinity) && score > (coarse[i + 1]?.score ?? -Infinity));
  peaks.sort((a, b) => b.score - a.score);
  const fundamental = peaks[0] ?? { bpm: 120, score: 0 };

  // Estimate the frequency on the long baseline within the winning 12-second peak.
  let best = { bpm: fundamental.bpm, score: -Infinity };
  const searchStart = Math.max(60, fundamental.bpm - 0.55);
  const searchEnd = Math.min(240, fundamental.bpm + 0.55);
  const increment = Math.min(0.02, 20 / (length * FRAME_SECONDS));
  for (let bpm = searchStart; bpm <= searchEnd; bpm += increment) {
    const score = 0.8 * tempoScore(features, bpm, 0, length) +
      0.2 * tempoScore(features, bpm, starts[0], starts[0] + width);
    if (score > best.score) best = { bpm, score };
  }
  const folded = best.bpm < 90 ? best.bpm * 2 : best.bpm > 180 ? best.bpm / 2 : best.bpm;
  const integer = Math.round(folded);
  const bpm = integer >= 90 && integer <= 180 && Math.abs(folded - integer) <= 0.06 ? integer : folded;
  const weaker = peaks.find(peak => {
    const ratio = peak.bpm / fundamental.bpm;
    return [0.5, 1, 2].every(multiple => Math.abs(ratio - multiple) > 0.025);
  });
  const contrast = Math.max(0, 1 - (weaker?.score ?? 0) / Math.max(0.001, fundamental.score));
  return { bpm, sourceBpm: best.bpm, confidence: Math.min(1, fundamental.score * (0.68 + 0.36 * contrast)) };
}

function beatPhase({ onset, bass }, bpm, start, end, sourceBpm = bpm) {
  const beat = 60 / bpm;
  const full = spectrum(onset, bpm, start, end);
  const low = spectrum(bass, bpm, start, end);
  const reference = low.strength > 0.92 * full.strength ? low : full;
  let time = reference.phase / TAU * beat;
  let strength = reference.strength;

  // If the tempo was doubled, the slower bass pulse can still anchor the faster grid.
  if (sourceBpm < bpm * 0.55) {
    const slower = spectrum(bass, bpm / 2, start, end);
    if (slower.strength > strength * 1.2) {
      time = slower.phase / TAU * beat * 2;
      strength = slower.strength;
    }
  }
  let correction = 0;
  let weight = 0.6 * strength;
  for (const multiple of [1, 2, 4]) {
    for (const values of [onset, bass]) {
      const harmonic = spectrum(values, bpm * multiple, start, end);
      const period = beat / multiple;
      const change = wrap(harmonic.phase / TAU * period - time, period);
      if (Math.abs(change) > Math.min(0.022, period * 0.23)) continue;
      const harmonicWeight = harmonic.strength * multiple * (values === onset ? 1 : 0.35);
      correction += harmonicWeight * change;
      weight += harmonicWeight;
    }
  }
  return { time: time + correction / (weight || 1) - ONSET_DELAY, strength };
}

function driftPoints(features, attacks, bpm, phase) {
  const length = features.onset.length;
  const beat = 60 / bpm;
  const windows = Math.round(length / WINDOW_FRAMES);
  if (windows < 3) return [];
  const observations = [];
  for (let i = 0; i < windows; i++) {
    const start = Math.round(length * i / windows);
    const end = Math.round(length * (i + 1) / windows);
    const radius = Math.min(0.055, beat * 0.14);
    const local = fitAttackPhase(attacks, beat, phase, start * FRAME_SECONDS, end * FRAME_SECONDS, radius, radius);
    if (!local) continue;
    observations.push({
      time: (start + end) / 2 * FRAME_SECONDS,
      shift: wrap(local.time - phase, beat),
      strength: local.strength,
    });
  }
  // Isolated deviations and half-beat switches are poor evidence of drift.
  const acceptable = point => point.strength >= 0.12 && Math.abs(point.shift) < beat * 0.22;
  const compatible = (a, b) => acceptable(a) && acceptable(b) &&
    b.time - a.time < 1.6 * length * FRAME_SECONDS / windows && Math.abs(a.shift - b.shift) < beat * 0.16;
  const points = observations.filter((point, i) =>
    (i > 0 && compatible(observations[i - 1], point)) ||
    (i + 1 < observations.length && compatible(point, observations[i + 1])));
  if (points.length < 3 || Math.max(...points.map(p => p.shift)) - Math.min(...points.map(p => p.shift)) < 0.009) {
    return [];
  }
  return points;
}

function measureDownbeat(features, phase, beat, drift) {
  const beats = new Float64Array(4);
  const counts = new Uint32Array(4);
  const frameRate = 1 / FRAME_SECONDS;
  for (let i = 0; phase + i * beat < features.onset.length * FRAME_SECONDS; i++) {
    const time = phase + i * beat;
    const frame = Math.round((time + shiftAt(drift, time) + ONSET_DELAY) * frameRate);
    if (frame < 0) continue;
    let bass = 0;
    let harmony = 0;
    for (let j = Math.max(0, frame - 3); j <= Math.min(features.bass.length - 1, frame + 7); j++) {
      bass = Math.max(bass, features.bass[j]);
      harmony = Math.max(harmony, features.harmony[j]);
    }
    beats[i % 4] += bass + 8 * harmony;
    counts[i % 4]++;
  }
  let strongest = 0;
  for (let i = 1; i < 4; i++) {
    if (beats[i] / (counts[i] || 1) > beats[strongest] / (counts[strongest] || 1)) strongest = i;
  }
  return phase + strongest * beat;
}

export function estimateTempo(features, attacks) {
  if (!features.onset.some(value => value > 0)) return { bpm: 120, offset: 0, confidence: 0, drift: [] };
  const { bpm, sourceBpm, confidence } = findTempo(features);
  const beat = 60 / bpm;
  const spectral = wrap(beatPhase(features, bpm, 0, features.onset.length, sourceBpm).time, beat);
  const duration = features.onset.length * FRAME_SECONDS;
  // The spectral estimate can be late when the bass swells. Leave a little
  // extra room on the early side, while staying within the same subdivision.
  const attack = fitAttackPhase(attacks, beat, spectral, 0, duration, beat * 0.16, beat * 0.11);
  const phase = attack && attack.gain >= 0.025 ? attack.time : spectral;
  const drift = attack ? driftPoints(features, attacks, bpm, phase) : [];
  const bar = 4 * beat;
  const downbeat = measureDownbeat(features, phase, beat, drift);
  const offset = downbeat - Math.ceil(downbeat / bar) * bar;
  return { bpm, offset, confidence, drift, attackLocked: Boolean(attack) };
}

function shiftAt(drift, time) {
  const index = drift.findIndex(point => point.time >= time);
  if (index < 0) return drift.at(-1)?.shift ?? 0;
  const after = drift[index];
  if (index === 0) return after.shift;
  const before = drift[index - 1];
  const fraction = (time - before.time) / (after.time - before.time);
  return before.shift + fraction * (after.shift - before.shift);
}

export function gridTimes(duration, bpm, offset, drift) {
  const step = 15 / bpm;
  const times = new Float32Array(Math.ceil((duration - offset) / step) + 1);
  for (let i = 0; i < times.length; i++) {
    const time = offset + i * step;
    times[i] = time + shiftAt(drift, time);
  }
  return times;
}
