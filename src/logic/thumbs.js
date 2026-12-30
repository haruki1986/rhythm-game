import { slideLaneAt } from './chart.js';

const LANE_TRAVEL = 0.02;
const RESTING = 0.3;
const EDGE = 1e-6;

const endOf = note => note.end ?? note.t;
const lastLane = note => note.path?.at(-1).lane ?? note.lane;
const laneAt = (note, t) => note.type === 'slide' ? slideLaneAt(note, t) : note.lane;

// Two thumbs side by side need a free lane between them when the lanes are narrow.
const spacing = lanes => lanes >= 5 ? 2 : 1;

function inReach(note, hand, lanes) {
  const points = note.path ?? [note];
  return points.every(({ lane }) => hand === 0 ? lane <= Math.floor(lanes / 2) : lane >= Math.floor((lanes - 1) / 2));
}

function handsStayApart(own, other, hand, lanes) {
  const from = Math.max(own.t, other.t);
  const to = Math.min(endOf(own), endOf(other));
  if (to < from - EDGE) {
    // The other thumb still rests near its last note, so the hands must not cross.
    if (own.t - endOf(other) > RESTING) return true;
    const gap = own.lane - lastLane(other);
    return (hand === 0 ? -gap : gap) >= 1;
  }
  const times = [from, to];
  for (const note of [own, other]) {
    for (const { t } of note.path ?? []) if (t > from && t < to) times.push(t);
  }
  return times.every(t => {
    const gap = laneAt(own, t) - laneAt(other, t);
    return (hand === 0 ? -gap : gap) >= spacing(lanes) - EDGE;
  });
}

function canFollow(note, previous, thumbGap) {
  return note.t - endOf(previous) >= thumbGap + LANE_TRAVEL * Math.abs(note.lane - lastLane(previous)) - EDGE;
}

/**
 * Finds a way to play the chart with a left (0) and a right (1) thumb that never cross.
 * Returns { hands, blockedAt }: blockedAt is the index of the first impossible note, or -1.
 */
export function assignThumbs({ lanes, notes }, { thumbGap }) {
  let states = [{ last: [-1, -1], hand: -1, before: null }];
  for (let index = 0; index < notes.length; index++) {
    const note = notes[index];
    const next = new Map();
    for (const state of states) {
      for (const hand of [0, 1]) {
        const own = state.last[hand];
        const other = state.last[1 - hand];
        if (!inReach(note, hand, lanes)) continue;
        if (own >= 0 && !canFollow(note, notes[own], thumbGap)) continue;
        if (other >= 0 && !handsStayApart(note, notes[other], hand, lanes)) continue;
        const last = hand === 0 ? [index, other] : [other, index];
        const key = last.join();
        if (!next.has(key)) next.set(key, { last, hand, before: state });
      }
    }
    if (next.size === 0) return { hands: null, blockedAt: index };
    states = [...next.values()];
  }
  const hands = [];
  for (let state = states[0]; state.before; state = state.before) hands.push(state.hand);
  return { hands: hands.reverse(), blockedAt: -1 };
}
