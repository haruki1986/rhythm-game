const tiers = ['normal', 'rare', 'super', 'song'];
const beatNames = ['dark', 'lights', 'gather', 'tell', 'hold', 'crack', 'burst', 'silhouette', 'reveal'];

// Each camera row starts a cut. Color changes can also happen within a cut.
const scripts = {
  normal: {
    beats: [0, .18, .36, 1.05, 1.78, 2.12, 2.46, 2.74, 3],
    camera: [[0, 'front', 'push']],
    rises: [],
  },
  rare: {
    beats: [0, .18, .36, 1.35, 3.76, 4.33, 4.90, 5.22, 5.5],
    camera: [[0, 'front', 'push'], [1.35, 'low', 'tilt'], [2.85, 'side', 'orbit'], [4.90, 'front', 'pull']],
    rises: [1.35],
    eyes: 2,
  },
  super: {
    beats: [0, .18, .36, 1.48, 5.16, 6.13, 7.03, 7.57, 8],
    camera: [[0, 'front', 'push'], [1.48, 'top', 'orbit'], [3.18, 'low', 'shake'],
      [5.16, 'close', 'dive'], [7.03, 'front', 'pull']],
    rises: [1.48, 3.18],
    eyes: 2.16, large: 4, blackoutAt: 5.91,
  },
  song: {
    beats: [0, .18, .36, 1.60, 7.46, 8.43, 9.11, 9.51, 10],
    camera: [[0, 'front', 'push'], [1.60, 'side', 'orbit'], [3.50, 'top', 'tilt'],
      [5, 'low', 'push'], [7.46, 'close', 'dive'], [9.11, 'front', 'pull']],
    rises: [1.60, 3.50, 5],
    eyes: 2.42, large: 6.13, blackoutAt: 8.19,
  },
  duplicate: {
    beats: [0, .14, .31, .76, 1.31, 1.54, 1.87, 2.11, 2.35],
    camera: [[0, 'front', 'push']],
    rises: [],
  },
};

export function createShow({ tier, duplicate = false, hero = 'hibiki', random = () => 1 }) {
  const rank = tiers.indexOf(tier);
  const script = scripts[duplicate ? 'duplicate' : tier];
  const beats = beatNames.map((name, i) => ({ name, at: script.beats[i] }));
  const crackAt = beats[5].at;
  const revealAt = beats.at(-1).at;
  const duration = duplicate ? 3 : revealAt + 2;
  const promoted = !duplicate && rank > 0 && random() < (rank === 1 ? .35 : .5);
  const surprise = !duplicate && rank > 1 && random() < .25;
  const palette = [{ at: 0, color: duplicate ? tier : 'normal' }];
  if (surprise) {
    palette.push({ at: promoted ? crackAt + .18 : script.rises[0], color: tier });
  } else {
    for (let i = 0; i < script.rises.length; i++) {
      const last = i === rank - 1;
      palette.push({ at: promoted && last ? crackAt + .18 : script.rises[i], color: tiers[i + 1] });
    }
  }

  const colorAt = time => palette.findLast(step => step.at <= time).color;
  const boundaries = [...new Set([...script.camera.map(([at]) => at), ...palette.map(({ at }) => at)])].sort((a, b) => a - b);
  const shots = boundaries.map((at, i) => {
    const [, angle, move] = script.camera.findLast(([start]) => start <= at);
    return { at, until: boundaries[i + 1] ?? duration, angle, move, color: colorAt(at) };
  });

  const cutins = [];
  const other = hero === 'yura' ? 'hibiki' : 'yura';
  function cutin(at, length, kind, minimum, pair) {
    if (at === undefined || tiers.indexOf(colorAt(at)) < minimum) return;
    cutins.push({ at, until: at + length, kind, hero });
    if (pair) cutins.push({ at, until: at + length, kind, hero: other });
  }
  cutin(script.eyes, .7, 'eyes', 1, tier === 'song' && !promoted);
  cutin(script.large, 1, 'large', 2, tier === 'song' && !promoted);

  const blackout = script.blackoutAt ? { at: script.blackoutAt, until: crackAt } : null;
  return { tier, duplicate, colors: palette.map(step => step.color), promoted, beats, shots, cutins,
    blackout, revealAt, duration };
}
