export function pickHighlight({ duration, cells }, seconds = 90) {
  if (duration <= seconds) return { start: 0, end: duration };

  const { times, loudness, onset } = cells;
  const energy = new Float64Array(times.length + 1);
  for (let i = 0; i < times.length; i++) {
    energy[i + 1] = energy[i] + loudness[i] * (1 + Math.min(onset[i], 5) * 0.05);
  }
  let bestStart;
  let bestScore = -Infinity;
  let end = 0;
  for (let i = 0; i < times.length && times[i] <= duration - seconds; i += 16) {
    if (times[i] < 0) continue;
    while (end < times.length && times[end] < times[i] + seconds) end++;
    const score = (energy[end] - energy[i]) / (end - i);
    if (score > bestScore) {
      bestStart = times[i];
      bestScore = score;
    }
  }
  if (bestStart === undefined) {
    bestStart = times.find((time, i) => i % 16 === 0 && time >= 0 && time < duration) ?? 0;
  }
  return { start: bestStart, end: Math.min(duration, bestStart + seconds) };
}
