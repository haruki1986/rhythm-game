export const POINTS = { great: 10, good: 7, ok: 3, miss: 0 };

export function scoreOf(counts, total) {
  if (total === 0) return 0;
  const points = counts.great * POINTS.great + counts.good * POINTS.good + counts.ok * POINTS.ok;
  return Math.floor(100000 * points / (total * 10));
}

export function gateIndexes(total) {
  return [Math.ceil(total / 3), Math.ceil(total * 2 / 3), total];
}

export function starsOf(difficulty, score) {
  if (score < difficulty.gates[2]) return 0;
  if (score >= difficulty.star3) return 3;
  return score >= difficulty.star2 ? 2 : 1;
}
