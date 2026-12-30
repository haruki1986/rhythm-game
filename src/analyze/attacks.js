// The second difference emphasizes sharper mid/high attacks over slow bass swells.
const BIN = 0.002;
const BEFORE = 10;
const AFTER = 7;
// The look-ahead window peaks a few milliseconds before an abrupt attack.
const ATTACK_LEAD = 0.006;

export function attackEnvelope(pcm, rate) {
  const samplesPerBin = BIN * rate;
  const count = Math.floor(pcm.length / samplesPerBin);
  const energy = new Float64Array(count + 1);
  let previous = 0;
  let previousDifference = 0;
  let sample = 0;
  for (let bin = 0; bin < count; bin++) {
    const start = sample;
    const end = Math.round((bin + 1) * samplesPerBin);
    let sum = 0;
    for (; sample < end; sample++) {
      const current = pcm[sample] || 0;
      const difference = current - previous;
      const treble = difference - previousDifference;
      sum += treble * treble;
      previousDifference = difference;
      previous = current;
    }
    energy[bin + 1] = energy[bin] + sum / (end - start);
  }
  const floor = Math.max(1e-11, energy[count] / Math.max(1, count) * 0.00015);
  const strength = new Float32Array(count);
  for (let bin = BEFORE; bin + AFTER <= count; bin++) {
    const past = (energy[bin] - energy[bin - BEFORE]) / BEFORE;
    const future = (energy[bin + AFTER] - energy[bin]) / AFTER;
    strength[bin] = Math.log((future + floor) / (past + floor));
  }
  return strength;
}

export function fitAttackPhase(attacks, beat, anchor, start, end, earlier, later) {
  const half = beat / 2;
  const before = Math.floor(earlier / BIN);
  const after = Math.floor(later / BIN);
  const profile = new Float64Array(before + after + 1);
  const first = Math.ceil((Math.max(start, (BEFORE + before) * BIN + ATTACK_LEAD) - anchor) / half);
  const last = Math.floor((Math.min(end, (attacks.length - AFTER - after - 2) * BIN + ATTACK_LEAD) - anchor) / half);
  const count = last - first + 1;
  if (count < 8) return null;
  for (let pulse = first; pulse <= last; pulse++) {
    const bin = (anchor + half * pulse - ATTACK_LEAD) / BIN - before;
    const index = Math.floor(bin);
    const mix = bin - index;
    for (let j = 0; j < profile.length; j++) {
      profile[j] += attacks[index + j] * (1 - mix) + attacks[index + j + 1] * mix;
    }
  }

  let best = before;
  for (let j = 0; j < profile.length; j++) {
    if (profile[j] > profile[best]) best = j;
  }
  const strength = profile[best] / count;
  const separation = strength - (profile[0] + profile.at(-1)) / (2 * count);
  const shoulder = Math.round(0.012 / BIN);
  const left = profile[best - shoulder];
  const right = profile[best + shoulder];
  // A smooth periodic swell can have a strong phase without a sharp attack.
  const flank = left === undefined ? right : right === undefined ? left : (left + right) / 2;
  const sharpness = strength - flank / count;
  const gain = strength - profile[before] / count;
  if (strength < 0.14 || separation < 0.07 || !(sharpness >= 0.045)) return null;
  return { time: anchor + (best - before) * BIN, strength, gain };
}

export function peakAttack(attacks, time, radius) {
  const first = Math.max(0, Math.ceil((time - radius - ATTACK_LEAD) / BIN));
  const last = Math.min(attacks.length - 1, Math.floor((time + radius - ATTACK_LEAD) / BIN));
  let peak = 0;
  for (let bin = first; bin <= last; bin++) peak = Math.max(peak, attacks[bin]);
  return peak;
}
