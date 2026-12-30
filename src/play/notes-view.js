import { slideLaneAt } from '../logic/chart.js';

const COLORS = ['#46f4ff', '#ffd16a', '#ff76d3', '#bbf878', '#bd9aff', '#ffa565'];
const FLASH_SECONDS = 0.24;
const ICON_BOX = 36;

function shape(ctx, lane) {
  ctx.beginPath();
  switch (lane) {
    case 0:
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      break;
    case 1:
      for (let i = 0; i < 10; i++) {
        const angle = i * Math.PI / 5 - Math.PI / 2;
        const radius = i % 2 ? 7 : 15;
        ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      }
      break;
    case 2:
      ctx.moveTo(0, 13);
      ctx.bezierCurveTo(-31, -8, -5, -20, 0, -6);
      ctx.bezierCurveTo(5, -20, 31, -8, 0, 13);
      break;
    case 3:
      ctx.moveTo(0, -14);
      ctx.lineTo(15, 0);
      ctx.lineTo(0, 14);
      ctx.lineTo(-15, 0);
      break;
    case 4:
      ctx.moveTo(0, -14);
      ctx.lineTo(15, 12);
      ctx.lineTo(-15, 12);
      break;
    case 5:
      ctx.rect(-11, -11, 22, 22);
      break;
  }
  ctx.closePath();
}

function paintNote(ctx, lane, key) {
  shape(ctx, lane);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#0a0a23';
  ctx.stroke();
  ctx.fillStyle = key ? '#171331' : COLORS[lane];
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = key ? COLORS[lane] : '#fff9ff';
  ctx.stroke();
}

