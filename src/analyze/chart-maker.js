import { validateChart } from '../logic/chart.js';
import { DIFFICULTIES } from '../logic/difficulty.js';
import { assignThumbs } from '../logic/thumbs.js';

const RULES = [
  { rate: 1.0, cap: 1.5, gap: 0.42, stride: 4, chord: 0 },
  { rate: 1.5, cap: 2, gap: 0.30, stride: 2, chord: 0.0225 },
  { rate: 2.8, cap: 3.5, gap: 0.15, stride: 1, chord: 0.045 },
  { rate: 3.8, cap: 4.5, gap: 0.11, stride: 1, chord: 0.045 },
  { rate: 4.8, cap: 5.5, gap: 0.085, stride: 1, chord: 0.045 },
];
const DENSITY = [0.75, 1, 1.25];
const EPSILON = 1e-7;
const ADJACENT_LANE_TRAVEL = 0.02;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const byTime = (left, right) => left.t - right.t;
const nextCount = count => Math.ceil(count * 11 / 10);

function makeGrid({ cells }, start, end, tempo) {
  const { times, onset, bass, brightness, loudness, sustain, pitch, pitchConfidence } = cells;
  let peak = 0;
  for (let i = 0; i < times.length; i++) {
    if (times[i] >= start && times[i] < end) peak = Math.max(peak, loudness[i]);
  }
  const silenceThreshold = Math.max(0.00008, peak * 0.009);
  const grid = [];
  let first = 0;
  while (first < times.length - 2 && times[first + 1] < start) first++;
  for (let i = Math.max(0, Math.floor(first * tempo)); i / tempo < times.length - 1; i++) {
    const cell = i / tempo;
    const left = Math.floor(cell);
    const fraction = cell - left;
    const right = left + 1;
    const time = times[left] + fraction * (times[right] - times[left]);
    if (time < start) continue;
    if (time >= end) break;
    const value = values => values[left] + fraction * (values[right] - values[left]);
    const level = value(loudness);
    const step = i % 16;
    const bar = Math.floor(i / 16);
    const accent = value(onset) * (fraction ? 0.58 : 1) + 0.3 * value(bass);
    grid.push({
      i, step, bar, t: time - start, live: level >= silenceThreshold, accent, level,
      brightness: value(brightness), sustain: value(sustain), pitch: value(pitch), certainty: value(pitchConfidence),
    });
  }

  const indexByStep = new Map(grid.map(point => [point.i, point]));
  const sections = new Map();
  for (const point of grid) {
    const section = Math.floor(point.bar / 4);
    if (!sections.has(section)) sections.set(section, []);
    if (point.live) sections.get(section).push(point);
    let repeat = 0;
    for (let bar = section * 4; bar < section * 4 + 4; bar++) {
      if (bar !== point.bar) repeat += indexByStep.get(bar * 16 + point.step)?.accent ?? 0;
    }
    const beatWeight = point.step === 0 ? 1.4 : point.step % 4 === 0 ? 0.9 : point.step % 2 === 0 ? 0.4 : 0;
    point.score = Math.log1p(point.accent) + 0.30 * Math.log1p(repeat / 3) +
      0.65 * Math.sqrt(point.level / (peak || 1)) + beatWeight;
  }

  for (const points of sections.values()) {
    for (const [key, rank] of [['brightness', 'brightnessRank'], ['pitch', 'pitchRank']]) {
      const sorted = points.slice().sort((a, b) => a[key] - b[key]);
      for (let lo = 0; lo < sorted.length;) {
        let hi = lo + 1;
        while (hi < sorted.length && sorted[hi][key] === sorted[lo][key]) hi++;
        const value = (lo + hi) / (2 * sorted.length);
        for (let i = lo; i < hi; i++) sorted[i][rank] = value;
        lo = hi;
      }
    }
  }
  return grid;
}

