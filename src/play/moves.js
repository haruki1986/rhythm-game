// 立ち姿の動き：呼吸、まばたき、髪のゆれ、わずかな重心の移動。踊りはしない。
import { REST } from './puppet.js';

function blinkAt(time) {
  const t = time % 3.7;
  return t < 0.16 ? Math.min(1, Math.sin(t / 0.16 * Math.PI) * 2.5) : 0;
}

// mood: 0 = ふつう、1 = よろこぶ、-1 = くやしがる（間の値で なめらかに変わる）
export function idlePose(time, mood = 0) {
  const s = Math.sin(time * 1.7);
  const slow = Math.sin(time * 0.6);
  const joy = Math.max(0, mood);
  const down = Math.max(0, -mood);
  return {
    ...REST, hipX: slow * 7, hipY: 3 + s * 2, hip: slow * 0.012, chest: -slow * 0.022, breath: 0.006 * s,
    head: Math.sin(time * 0.6 - 0.5) * 0.035 + joy * 0.05 - down * 0.04,
    yaw: Math.sin(time * 0.43) * 0.7 * (1 - down), nod: 0.12 * s - joy * 0.3 + down * 1.3,
    sway: Math.sin(time * 1.7 - 1) * 0.55, outL: 0.03 + 0.02 * s, outR: 0.03 + 0.02 * s,
    bendL: 0.05 + 0.02 * s, bendR: 0.05 + 0.02 * s,
    blink: Math.max(blinkAt(time), down > 0.6 ? 1 : 0), smile: joy > 0.5 ? 1 : joy * 2,
  };
}
