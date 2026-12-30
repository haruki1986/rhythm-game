import { createTapSound } from '../audio/tap-sound.js';
import { getDifficulty } from '../logic/difficulty.js';
import { createQualityGovernor } from '../logic/quality.js';
import { createSession } from '../logic/session.js';
import { createDancer } from '../play/dancer.js';
import { bindInput } from '../play/input.js';
import { createLayout } from '../play/layout.js';
import { createNotesView } from '../play/notes-view.js';
import { stageColor } from './item-art.js';

const GRADES = { great: 'すごい', good: 'いいね', ok: 'おしい', miss: 'みのがし' };
const SOUND_HELP = 'おとが だせません。もういちど タップしてね。音の大きさと、消音スイッチを たしかめてね。';
const tapSounds = new WeakMap();
const formatScore = new Intl.NumberFormat('ja-JP').format;

function autoActions(notes) {
  const actions = [];
  notes.forEach((note, id) => {
    actions.push({ kind: 'press', id, t: note.t, pos: note.lane + 0.5 });
    if (note.type === 'slide') {
      for (let i = 1; i < note.path.length; i++) {
        const from = note.path[i - 1];
        const to = note.path[i];
        const steps = Math.max(1, Math.ceil(Math.abs(to.lane - from.lane) * 2));
        for (let step = 1; step <= steps; step++) {
          const progress = step / steps;
          actions.push({
            kind: 'move', id,
            t: step === steps ? to.t : from.t + (to.t - from.t) * progress,
            pos: from.lane + (to.lane - from.lane) * progress + 0.5,
          });
        }
      }
    }
    actions.push({ kind: 'release', id, t: note.end ?? note.t });
  });
  return actions.sort((a, b) => a.t - b.t);
}