function available(points, gap, inherited = []) {
  const anchors = inherited.slice().sort(byTime);
  const candidates = [];
  let anchor = 0;
  for (const point of points) {
    while (anchor < anchors.length && anchors[anchor].t <= point.t - gap + EPSILON) anchor++;
    if (anchor < anchors.length && anchors[anchor].t < point.t + gap - EPSILON) continue;
    candidates.push(point);
  }
  return candidates;
}

function fillEvenly(points, gap) {
  const picks = [];
  let last = -Infinity;
  for (const point of points) {
    if (point.t - last < gap - EPSILON) continue;
    picks.push(point);
    last = point.t;
  }
  return picks;
}

function selectSteps(points, gap, amount, inherited) {
  const selected = new Set(inherited);
  const candidates = available(points, gap, inherited);
  const required = amount - selected.size;
  if (required <= 0) return [...selected].sort(byTime);

  const bars = new Map();
  candidates.forEach((point, index) => {
    if (!bars.has(point.bar)) bars.set(point.bar, []);
    bars.get(point.bar).push({ point, index });
  });
  const ranked = [];
  for (const inBar of bars.values()) {
    inBar.sort((a, b) => b.point.score - a.point.score || a.index - b.index);
    inBar.forEach(({ point, index }, i) => ranked.push({ point, index, score: point.score - i * 0.33 }));
  }
  const blocked = new Set();
  for (const { point, index } of ranked.sort((a, b) => b.score - a.score || a.index - b.index)) {
    if (selected.size >= amount) break;
    if (blocked.has(point)) continue;
    selected.add(point);
    for (let i = index - 1; i >= 0 && point.t - candidates[i].t < gap - EPSILON; i--) {
      blocked.add(candidates[i]);
    }
    for (let i = index + 1; i < candidates.length && candidates[i].t - point.t < gap - EPSILON; i++) {
      blocked.add(candidates[i]);
    }
  }
  if (selected.size >= amount) return [...selected].sort(byTime);

  // A tightly spaced chart can require the maximum-cardinality schedule.
  const feasible = fillEvenly(candidates, gap);
  if (feasible.length + inherited.length <= selected.size) return [...selected].sort(byTime);
  const keep = new Set(feasible.sort((a, b) => b.score - a.score || a.i - b.i).slice(0, required));
  return [...inherited, ...keep].sort(byTime);
}

function sustainCandidates(candidates, grid, duration) {
  const byStep = new Map(grid.map(point => [point.i, point]));
  const ornaments = [];
  for (const point of candidates) {
    if (point.t < 1.5) continue;
    const following = [1, 2, 3, 4].map(step => byStep.get(point.i + step));
    if (following.some(next => !next?.live)) continue;
    const final = following[3];
    if (final.t > duration - 2) continue;
    const tail = following.reduce((sum, next) => sum + next.sustain, 0) / 4;
    const rise = Math.max(...following.slice(0, 3).map(next => next.accent));
    const pitchChange = point.certainty > 0.20 && final.certainty > 0.20 ? final.pitch - point.pitch : 0;
    ornaments.push({
      point, end: final.t, pitchChange, tail, interior: following.slice(0, 3),
      score: tail / (1 + 0.22 * rise) * (Math.abs(pitchChange) >= 2 ? 1.7 : 1),
      canHold: rise < Math.max(1.15, point.accent * 0.75) && tail >= point.level * 0.25,
    });
  }
  return ornaments;
}

function rankedByPhrase(items, phraseBars, score) {
  const ranked = items.slice().sort((a, b) => score(b) - score(a) || a.point.i - b.point.i);
  const first = [];
  const rest = [];
  const seen = new Set();
  for (const item of ranked) {
    const phrase = Math.floor(item.point.bar / phraseBars);
    (seen.has(phrase) ? rest : first).push(item);
    seen.add(phrase);
  }
  return first.concat(rest);
}

