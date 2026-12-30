import { atAnalysisRate, extractFeatures, gridFeatures, RATE } from './features.js';
import { estimateTempo, gridTimes } from './tempo.js';
import { attackEnvelope } from './attacks.js';

export { makeCharts } from './chart-maker.js';
export { pickHighlight } from './highlight.js';

export function analyze(pcm, rate = RATE) {
  if (!(pcm instanceof Float32Array) || !Number.isFinite(rate) || rate <= 0) {
    throw new TypeError('モノラルの音声データを読み取れません');
  }
  const duration = pcm.length / rate;
  const samples = atAnalysisRate(pcm, rate);
  const features = extractFeatures(samples);
  const attacks = attackEnvelope(samples, RATE);
  const { bpm, offset, confidence, drift, attackLocked } = estimateTempo(features, attacks);
  const times = gridTimes(duration, bpm, offset, drift);
  const cells = gridFeatures(features, times, 15 / bpm, attackLocked ? attacks : null);
  return { version: 1, duration, bpm, offset: times[0], confidence, cells };
}
