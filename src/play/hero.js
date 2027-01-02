// 主人公の立ち絵。絵が届くまでは何も描かず、WebGLが使えない端末でもゲームは止めない。
import { projectCamera } from './camera.js';
import { dressHero, isDressed } from './dress.js';
import { idlePose } from './moves.js';
import { createPuppet, loadPuppet } from './puppet.js';

const loading = new Map();
const AREAS = {
  full: { x: 512, top: -20, bottom: 1540 },
  bust: { x: 512, top: -40, bottom: 1010 },
};

export function preloadHero(hero) {
  if (!loading.has(hero)) {
    const url = new URL(`../assets/${hero}`, import.meta.url).href;
    const load = loadPuppet(url);
    load.catch(() => loading.delete(hero));
    loading.set(hero, load);
  }
  return loading.get(hero);
}

// 着けた物の絵が読めないときは、はじめの服の絵を出す
let dressed;
function loadArt(hero, wearing = {}) {
  const plain = preloadHero(hero);
  if (!isDressed(wearing)) return plain;
  const key = JSON.stringify([hero, wearing.head, wearing.top, wearing.bottom, wearing.shoes, wearing.accessory]);
  if (dressed?.key !== key) {
    const art = plain.then(base => dressHero(base, hero, wearing)).catch(() => {
      if (dressed?.key === key) dressed = undefined;
      return plain;
    });
    dressed = { key, art };
  }
  return dressed.art;
}

// framing: 'full' は全身、'bust' はひざ上
export function createHero(canvas, { hero = 'hibiki', framing = 'full', mood = 0, wearing, staged = false } = {}) {
  const window = canvas.ownerDocument.defaultView;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let puppet = null;
  let area = AREAS[framing];
  let disposed = false;
  let target = mood;
  let shown = mood;
  let happyUntil = -Infinity;
  let last;
  let low = false;
  let skip = false;
  let raf = 0;

  const ready = loadArt(hero, wearing).then(art => {
    if (disposed) return;
    puppet = createPuppet(canvas, art);
    // ぼうしなどの高さのぶん、上をあける
    area = { ...area, top: Math.min(area.top, art.data.layers.head.box[1] - 30) };
    puppet?.setScale(low ? 0.75 : 1);
    if (!staged) render();
  }).catch(() => { /* 絵が読めなくても、遊ぶことはできる */ });

  // view: 演奏中のカメラ { state, top }。描いたときは、背景の動かし方を返す
  function render(now = window.performance.now(), view) {
    if (!puppet) return;
    if (low && (skip = !skip)) return;
    const goal = target === 0 && now < happyUntil ? 1 : target;
    const step = last === undefined ? 0 : Math.min(0.1, (now - last) / 1000);
    shown += (goal - shown) * Math.min(1, step * 7);
    last = now;
    const time = still.matches ? 0.9 : now / 1000;
    const pose = idlePose(time, still.matches ? goal : shown);
    if (!view) {
      puppet.draw(pose, { area });
      return;
    }
    const size = { width: canvas.clientWidth, height: canvas.clientHeight, top: view.top };
    if (!size.width || size.height <= size.top) return;
    const { area: seen, lens, back } = projectCamera(view.state, size, area);
    pose.yaw = pose.yaw * 0.6 + view.state.turn * 0.7;
    puppet.draw(pose, { area: seen, lens });
    return back;
  }
  function loop(now) {
    render(now);
    raf = window.requestAnimationFrame(loop);
  }

  return {
    ready,
    render,
    // ホームなど、ほかに描き直しのない画面で使う
    start() { if (!raf) raf = window.requestAnimationFrame(loop); },
    setQuality(level) {
      if (low === (level === 'low')) return;
      low = level === 'low';
      skip = false;
      puppet?.setScale(low ? 0.75 : 1);
    },
    happy() { happyUntil = window.performance.now() + 1400; },
    cheer() { target = 1; },
    sad() { target = -1; },
    dispose() {
      disposed = true;
      window.cancelAnimationFrame(raf);
      puppet?.dispose();
      puppet = null;
    },
  };
}