function openSteps(candidates, reservations) {
  const open = [];
  let reservation = 0;
  for (const point of candidates) {
    while (reservation < reservations.length && point.t >= reservations[reservation].after - EPSILON) reservation++;
    const current = reservations[reservation];
    if (!current || point.t <= current.before + EPSILON) open.push(point);
  }
  return open;
}

function planStarts(candidates, inherited, sustain, rule, difficulty, duration, beat, target) {
  const gap = rule.gap;
  const safeGap = difficulty.thumbGap + ADJACENT_LANE_TRAVEL;
  const chordGoal = rule.chord ? Math.max(1, Math.round(target * rule.chord)) : 0;
  const slideGoal = Math.min(Math.floor(target * 0.25), Math.ceil(duration / (32 * beat)));
  const reservations = [];
  let reservedStarts = 0;
  let chords = 0;

  function reserve(item, type, before, after, minimum, companions = []) {
    const { point } = item;
    const starts = 1 + companions.length;
    if (reservedStarts + starts + chords + (type === 'chord' ? 1 : 0) > target) return false;
    if (reservations.some(existing => point.t > existing.before + EPSILON && point.t < existing.after - EPSILON ||
        existing.point.t > before + EPSILON && existing.point.t < after - EPSILON)) return false;
    const reservation = { ...item, type, before, after, companions };
    let index = reservations.findIndex(existing => existing.point.t > point.t);
    if (index < 0) index = reservations.length;
    reservations.splice(index, 0, reservation);
    const capacity = reservedStarts + starts + fillEvenly(openSteps(candidates, reservations), gap).length;
    if (capacity >= minimum) {
      reservedStarts += starts;
      return true;
    }
    reservations.splice(index, 1);
    return false;
  }

  const normal = difficulty.id === 'normal';
  const maximumStarts = fillEvenly(candidates, gap).length;
  const minimum = Math.min(target - chordGoal, maximumStarts);
  const margin = Math.max(gap, safeGap);
  function reserveSustain(item, type, needed) {
    // Normal leaves the whole interval empty. Harder charts reserve any taps
    // inside together, at spacings one free thumb can play on its own.
    const companions = normal ? [] : fillEvenly(item.interior.filter(point => point.t - item.point.t >= gap - EPSILON), safeGap);
    if (!normal && type === 'hold' && !companions.length) return false;
    return reserve(item, type, item.point.t - margin, item.end + safeGap, needed, companions);
  }

  const holdOptions = rankedByPhrase(sustain.filter(item => item.canHold), 4, candidate => candidate.tail);
  const holdGoal = Math.min(Math.floor(target * 0.25) - slideGoal, Math.round(target * (normal ? 0.05 : 0.07)));
  let holds = 0;
  if (!normal && holdGoal > 0) {
    if (holdOptions.some(item => reserveSustain(item, 'hold', Math.ceil(minimum * 0.96)))) holds++;
  }
  let slides = 0;
  for (const item of rankedByPhrase(sustain, 8, candidate => candidate.score)) {
    if (slides >= slideGoal) break;
    if (reserveSustain(item, 'slide', Math.ceil(minimum * (normal ? 0.92 : 0.96)))) slides++;
  }
  for (const item of holdOptions) {
    if (holds >= holdGoal) break;
    if (reserveSustain(item, 'hold', minimum)) holds++;
  }

  const inheritedSet = new Set(inherited);
  const accent = item => item.point.score + (inheritedSet.has(item.point) ? 0.7 : 0);
  const chordOptions = chordGoal ? rankedByPhrase(candidates.map(point => ({ point })), 1, accent) : [];
  for (const item of chordOptions) {
    if (chords >= chordGoal) break;
    if (reserve(item, 'chord', item.point.t - margin, item.point.t + margin,
      Math.ceil(minimum * 0.96))) chords++;
  }

  const forced = reservations.flatMap(item => [item.point, ...item.companions]);
  const open = openSteps(candidates, reservations);
  const usable = new Set(open);
  const amount = target - chords;
  const shared = inherited.filter(point => usable.has(point));
  if (shared.length > amount - forced.length) {
    shared.sort((a, b) => b.score - a.score || a.i - b.i);
    shared.length = amount - forced.length;
  }
  const anchors = [...forced, ...shared];
  let points = selectSteps(open, gap, amount, anchors);
  if (points.length < amount) {
    const reset = selectSteps(open, gap, amount, forced);
    if (reset.length > points.length) points = reset;
  }

  return { points, roles: new Map(reservations.map(item => [item.point, item])) };
}