export function createNotesView(canvas) {
  const ctx = canvas.getContext('2d');
  const reducedMotion = canvas.ownerDocument.defaultView.matchMedia('(prefers-reduced-motion: reduce)');
  const makeCanvas = () => canvas.ownerDocument.createElement('canvas');
  const stage = makeCanvas();
  const sprites = COLORS.map(() => makeCanvas());
  const flashes = COLORS.map(() => makeCanvas());
  let layout;
  let width;
  let height;
  let markerSize;

  function resize(nextLayout) {
    layout = nextLayout;
    const ratio = Math.min(2, globalThis.devicePixelRatio || 1);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = stage.width = Math.round(width * ratio);
    canvas.height = stage.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const art = stage.getContext('2d');
    art.setTransform(ratio, 0, 0, ratio, 0, 0);
    const { left, laneWidth, judgeY, stageBottom } = layout;
    const lanes = Math.round(Math.min(width, 560) / laneWidth);
    const trackWidth = lanes * laneWidth;
    markerSize = Math.min(60, laneWidth * 0.8);

    const shade = art.createLinearGradient(0, 0, 0, stageBottom);
    // Clear behind the dancer, dark near the judge line where timing is read.
    shade.addColorStop(0, '#0b0d2748');
    shade.addColorStop(0.55, '#0d0c2966');
    shade.addColorStop(0.76, '#100c2ae0');
    shade.addColorStop(1, '#110e30');
    art.fillStyle = shade;
    art.fillRect(left, 0, trackWidth, stageBottom);

    for (let lane = 0; lane < lanes; lane++) {
      const color = COLORS[lane];
      const x = left + lane * laneWidth;
      art.fillStyle = lane % 2 ? '#a486ff12' : '#090e2e24';
      art.fillRect(x, 0, laneWidth, stageBottom);
      art.fillStyle = '#b0a0f242';
      art.fillRect(x, 0, 1, stageBottom);
      art.fillStyle = color;
      art.fillRect(x + 8, stageBottom - 4, laneWidth - 16, 2);
      art.save();
      art.translate(layout.laneX(lane), judgeY + (stageBottom - judgeY) * 0.46);
      art.scale(markerSize / ICON_BOX, markerSize / ICON_BOX);
      paintNote(art, lane, true);
      art.restore();

      const icon = sprites[lane];
      const iconPixels = Math.ceil(markerSize * ratio);
      const iconScale = iconPixels / ICON_BOX;
      icon.width = icon.height = iconPixels;
      const iconCtx = icon.getContext('2d');
      iconCtx.setTransform(iconScale, 0, 0, iconScale, iconPixels / 2, iconPixels / 2);
      paintNote(iconCtx, lane, false);

      const flash = flashes[lane];
      flash.width = Math.ceil(laneWidth * ratio);
      flash.height = Math.ceil(120 * ratio);
      const glow = flash.getContext('2d');
      glow.scale(ratio, ratio);
      const beam = glow.createLinearGradient(0, 0, 0, 120);
      beam.addColorStop(0, color + '00');
      beam.addColorStop(0.64, color + '28');
      beam.addColorStop(0.84, color + 'c8');
      beam.addColorStop(1, color + '00');
      glow.fillStyle = beam;
      glow.fillRect(1, 0, laneWidth - 2, 120);
      glow.fillStyle = '#fff8ff';
      glow.fillRect(2, 100, laneWidth - 4, 3);
    }
    art.fillStyle = '#b0a0f242';
    art.fillRect(left + trackWidth - 1, 0, 1, stageBottom);
    const halo = art.createLinearGradient(0, judgeY - 12, 0, judgeY + 12);
    halo.addColorStop(0, '#57dcff00');
    halo.addColorStop(0.5, '#94ddff80');
    halo.addColorStop(1, '#ca81ff00');
    art.fillStyle = halo;
    art.fillRect(left, judgeY - 12, trackWidth, 24);
    art.fillStyle = '#f1efff';
    art.fillRect(left, judgeY - 1, trackWidth, 2);
  }

  function ribbon(note, holding, now, approach) {
    const first = holding ? Math.max(note.t, Math.min(now, note.end)) : note.t;
    const isSlide = note.type === 'slide';
    const startLane = isSlide ? slideLaneAt(note, first) : note.lane;
    ctx.beginPath();
    ctx.moveTo(layout.laneX(startLane), layout.yAt(first, now, approach));
    if (isSlide) {
      for (const point of note.path) {
        if (point.t > first) ctx.lineTo(layout.laneX(point.lane), layout.yAt(point.t, now, approach));
      }
    } else {
      ctx.lineTo(layout.laneX(note.lane), layout.yAt(note.end, now, approach));
    }
    ctx.strokeStyle = COLORS[note.lane] + '75';
    ctx.lineWidth = markerSize * 0.48;
    ctx.stroke();
    ctx.strokeStyle = COLORS[note.lane] + 'b8';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function draw({ chart, view, now, approach, effects }) {
    if (!layout) return;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(stage, 0, 0, width, height);
    if (!reducedMotion.matches) {
      for (let lane = 0; lane < chart.lanes; lane++) {
        const age = now - effects[lane];
        if (age < 0 || age >= FLASH_SECONDS) continue;
        ctx.globalAlpha = 1 - age / FLASH_SECONDS;
        ctx.drawImage(flashes[lane], layout.left + lane * layout.laneWidth,
          layout.judgeY - 100, layout.laneWidth, 120);
      }
    }
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.beginPath();
    ctx.rect(layout.left, 0, layout.laneWidth * chart.lanes, layout.judgeY + 28);
    ctx.clip();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < chart.notes.length; i++) {
      const note = chart.notes[i];
      if (note.t > now + approach + 0.12) break;
      if (note.type === 'tap') continue;
      const state = view.notes ? view.notes[i].state : view.noteState(i);
      if (state !== 'done') ribbon(note, state === 'holding', now, approach);
    }
    for (let i = 0; i < chart.notes.length; i++) {
      const note = chart.notes[i];
      if (note.t > now + approach + 0.12) break;
      const state = view.notes ? view.notes[i].state : view.noteState(i);
      if (state === 'done') continue;
      const t = state === 'holding' ? Math.max(note.t, Math.min(now, note.end)) : note.t;
      const lane = state === 'holding' && note.type === 'slide' ? slideLaneAt(note, t) : note.lane;
      const y = layout.yAt(t, now, approach);
      if (y < -markerSize / 2 || y > layout.judgeY + 28 + markerSize / 2) continue;
      ctx.drawImage(sprites[note.lane], layout.laneX(lane) - markerSize / 2,
        y - markerSize / 2, markerSize, markerSize);
    }
    ctx.restore();
  }

  return { resize, draw };
}