export async function playScreen({ root, engine, song, difficultyId, auto, player }) {
  const difficulty = getDifficulty(difficultyId);
  const chart = song.charts[difficultyId];
  const session = createSession(chart, difficulty);
  const doc = root.ownerDocument;
  const window = doc.defaultView;
  const landscape = window.matchMedia('(orientation: landscape) and (max-height: 600px)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const context = engine.context;
  let tapSound = tapSounds.get(context);
  if (!tapSound) {
    tapSound = createTapSound(context);
    tapSounds.set(context, tapSound);
  }
  tapSound.setVolume(song.tapVolume ?? 0.6);

  root.innerHTML = `
    <section class="play-screen" aria-label="えんそう">
      <div class="stage-lights" aria-hidden="true"></div>
      <canvas class="stage-dancer" aria-hidden="true"></canvas>
      <canvas class="stage-notes" aria-hidden="true"></canvas>
      <div class="stage-input" aria-hidden="true"></div>
      <header class="play-hud">
        <div class="play-track"><p></p><strong class="play-score">0</strong><span> てん</span></div>
        <button type="button" class="pause-button">とめる</button>
        <div class="score-meter" aria-label="てんすうの ゲージ"><div class="score-fill"></div></div>
      </header>
      <div class="play-feedback" aria-hidden="true">
        <strong class="play-grade"></strong><strong class="play-combo" hidden></strong>
      </div>
      <div class="play-count" aria-hidden="true" hidden></div>
      <div class="play-overlay" hidden>
        <section class="pause-panel" role="dialog" aria-modal="true" aria-labelledby="pause-title">
          <h2 id="pause-title">ひとやすみ</h2>
          <button class="primary-button" data-action="resume" type="button">つづける</button>
          <button data-action="retry" type="button">さいしょから</button>
          <button data-action="quit" type="button">やめる</button>
          <p class="pause-help" role="status" hidden></p>
        </section>
      </div>
      <div class="safe-bottom" aria-hidden="true"></div>
    </section>`;

  const stage = root.firstElementChild;
  const find = selector => stage.querySelector(selector);
  const notes = createNotesView(find('.stage-notes'));
  const inputSurface = find('.stage-input');
  const dancer = createDancer(find('.stage-dancer'), player);
  find('.stage-lights').style.setProperty('--stage-color', stageColor(player?.wearing));
  const governor = createQualityGovernor();
  const title = find('.play-track p');
  const scoreText = find('.play-score');
  const meter = find('.score-meter');
  const fill = find('.score-fill');
  const pauseButton = find('.pause-button');
  const gradeText = find('.play-grade');
  const comboText = find('.play-combo');
  const countdown = find('.play-count');
  const overlay = find('.play-overlay');
  const resumeButton = find('[data-action="resume"]');
  const retryButton = find('[data-action="retry"]');
  const quitButton = find('[data-action="quit"]');
  const help = find('.pause-help');
  const safeBottom = find('.safe-bottom');
  title.textContent = song.title;
  const marks = difficulty.gates.map(need => {
    const mark = doc.createElement('span');
    mark.className = 'score-gate';
    mark.style.left = (need / 1000) + '%';
    meter.append(mark);
    return mark;
  });

  const actions = auto ? autoActions(chart.notes) : [];
  const flashes = new Float64Array(chart.lanes).fill(-Infinity);
  const frame = { chart, view: session, now: 0, approach: difficulty.approach, effects: flashes };
  let layout;
  let unbindInput;
  let raf = 0;
  let lastFrame;
  let gradeUntil = -Infinity;
  let countUntil;
  let phase = 'count';
  let actionIndex = 0;
  let shownCount = 0;
  let result;
  let finishAt;

  function resize() {
    if (!stage.clientWidth || !stage.clientHeight) return;
    layout = createLayout({
      width: stage.clientWidth, height: stage.clientHeight, lanes: chart.lanes,
      safeBottom: safeBottom.getBoundingClientRect().height,
    });
    notes.resize(layout);
    if (phase === 'paused') {
      notes.draw(frame);
      dancer.render();
    }
  }

  return new Promise((resolve, reject) => {
    const observer = new window.ResizeObserver(resize);
    const offInterrupted = engine.onInterrupted(pause);

    function cleanup() {
      phase = 'done';
      window.cancelAnimationFrame(raf);
      observer.disconnect();
      doc.removeEventListener('visibilitychange', onVisibility);
      landscape.removeEventListener('change', onOrientation);
      offInterrupted();
      unbindInput?.();
      engine.stop();
      dancer.dispose();
      stage.remove();
    }

    function complete(value) {
      cleanup();
      resolve(value);
    }

    function consume(events, now) {
      for (const event of events) {
        if (event.kind === 'start' || event.kind === 'judge') {
          const note = chart.notes[event.index];
          const newHit = event.kind === 'start' || note.type === 'tap';
          if (newHit && event.grade !== 'miss') {
            flashes[event.lane] = now;
            tapSound.hit(event.grade);
          }
          gradeText.textContent = GRADES[event.grade];
          gradeText.dataset.grade = event.grade;
          gradeText.hidden = false;
          gradeUntil = now + 0.6;
        }
        if (event.kind === 'judge') {
          scoreText.textContent = formatScore(event.score);
          fill.style.transform = `scaleX(${event.score / 100000})`;
          comboText.hidden = event.combo < 10;
          if (!comboText.hidden) comboText.textContent = event.combo + ' コンボ';
        } else if (event.kind === 'gate') {
          marks[event.number - 1].classList.add(event.passed ? 'passed' : 'failed');
        } else if (event.kind === 'clear' || event.kind === 'gameover') {
          const { status, score, counts, maxCombo } = session.view();
          result = {
            status, score, stars: event.stars ?? 0, counts, maxCombo, short: event.short ?? 0,
            gate: event.number ?? null,
          };
          phase = 'ending';
          pauseButton.disabled = true;
          unbindInput?.();
          unbindInput = undefined;
          if (status === 'gameover') {
            dancer.sad();
            engine.stop({ fade: 0.6 });
            finishAt = context.currentTime + 0.6;
          } else {
            dancer.cheer();
          }
          frame.now = now;
        }
      }
    }

    function hitReady(t) {
      return (phase === 'playing' || (phase === 'count' && context.currentTime >= countUntil)) &&
        context.state === 'running' && !doc.hidden && !landscape.matches && t >= 0;
    }

    function startInput() {
      if (auto) return;
      unbindInput = bindInput(inputSurface, {
        layout: { lanePosAt: x => layout.lanePosAt(x) },
        onPress(id, pos, event) {
          const t = engine.eventTime(event);
          if (hitReady(t)) consume(session.press(id, pos, t), engine.time());
        },
        onMove(id, pos, event) {
          const t = engine.eventTime(event);
          if (hitReady(t)) session.move(id, pos, t);
        },
        onRelease(id, event) {
          const t = engine.eventTime(event);
          if (hitReady(t)) consume(session.release(id, t), engine.time());
        },
      });
    }

    function draw(clockFrame) {
      if (phase === 'done' || phase === 'paused') return;
      const now = engine.time();
      if (phase === 'count') {
        const remaining = Math.ceil(countUntil - context.currentTime);
        if (remaining > 0) {
          if (remaining !== shownCount) {
            countdown.textContent = remaining;
            countdown.hidden = false;
            shownCount = remaining;
          }
        } else {
          phase = 'playing';
          countdown.hidden = true;
        }
      }
      if (phase === 'playing' && now >= 0) {
        while (auto && phase === 'playing' && actions[actionIndex]?.t <= now) {
          const { kind, id, pos, t } = actions[actionIndex++];
          if (kind === 'move') session.move(id, pos, t);
          else consume(kind === 'press' ? session.press(id, pos, t) : session.release(id, t), now);
        }
        if (phase === 'playing') consume(session.update(now), now);
      }
      if (phase === 'ending') {
        if (finishAt !== undefined ? context.currentTime >= finishAt : now >= chart.duration) {
          complete(result);
          return;
        }
      } else {
        frame.now = now;
      }
      if (now >= gradeUntil) gradeText.hidden = true;
      notes.draw(frame);
      if (lastFrame !== undefined) dancer.setQuality(governor.frame(clockFrame - lastFrame));
      if (!reducedMotion.matches && phase !== 'ending') {
        dancer.setBeat(Math.max(0, (now - chart.offset) * chart.bpm / 60));
      }
      dancer.render();
      lastFrame = clockFrame;
      raf = window.requestAnimationFrame(draw);
    }

    function pause() {
      if (phase === 'ending') {
        complete(result);
        return;
      }
      if (phase !== 'playing' && phase !== 'count') return;
      engine.pause();
      const pauseTime = engine.time();
      session.suspend(pauseTime);
      unbindInput?.();
      unbindInput = undefined;
      window.cancelAnimationFrame(raf);
      phase = 'paused';
      frame.now = pauseTime;
      flashes.fill(-Infinity);
      countdown.hidden = true;
      gradeText.hidden = true;
      overlay.hidden = false;
      pauseButton.disabled = true;
      resumeButton.focus();
      notes.draw(frame);
    }

    function begin(resuming) {
      countUntil = context.currentTime + 3;
      if (resuming) engine.resume({ leadIn: 3 });
      else engine.play(song.buffer, { leadIn: 3 });
      phase = 'count';
      shownCount = 0;
      gradeUntil = -Infinity;
      overlay.hidden = true;
      pauseButton.disabled = false;
      lastFrame = undefined;
      startInput();
      if (context.state !== 'running' || doc.hidden || landscape.matches) pause();
      else raf = window.requestAnimationFrame(draw);
    }

    function onVisibility() {
      if (doc.hidden) pause();
    }

    function onOrientation() {
      if (landscape.matches) pause();
    }

    resumeButton.addEventListener('click', async () => {
      resumeButton.disabled = true;
      help.hidden = true;
      const unlocked = await engine.unlock();
      if (phase !== 'paused') return;
      resumeButton.disabled = false;
      if (!unlocked) {
        help.textContent = SOUND_HELP;
        help.hidden = false;
        return;
      }
      if (doc.hidden || landscape.matches) return;
      try {
        begin(true);
        pauseButton.focus();
      } catch (error) {
        cleanup();
        reject(error);
      }
    });
    retryButton.addEventListener('click', () => complete({ status: 'retry' }));
    quitButton.addEventListener('click', () => complete({ status: 'quit' }));
    pauseButton.addEventListener('click', pause);
    doc.addEventListener('visibilitychange', onVisibility);
    landscape.addEventListener('change', onOrientation);
    try {
      resize();
      observer.observe(stage);
      begin(false);
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}
