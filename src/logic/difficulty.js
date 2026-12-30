export const DIFFICULTIES = [
  { id: 'easy', name: 'かんたん', lanes: 3, windows: { great: 90, good: 160, ok: 220 },
    gates: [6000, 16000, 30000], star2: 50000, star3: 75000, approach: 2.2, thumbGap: 0.40 },
  { id: 'normal', name: 'ふつう', lanes: 4, windows: { great: 75, good: 135, ok: 190 },
    gates: [8000, 22000, 40000], star2: 60000, star3: 80000, approach: 2.0, thumbGap: 0.28 },
  { id: 'hard', name: 'むずかしい', lanes: 5, windows: { great: 55, good: 105, ok: 150 },
    gates: [10000, 27000, 50000], star2: 68000, star3: 86000, approach: 1.7, thumbGap: 0.22 },
  { id: 'extreme', name: 'げきむず', lanes: 5, windows: { great: 45, good: 90, ok: 130 },
    gates: [12000, 33000, 60000], star2: 75000, star3: 90000, approach: 1.5, thumbGap: 0.18 },
  { id: 'legend', name: 'でんせつ', lanes: 6, windows: { great: 40, good: 80, ok: 120 },
    gates: [14000, 40000, 70000], star2: 82000, star3: 93000, approach: 1.3, thumbGap: 0.15 },
];

export function getDifficulty(id) {
  const difficulty = DIFFICULTIES.find(entry => entry.id === id);
  if (!difficulty) throw new RangeError(`Unknown difficulty: ${id}`);
  return difficulty;
}

export function judge(difficulty, deltaMs) {
  const distance = Math.abs(deltaMs);
  const { great, good, ok } = difficulty.windows;
  if (distance <= great) return 'great';
  if (distance <= good) return 'good';
  if (distance <= ok) return 'ok';
  return null;
}
