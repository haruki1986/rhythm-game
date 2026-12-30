import { estimateOffset } from '../logic/calibration.js';
import { SOUND_ERROR } from './title.js';

const INTERVAL = 60 / 100;
const BEAT_COUNT = 16;
const WARMUP = 4;
const LEAD_IN = 0.6;
const MEASURE_END = (BEAT_COUNT - 0.5) * INTERVAL;
const BEATS = Array.from({ length: BEAT_COUNT - WARMUP }, (_, i) => (i + WARMUP) * INTERVAL);

function clickTrack(context) {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.ceil(rate * (MEASURE_END + 0.05)), rate);
  const data = buffer.getChannelData(0);
  const clickLength = Math.floor(rate * 0.055);
  for (let beat = 0; beat < BEAT_COUNT; beat++) {
    const start = Math.round(rate * beat * INTERVAL);
    for (let i = 0; i < clickLength; i++) {
      const t = i / rate;
      const envelope = Math.min(1, t / 0.002) * Math.exp(-95 * t) * (1 - i / clickLength);
      data[start + i] = 0.4 * envelope * Math.sin(2 * Math.PI * 1050 * t);
    }
  }
  return buffer;
}

export function calibrateScreen({ root, engine, settings, onSettings }) {
  root.innerHTML = `
    <section class="page calibrate-page">
      <header class="page-heading"><h1>おとの ずれを なおす</h1></header>
      <p>音に 合わせて たたこう。はじめの 4 回は れんしゅうだよ。</p>
      <div class="beat-bank" aria-hidden="true"></div>
      <button class="calibration-pad primary-button" type="button">音を ならす</button>
      <p class="calibration-message" role="status"></p>
      <div class="offset-controls">
        <button type="button" data-step="-10" aria-label="10ミリびょう へらす">−10</button>
        <output aria-live="polite"></output>
        <button type="button" data-step="10" aria-label="10ミリびょう ふやす">＋10</button>
      </div>
      <div class="calibration-actions">
        <button type="button" data-reset>もとに もどす</button>
        <button type="button" data-back>もどる</button>
      </div>
      <p class="calibration-tip">Bluetoothイヤホンを かえたら、もういちど なおしてね。</p>
    </section>`;

  const doc = root.ownerDocument;
  const window = doc.defaultView;
  const landscape = window.matchMedia('(orientation: landscape) and (max-height: 600px)');
  const pad = root.querySelector('.calibration-pad');
  const bank = root.querySelector('.beat-bank');
  const message = root.querySelector('.calibration-message');
  const output = root.querySelector('output');
  const stepButtons = root.querySelectorAll('[data-step]');
  const reset = root.querySelector('[data-reset]');
  const back = root.querySelector('[data-back]');
  const dots = Array.from({ length: BEAT_COUNT }, () => bank.appendChild(doc.createElement('i')));
  const taps = new Map();
  let raf;
  let shownBeat = -1;
  let phase = 'idle';

  function showOffset() {
    const ms = Math.round(settings.offset * 1000);
    output.textContent = (ms > 0 ? '+' : '') + ms + ' ms';
  }

  function setOffset(offset) {
    settings.offset = offset;
    onSettings(settings);
    showOffset();
  }

  function finishMeasurement(text) {
    window.cancelAnimationFrame(raf);
    engine.stop();
    engine.setOffset(settings.offset);
    phase = 'idle';
    pad.textContent = 'もういちど はかる';
    for (const button of stepButtons) button.disabled = false;
    reset.disabled = false;
    message.textContent = text;
  }

  function frame() {
    const now = engine.time();
    if (now >= MEASURE_END) {
      const result = estimateOffset([...taps.values()], BEATS);
      if (result.ok) {
        // Persist the measured value before restoring the engine's normal offset.
        settings.offset = result.offset;
        finishMeasurement('なおしたよ');
        onSettings(settings);
        showOffset();
      } else {
        finishMeasurement(result.reason === 'few'
          ? 'たたいた 回数が たりないよ。もういちど はかろう。'
          : 'たたく はやさが そろわなかったよ。もういちど はかろう。');
      }
      return;
    }
    const beat = Math.floor(now / INTERVAL);
    if (beat >= 0 && beat !== shownBeat) {
      dots[shownBeat]?.classList.remove('current');
      dots[beat].classList.add('played', 'current');
      shownBeat = beat;
      if (beat === 0) message.textContent = 'れんしゅう';
      if (beat === WARMUP) message.textContent = 'ここから はかるよ';
    }
    raf = window.requestAnimationFrame(frame);
  }

  function tap(event) {
    const t = engine.eventTime(event);
    const beat = Math.round(t / INTERVAL);
    if (beat >= WARMUP && beat < BEAT_COUNT && !taps.has(beat)) taps.set(beat, t);
  }

  async function start() {
    phase = 'unlocking';
    pad.disabled = true;
    const ready = await engine.unlock();
    if (phase !== 'unlocking') return;
    pad.disabled = false;
    if (!ready || doc.hidden || landscape.matches) {
      phase = 'idle';
      if (!ready) message.textContent = SOUND_ERROR + '。消音スイッチと 音の大きさを たしかめてね。';
      return;
    }
    try {
      const buffer = clickTrack(engine.context);
      engine.setOffset(0);
      engine.play(buffer, { leadIn: LEAD_IN });
    } catch {
      finishMeasurement(SOUND_ERROR + '。');
      return;
    }
    phase = 'measuring';
    taps.clear();
    shownBeat = -1;
    for (const dot of dots) dot.classList.remove('current', 'played');
    for (const button of stepButtons) button.disabled = true;
    reset.disabled = true;
    pad.textContent = '音に 合わせて タップ';
    message.textContent = '音が なるよ';
    raf = window.requestAnimationFrame(frame);
  }

  function interrupt() {
    if (phase === 'measuring') finishMeasurement('とまったよ。もういちど はかろう。');
  }

  function onVisibility() {
    if (doc.hidden) interrupt();
  }

  function onOrientation() {
    if (landscape.matches) interrupt();
  }

  showOffset();
  const offInterrupted = engine.onInterrupted(interrupt);
  doc.addEventListener('visibilitychange', onVisibility);
  landscape.addEventListener('change', onOrientation);
  pad.addEventListener('pointerdown', event => {
    if (phase === 'measuring' && event.button === 0) tap(event);
  });
  pad.addEventListener('click', event => {
    if (phase === 'idle') start();
    else if (phase === 'measuring' && event.detail === 0) tap(event);
  });
  for (const button of stepButtons) {
    button.addEventListener('click', () => {
      const ms = Math.round(settings.offset * 1000) + Number(button.dataset.step);
      setOffset(Math.max(-400, Math.min(400, ms)) / 1000);
    });
  }
  reset.addEventListener('click', () => {
    setOffset(0);
    message.textContent = 'もとに もどしたよ';
  });

  return new Promise(resolve => {
    back.addEventListener('click', () => {
      if (phase === 'measuring') finishMeasurement('');
      engine.setOffset(settings.offset);
      phase = 'closed';
      offInterrupted();
      doc.removeEventListener('visibilitychange', onVisibility);
      landscape.removeEventListener('change', onOrientation);
      resolve();
    });
  });
}
