import { slideLaneAt } from './chart.js';
import { judge } from './difficulty.js';
import { gateIndexes, scoreOf, starsOf } from './score.js';

const HOLD_GRACE = 0.15;
const TIME_EPSILON = 1e-9;

// Between input events the finger stays at its last reported position. Find
// threshold crossings along each straight piece so a late frame sees them too.
function trackSlide(note, slide, t) {
  const until = Math.min(t, note.end);
  if (slide.failedAt !== null || until <= slide.t) return;
  const stops = note.path.filter(point => point.t > slide.t && point.t < until).map(point => point.t);
  stops.push(until);

  for (const stop of stops) {
    const from = slide.t;
    const start = slideLaneAt(note, from) + 0.5 - slide.position;
    const end = slideLaneAt(note, stop) + 0.5 - slide.position;
    const cuts = [0, 1];
    for (const edge of [-1, 1]) {
      const crossing = (edge - start) / (end - start);
      if (crossing > 0 && crossing < 1) cuts.push(crossing);
    }
    cuts.sort((a, b) => a - b);
    for (let i = 1; i < cuts.length; i++) {
      const middle = (cuts[i - 1] + cuts[i]) / 2;
      if (Math.abs(start + (end - start) * middle) <= 1) {
        slide.outsideSince = null;
        continue;
      }
      slide.outsideSince ??= from + (stop - from) * cuts[i - 1];
      const deadline = slide.outsideSince + HOLD_GRACE;
      if (from + (stop - from) * cuts[i] + TIME_EPSILON >= deadline) {
        slide.failedAt = deadline;
        return;
      }
    }
    slide.t = stop;
  }
}

export function createSession(chart, difficulty) {
  const { notes } = chart;
  const progress = notes.map(() => ({ state: 'waiting', grade: null, slide: null }));
  const pointers = new Map();
  const gates = gateIndexes(notes.length);
  const counts = { great: 0, good: 0, ok: 0, miss: 0 };
  let status = 'playing';
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let prefix = 0;
  let gate = 0;

  function finish(index, grade, events) {
    Object.assign(progress[index], { state: 'done', grade, slide: null });
    counts[grade]++;
    score = scoreOf(counts, notes.length);
    combo = grade === 'miss' ? 0 : combo + 1;
    maxCombo = Math.max(maxCombo, combo);
    events.push({ kind: 'judge', index, grade, lane: notes[index].lane, combo, score });

    while (progress[prefix]?.state === 'done') prefix++;
    while (gate < gates.length && prefix >= gates[gate]) {
      const need = difficulty.gates[gate];
      const passed = score >= need;
      gate++;
      events.push({ kind: 'gate', number: gate, passed, need, score });
      if (!passed) {
        status = 'gameover';
        events.push({ kind: 'gameover', number: gate, short: need - score });
        return;
      }
    }
    if (gate === gates.length) {
      status = 'clear';
      events.push({ kind: 'clear', stars: starsOf(difficulty, score), score });
    }
  }

  function update(t) {
    if (status !== 'playing') return [];
    const due = [];
    progress.forEach(({ state, grade, slide }, index) => {
      const note = notes[index];
      if (state === 'waiting') {
        const deadline = note.t + difficulty.windows.ok / 1000;
        if (t > deadline + TIME_EPSILON) due.push({ t: deadline, index, grade: 'miss' });
      } else if (state === 'holding') {
        if (slide) trackSlide(note, slide, t);
        if (slide?.failedAt != null && t + TIME_EPSILON >= slide.failedAt) {
          due.push({ t: slide.failedAt, index, grade: 'ok' });
        }
        else if (t >= note.end) due.push({ t: note.end, index, grade });
      }
    });
    due.sort((a, b) => a.t - b.t || a.index - b.index);
    const events = [];
    for (const { index, grade } of due) {
      finish(index, grade, events);
      if (status !== 'playing') break;
    }
    return events;
  }

  function press(pointerId, lanePos, t) {
    if (status !== 'playing' || t < 0 || pointers.has(pointerId) ||
        !Number.isFinite(lanePos) || lanePos < 0 || lanePos >= chart.lanes) return [];
    pointers.set(pointerId, null);
    // Expire missed notes first so they cannot swallow a tap meant for the next one.
    const events = update(t);
    if (status !== 'playing') return events;
    const lane = Math.floor(lanePos);
    const index = notes.findIndex((note, i) => note.lane === lane && progress[i].state === 'waiting');
    if (index === -1) return events;
    const note = notes[index];
    const deltaMs = Math.round((t - note.t) * 1e9) / 1e6;
    const grade = judge(difficulty, deltaMs);
    if (grade === null) return events;

    if (note.type === 'tap') {
      finish(index, grade, events);
    } else {
      pointers.set(pointerId, index);
      const slide = note.type === 'slide' ? { t, position: lanePos, outsideSince: null, failedAt: null } : null;
      Object.assign(progress[index], { state: 'holding', grade, slide });
      events.push({ kind: 'start', index, grade, lane });
      if (t >= note.end) finish(index, grade, events);
    }
    return events;
  }

  function move(pointerId, lanePos, t) {
    const index = pointers.get(pointerId);
    if (status !== 'playing' || index == null || !Number.isFinite(lanePos)) return;
    const slide = progress[index].slide;
    if (!slide) return;
    const note = notes[index];
    trackSlide(note, slide, t);
    slide.position = lanePos;
    if (Math.abs(slideLaneAt(note, slide.t) + 0.5 - lanePos) <= 1) slide.outsideSince = null;
  }

  function release(pointerId, t) {
    if (status !== 'playing') return [];
    const index = pointers.get(pointerId);
    pointers.delete(pointerId);
    if (index == null || progress[index].state !== 'holding') return [];
    const events = update(t);
    if (status === 'playing' && progress[index].state === 'holding') {
      const grade = t + HOLD_GRACE + TIME_EPSILON >= notes[index].end ? progress[index].grade : 'ok';
      finish(index, grade, events);
    }
    return events;
  }

  function suspend(t) {
    if (status !== 'playing') return;
    pointers.clear();
    // Detached holds still finish at their chart end, including after a seek back for the count-in.
    for (const note of progress) note.slide = null;
  }

  function view() {
    return {
      score, combo, maxCombo, counts: { ...counts }, status,
      notes: progress.map(({ state, grade }) => ({ state, grade })),
    };
  }

  const noteState = index => progress[index].state;
  return { press, move, release, suspend, update, view, noteState };
}
