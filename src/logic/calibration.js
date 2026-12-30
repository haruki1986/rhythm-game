export function estimateOffset(taps, beats) {
  const usableBeats = beats.filter(Number.isFinite);
  const usableTaps = taps.filter(Number.isFinite);
  if (usableTaps.length < 8 || usableBeats.length === 0) return { ok: false, reason: 'few' };

  const offsets = usableTaps.map(tap => {
    let closest = tap - usableBeats[0];
    for (const beat of usableBeats) {
      const offset = tap - beat;
      if (Math.abs(offset) < Math.abs(closest)) closest = offset;
    }
    return closest;
  }).sort((a, b) => a - b);

  const middle = Math.floor(offsets.length / 2);
  const median = (offsets[middle] + offsets[Math.ceil(offsets.length / 2) - 1]) / 2;
  const retained = offsets.filter(offset => Math.abs(offset - median) <= 0.12 + 1e-9);
  if (retained.length < 8) return { ok: false, reason: 'few' };

  const mean = retained.reduce((sum, offset) => sum + offset, 0) / retained.length;
  const variance = retained.reduce((sum, offset) => sum + (offset - mean) ** 2, 0) / retained.length;
  if (Math.sqrt(variance) > 0.06 + 1e-9) return { ok: false, reason: 'spread' };
  return { ok: true, offset: Math.max(-0.4, Math.min(0.4, mean)) };
}
