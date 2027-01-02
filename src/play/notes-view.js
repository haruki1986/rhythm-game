import { slideLaneAt } from '../logic/chart.js';
import { COLORS, paintKey, paintNote, paintRing, paintSparks, paintTrack } from './note-art.js';

const FLASH_SECONDS = 0.32;
const SPRITE_WIDTH = 66;
const SPRITE_HEIGHT = 46;
const BURST_SIZE = 112;

function sprite(canvas, ratio, width, height, paint, lane) {
  canvas.width = Math.ceil(width * ratio);
  canvas.height = Math.ceil(height * ratio);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, canvas.width / 2, canvas.height / 2);
  paint(ctx, lane);
}

export function createNotesView(canvas) {
  const ctx = canvas.getContext('2d');
  const win = canvas.ownerDocument.defaultView;
  const reducedMotion = win.matchMedia('(prefers-reduced-motion: reduce)');
  const makeCanvas = () => canvas.ownerDocument.createElement('canvas');
  const stage = makeCanvas();
  const art = COLORS.map(() => ({
    note: makeCanvas(), ring: makeCanvas(), sparks: makeCanvas(), key: makeCanvas(),
  }));
  const point = {};
  // These buffers are reused for every visible ribbon, including both edges.
  const ribbonX = [];
  const ribbonY = [];
  const ribbonWidth = [];
  let sampleCount = 0;
  let layout;
  let width;
  let height;
  let size;
  let keyY;
  let keyHeight;
  let firstUnfinished = 0;

  function resize(nextLayout) {
    layout = nextLayout;
    const ratio = Math.min(2, win.devicePixelRatio || 1);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = stage.width = Math.round(width * ratio);
    canvas.height = stage.height = Math.round(height * ratio);
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    const back = stage.getContext('2d');
    back.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    const { lanes, left, laneWidth, judgeY, stageBottom, topY } = layout;
    size = Math.min(1.2, laneWidth * 0.78 / 52);
    keyHeight = Math.min(101, (stageBottom - judgeY) * 0.66);
    keyY = stageBottom - 17 - keyHeight;
    paintTrack(back, layout);

    for (let lane = 0; lane < lanes; lane++) {
      const laneArt = art[lane];
      sprite(laneArt.note, ratio, SPRITE_WIDTH, SPRITE_HEIGHT, paintNote, lane);
      sprite(laneArt.ring, ratio, SPRITE_WIDTH, SPRITE_HEIGHT, paintRing, lane);
      sprite(laneArt.sparks, ratio, BURST_SIZE, BURST_SIZE, paintSparks, lane);

      const x = left + lane * laneWidth;
      back.save();
      back.translate(x, keyY);
      paintKey(back, lane, laneWidth, keyHeight, false);
      back.restore();

      const { key } = laneArt;
      key.width = Math.ceil(laneWidth * ratio);
      key.height = Math.ceil(keyHeight * ratio);
      const keyCtx = key.getContext('2d');
      keyCtx.setTransform(key.width / laneWidth, 0, 0, key.height / keyHeight, 0, 0);
      paintKey(keyCtx, lane, laneWidth, keyHeight, true);

      laneArt.body = ctx.createLinearGradient(0, topY, 0, judgeY);
      laneArt.edge = ctx.createLinearGradient(0, topY, 0, judgeY);
      laneArt.body.addColorStop(0, COLORS[lane] + '00');
      laneArt.body.addColorStop(0.16, COLORS[lane] + '75');
      laneArt.body.addColorStop(1, COLORS[lane] + 'be');
      laneArt.edge.addColorStop(0, COLORS[lane] + '00');
      laneArt.edge.addColorStop(0.2, COLORS[lane] + 'ef');
      laneArt.edge.addColorStop(1, '#fff2ff');
    }
  }

  function ribbonSegment(t0, t1, lane0, lane1, now, approach) {
    // Sample on the same timed, linear chart segments used by the judge.
    const steps = Math.max(1, Math.ceil((t1 - t0) * 40 / approach), Math.ceil(Math.abs(lane1 - lane0) * 8));
    for (let step = sampleCount ? 1 : 0; step <= steps; step++) {
      const fraction = step / steps;
      layout.pointAt(lane0 + (lane1 - lane0) * fraction, t0 + (t1 - t0) * fraction, now, approach, point);
      ribbonX[sampleCount] = point.x;
      ribbonY[sampleCount] = point.y;
      ribbonWidth[sampleCount] = 17 * size * point.scale;
      sampleCount++;
    }
  }

  function drawChevrons() {
    let remaining = 14;
    ctx.beginPath();
    for (let i = 1; i < sampleCount; i++) {
      const dx = ribbonX[i - 1] - ribbonX[i];
      const dy = ribbonY[i - 1] - ribbonY[i];
      const length = Math.hypot(dx, dy);
      for (; remaining < length; remaining += 13 + 0.8 * ribbonWidth[i]) {
        const progress = remaining / length;
        const x = ribbonX[i - 1] - dx * progress;
        const y = ribbonY[i - 1] - dy * progress;
        if (y < layout.topY + 12) continue;
        const arm = ribbonWidth[i] * 0.38;
        const tipX = dx / length * arm;
        const tipY = dy / length * arm;
        ctx.moveTo(x + tipY - tipX * 0.4, y - tipX - tipY * 0.4);
        ctx.lineTo(x + tipX, y + tipY);
        ctx.lineTo(x - tipY - tipX * 0.4, y + tipX - tipY * 0.4);
      }
      remaining -= length;
    }
    ctx.strokeStyle = '#fff3ffdd';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function ribbon(note, first, now, approach) {
    const start = Math.max(first, now - approach * 0.2);
    const end = Math.min(note.end, now + approach);
    if (end <= start) return;
    sampleCount = 0;
    if (note.type === 'slide') {
      let fromTime = start;
      let fromLane = slideLaneAt(note, start);
      for (const goal of note.path) {
        if (goal.t <= start) continue;
        if (goal.t >= end) break;
        ribbonSegment(fromTime, goal.t, fromLane, goal.lane, now, approach);
        fromTime = goal.t;
        fromLane = goal.lane;
      }
      ribbonSegment(fromTime, end, fromLane, slideLaneAt(note, end), now, approach);
    } else {
      ribbonSegment(start, end, note.lane, note.lane, now, approach);
    }

    ctx.beginPath();
    ctx.moveTo(ribbonX[0] - ribbonWidth[0], ribbonY[0]);
    for (let i = 1; i < sampleCount; i++) ctx.lineTo(ribbonX[i] - ribbonWidth[i], ribbonY[i]);
    for (let i = sampleCount - 1; i >= 0; i--) ctx.lineTo(ribbonX[i] + ribbonWidth[i], ribbonY[i]);
    ctx.closePath();
    ctx.fillStyle = art[note.lane].body;
    ctx.fill();
    ctx.strokeStyle = art[note.lane].body;
    ctx.lineWidth = 5;
    ctx.globalAlpha = 0.45;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = art[note.lane].edge;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    if (note.type === 'slide') drawChevrons();
  }

  function stateAt(view, index) {
    return view.notes ? view.notes[index].state : view.noteState(index);
  }

  function draw({ chart, view, now, effectNow, approach, effects, hitStrength, pressed }) {
    if (!layout) return;
    const { left, laneWidth, judgeY, topY } = layout;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(stage, 0, 0, width, height);

    ctx.save();
    ctx.beginPath();
    // Let the head pass the line while its judgment window is still open.
    ctx.rect(left, topY, laneWidth * chart.lanes, judgeY - topY + 28);
    ctx.clip();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    while (firstUnfinished < chart.notes.length && stateAt(view, firstUnfinished) === 'done') firstUnfinished++;

    let visibleEnd = firstUnfinished;
    for (; visibleEnd < chart.notes.length; visibleEnd++) {
      const note = chart.notes[visibleEnd];
      if (note.t > now + approach) break;
      if (note.type === 'tap') continue;
      const state = stateAt(view, visibleEnd);
      if (state === 'done') continue;
      const first = state === 'holding' ? Math.max(note.t, now) : note.t;
      ribbon(note, first, now, approach);
    }

    for (let i = firstUnfinished; i < visibleEnd; i++) {
      const note = chart.notes[i];
      const state = stateAt(view, i);
      if (state === 'done') continue;
      const t = state === 'holding' ? Math.max(note.t, Math.min(now, note.end)) : note.t;
      const lane = state === 'holding' && note.type === 'slide' ? slideLaneAt(note, t) : note.lane;
      layout.pointAt(lane, t, now, approach, point);
      if (point.y > judgeY + 50) continue;
      const w = SPRITE_WIDTH * size * point.scale;
      const h = SPRITE_HEIGHT * size * point.scale;
      ctx.globalAlpha = Math.min(1, Math.max(0, (point.y - topY) / 18));
      ctx.drawImage(art[note.lane].note, point.x - w / 2, point.y - h / 2, w, h);
    }
    ctx.restore();

    for (let lane = 0; lane < chart.lanes; lane++) {
      const age = effectNow - effects[lane];
      const hit = age >= 0 && age < FLASH_SECONDS;
      const fade = hit ? 1 - age / FLASH_SECONDS : 0;
      const strength = hit ? hitStrength[lane] : 0;
      const x = layout.laneX(lane);
      const laneArt = art[lane];
      if (pressed[lane] || hit) {
        ctx.globalAlpha = pressed[lane] ? 1 : Math.min(1, fade * (0.65 + strength));
        ctx.drawImage(laneArt.key, x - laneWidth / 2, keyY, laneWidth, keyHeight);
      }
      if (!hit) continue;
      const expansion = size * (0.83 + strength * 0.3 + (reducedMotion.matches ? 0 : age * 1.6));
      const w = SPRITE_WIDTH * expansion;
      const h = SPRITE_HEIGHT * expansion;
      ctx.globalAlpha = fade * strength;
      ctx.drawImage(laneArt.ring, x - w / 2, judgeY - h / 2, w, h);
      if (!reducedMotion.matches) {
        const burst = BURST_SIZE * expansion;
        ctx.drawImage(laneArt.sparks, x - burst / 2, judgeY - burst / 2, burst, burst);
      }
    }
    ctx.globalAlpha = 1;
  }

  return { resize, draw };
}
