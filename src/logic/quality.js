const LEVELS = ['high', 'mid', 'low'];
const WINDOW = 60;
const COOLDOWN = 120;

export function createQualityGovernor() {
  const samples = new Float64Array(WINDOW);
  let index = 0;
  let count = 0;
  let total = 0;
  let cooldown = 0;
  let level = 0;

  return {
    frame(ms) {
      if (level === LEVELS.length - 1) return LEVELS[level];
      total += ms - samples[index];
      samples[index] = ms;
      index = (index + 1) % WINDOW;
      count = Math.min(count + 1, WINDOW);

      if (cooldown > 0) {
        cooldown--;
      } else if (count === WINDOW && total > 20 * WINDOW) {
        level++;
        cooldown = COOLDOWN;
      }
      return LEVELS[level];
    },
  };
}