function planHands(points, roles, difficulty) {
  const events = [];
  const ready = [-Infinity, -Infinity];
  const counts = [0, 0];
  const safeGap = difficulty.thumbGap + ADJACENT_LANE_TRAVEL;
  let previous = 1;
  let occupied;
  function add(point, hand, type, role) {
    events.push({ point, hand, type, role, underSustain: Boolean(occupied) });
    ready[hand] = (role?.end ?? point.t) + safeGap;
    counts[hand]++;
  }
  for (const point of points) {
    const role = roles.get(point);
    if (occupied && point.t >= occupied.after - EPSILON) occupied = undefined;
    if (role?.type === 'chord') {
      add(point, 0, 'tap');
      add(point, 1, 'tap');
      previous = counts[0] <= counts[1] ? 1 : 0;
      continue;
    }
    let hand = 1 - previous;
    if (counts[hand] > counts[previous] + 2 && point.t >= ready[previous] - EPSILON) hand = previous;
    if (point.t < ready[hand] - EPSILON) hand = 1 - hand;
    if (occupied) hand = 1 - occupied.hand;
    add(point, hand, role?.type ?? 'tap', role);
    if (role) occupied = { hand, after: role.after };
    previous = hand;
  }
  return events;
}

function arrangeLanes(events, { id, lanes }, beat) {
  const notes = [];
  const motifs = new Map();
  const sideLanes = lanes === 3 ? [[0, 1], [2]] : [[0, 1], [lanes - 2, lanes - 1]];
  const phrases = new Map();
  events.forEach((event, i) => {
    const phrase = Math.floor(event.point.i / 32);
    if (!phrases.has(phrase)) phrases.set(phrase, []);
    phrases.get(phrase).push(i);
  });

  let repeated = 0;
  let rightNotes = 0;
  let rightOuter = 0;
  const sideTotals = [0, 0];
  const centerNotes = [0, 0];
  for (const { hand } of events) sideTotals[hand]++;
  const maxRepeat = lanes < 5 ? 3 : 2;
  for (const indices of phrases.values()) {
    const signature = indices.map(index => events[index].point.i % 32).join(',');
    const motif = motifs.get(signature);
    const movement = [];
    indices.forEach((index, position) => {
      const { point, hand, type, role, underSustain } = events[index];
      const { t } = point;
      const next = events[index + 1];
      const previous = notes.at(-1);
      const rank = point.brightnessRank * (1 - point.certainty * 0.55) +
        point.pitchRank * point.certainty * 0.55;
      let preferred = motif?.[position] ?? clamp(Math.floor(rank * lanes), 0, lanes - 1);
      const sharesBeat = next?.point.t === t || previous?.t === t;
      const normalRight = id === 'normal' && hand === 1;
      if (normalRight) {
        rightNotes++;
        // Keep enough unambiguous right-hand notes even when either thumb could reach the middle.
        if (rightOuter < rightNotes * 0.8) preferred = lanes - 1;
      }
      if (type === 'slide' && Math.abs(role.pitchChange) >= 2) {
        preferred = sideLanes[hand][role.pitchChange > 0 ? 0 : 1];
      }
      const reserveRightEdge = hand === 0 && lanes <= 4 && next?.hand === 1 &&
        next.point.t > t && next.point.t - t < beat - EPSILON;
      const choices = sideLanes[hand].slice();
      const isolated = type === 'tap' && lanes > 4 && !underSustain && centerNotes[hand] < Math.floor(sideTotals[hand] * 0.16) &&
        t - (previous?.end ?? previous?.t ?? -Infinity) > 0.32 &&
        (next?.point.t ?? Infinity) - t > 0.32;
      const centerLane = hand === 0 ? 2 : lanes - 3;
      if (isolated) choices.push(centerLane);
      const legal = choices.filter(lane =>
        !(reserveRightEdge && lane === 0) &&
        !(previous && previous.t < t && t - previous.t < beat - EPSILON && Math.abs(lane - previous.lane) === lanes - 1));
      const ordered = legal.filter(lane => lane !== previous?.lane || repeated < maxRepeat);
      const ranked = ordered.length ? ordered : legal;
      ranked.sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred) || a - b);
      const lane = ranked[0];
      if (isolated && lane === centerLane) centerNotes[hand]++;
      let note = { type, t, lane };
      if (type === 'hold') note.end = role.end;
      if (type === 'slide') {
        const [left, right] = sideLanes[hand];
        const target = lane === left ? right : left;
        note = { ...note, end: role.end, path: [{ t, lane }, { t: role.end, lane: target }] };
      }
      if (normalRight && (lane === lanes - 1 || type === 'slide')) rightOuter++;
      repeated = !sharesBeat && lane === previous?.lane ? repeated + 1 : 1;
      movement.push(lane);
      notes.push(note);
    });
    if (!motif && indices.length > 1) motifs.set(signature, movement);
  }
  return notes;
}

