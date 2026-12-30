export const DIFFICULTIES = [
  { id: 'easy', name: 'かんたん', lanes: 3, windows: { great: 90, good: 160, ok: 220 },
    gates: [6000, 16000, 30000], star2: 50000, star3: 75000, approach: 2.2 },
  { id: 'normal', name: 'ふつう', lanes: 4, windows: { great: 60, good: 110, ok: 160 },
    gates: [10000, 27000, 50000], star2: 65000, star3: 85000, approach: 1.8 },
  { id: 'hard', name: 'むずかしい', lanes: 5, windows: { great: 45, good: 90, ok: 130 },
    gates: [12000, 32000, 60000], star2: 75000, star3: 90000, approach: 1.5 },
  { id: 'extreme', name: 'げきむず', lanes: 5, windows: { great: 40, good: 80, ok: 120 },
    gates: [14000, 38000, 70000], star2: 80000, star3: 92000, approach: 1.3 },
  { id: 'legend', name: 'でんせつ', lanes: 6, windows: { great: 35, good: 70, ok: 110 },
    gates: [16000, 48000, 80000], star2: 88000, star3: 95000, approach: 1.1 },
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
