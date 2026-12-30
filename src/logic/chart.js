export function slideLaneAt(note, t) {
  const { path } = note;
  if (t <= path[0].t) return path[0].lane;
  for (let index = 1; index < path.length; index++) {
    const from = path[index - 1];
    const to = path[index];
    if (t <= to.t) {
      const progress = (t - from.t) / (to.t - from.t);
      return from.lane + (to.lane - from.lane) * progress;
    }
  }
  return path.at(-1).lane;
}

function occupiedLanes(note) {
  if (note.type !== 'slide') return [{ lane: note.lane, start: note.t, end: note.end ?? note.t }];

  const intervals = [];
  for (let index = 1; index < note.path.length; index++) {
    const from = note.path[index - 1];
    const to = note.path[index];
    const delta = to.lane - from.lane;
    if (delta === 0) {
      intervals.push({ lane: from.lane, start: from.t, end: to.t });
      continue;
    }
    const direction = Math.sign(delta);
    let start = from.t;
    for (let lane = from.lane; lane !== to.lane; lane += direction) {
      const progress = (lane + direction * 0.5 - from.lane) / delta;
      const end = from.t + (to.t - from.t) * progress;
      intervals.push({ lane, start, end });
      start = end;
    }
    intervals.push({ lane: to.lane, start, end: to.t });
  }
  return intervals;
}

function occupiesLane(note, lane, t) {
  return note.type === 'slide' ? Math.floor(slideLaneAt(note, t) + 0.5) === lane : note.lane === lane;
}

export function validateChart(chart) {
  if (!chart || !Array.isArray(chart.notes)) return ['音符の一覧がありません'];
  const { lanes, duration, bpm, offset, notes } = chart;
  const problems = [];
  if (!Number.isInteger(lanes) || lanes < 1) problems.push('レーン数が正しくありません');
  if (!Number.isFinite(duration) || duration <= 0) problems.push('曲の長さが正しくありません');
  if (!Number.isFinite(bpm) || bpm <= 0) problems.push('テンポが正しくありません');
  if (!Number.isFinite(offset)) problems.push('1拍目の時刻が正しくありません');
  if (notes.length === 0) problems.push('音符がありません');

  const validLane = lane => Number.isInteger(lane) && lane >= 0 && lane < lanes;
  const validTime = t => Number.isFinite(t) && t >= 0 && t <= duration;
  const laneIntervals = new Map();
  const fingerEvents = [];
  let previousTime = -Infinity;

  notes.forEach((note, index) => {
    const number = index + 1;
    if (!note || !['tap', 'hold', 'slide'].includes(note.type) || !validTime(note.t) || !validLane(note.lane)) {
      problems.push(`音符${number}の種類、時刻またはレーンが正しくありません`);
      return;
    }
    if (note.t < previousTime) problems.push(`音符${number}の時刻が順番どおりではありません`);
    previousTime = note.t;

    const end = note.type === 'tap' ? note.t : note.end;
    if (note.type !== 'tap' && (!validTime(end) || end <= note.t)) {
      problems.push(`音符${number}の終わりの時刻が正しくありません`);
      return;
    }
    if (note.type === 'slide') {
      const { path } = note;
      if (!Array.isArray(path) || path.length < 2 ||
          path.some((point, i) => !point || !validTime(point.t) || !validLane(point.lane) ||
            (i > 0 && point.t <= path[i - 1].t)) ||
          path[0].t !== note.t || path[0].lane !== note.lane || path.at(-1).t !== end) {
        problems.push(`音符${number}のスライドの道が正しくありません`);
        return;
      }
    }
    for (const { lane, start, end: laneEnd } of occupiedLanes(note)) {
      if (!laneIntervals.has(lane)) laneIntervals.set(lane, []);
      laneIntervals.get(lane).push({ note, index, start, end: laneEnd });
    }
    fingerEvents.push({ t: note.t, change: 1 }, { t: end, change: -1 });
  });

  for (const [lane, intervals] of laneIntervals) {
    intervals.sort((a, b) => a.start - b.start);
    for (let i = 0; i < intervals.length; i++) {
      const a = intervals[i];
      for (let j = i + 1; j < intervals.length && intervals[j].start <= a.end; j++) {
        const b = intervals[j];
        const end = Math.min(a.end, b.end);
        if (a.index !== b.index && (b.start < end ||
            (occupiesLane(a.note, lane, b.start) && occupiesLane(b.note, lane, b.start)))) {
          problems.push(`レーン${lane + 1}で音符${a.index + 1}と${b.index + 1}が重なっています`);
        }
      }
    }
  }

  fingerEvents.sort((a, b) => a.t - b.t || b.change - a.change);
  let fingers = 0;
  for (const { change } of fingerEvents) {
    fingers += change;
    if (fingers > 2) {
      problems.push('同時に3本以上の指が必要です');
      break;
    }
  }
  return problems;
}