export function makeCharts(analysis, { start = 0, end = analysis.duration, tempo = 1, density = 0 } = {}) {
  if (!(start >= 0 && end <= analysis.duration && end > start) ||
      ![0.5, 1, 2].includes(tempo) || ![-1, 0, 1].includes(density)) {
    throw new RangeError('譜面の区間、速さ、または音符の多さが正しくありません');
  }
  const duration = end - start;
  const bpm = analysis.bpm * tempo;
  const beat = 60 / bpm;
  const grid = makeGrid(analysis, start, end, tempo);
  const candidates = RULES.map(rule => grid.filter(point => point.live && point.step % rule.stride === 0));
  const sustains = candidates.map((points, level) => level ? sustainCandidates(points, grid, duration) : []);
  const targets = RULES.map(({ rate, gap, cap, chord }, level) =>
    Math.min(Math.floor(duration * cap), Math.floor(fillEvenly(candidates[level], gap).length / (1 - chord)),
      Math.round(duration * rate * DENSITY[density + 1])));

  // A slower grid or reserved starts can lower capacity. Carry that capacity
  // down through the target counts before selecting a new set of notes.
  for (;;) {
    for (let i = targets.length - 2; i >= 0; i--) {
      targets[i] = Math.min(targets[i], Math.floor(targets[i + 1] * 10 / 11));
    }
    const charts = {};
    let previous = [];
    let previousCount = 0;
    for (let i = 0; i < DIFFICULTIES.length; i++) {
      const difficulty = DIFFICULTIES[i];
      const { id, lanes } = difficulty;
      const { points, roles } = planStarts(candidates[i], previous, sustains[i], RULES[i],
        difficulty, duration, beat, targets[i]);
      const notes = arrangeLanes(planHands(points, roles, difficulty), difficulty, beat);
      const chart = { lanes, duration, bpm, offset: analysis.cells.times[0] - start, notes };
      if (!notes.length || validateChart(chart).length || assignThumbs(chart, difficulty).blockedAt !== -1) {
        throw new RangeError('この区間から5つの有効な譜面を作れません');
      }
      if (notes.length < nextCount(previousCount)) {
        targets[i] = notes.length;
        break;
      }
      charts[id] = chart;
      previous = points;
      previousCount = notes.length;
      if (i === DIFFICULTIES.length - 1) return charts;
    }
  }
}
