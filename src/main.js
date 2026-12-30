import { createEngine } from './audio/engine.js';
import { calibrateScreen } from './screens/calibrate.js';
import { playScreen } from './screens/play.js';
import { resultScreen } from './screens/result.js';
import { selectScreen } from './screens/select.js';
import { SOUND_ERROR, titleScreen } from './screens/title.js';
import { loadSettings, saveSettings } from './settings.js';

const root = document.querySelector('#app');
const orientation = window.matchMedia('(orientation: landscape) and (max-height: 600px)');
const rotate = document.querySelector('#rotate');
const auto = new URLSearchParams(location.search).get('auto') === '1';
const practiceChart = new URL('./songs/practice/charts.json', import.meta.url);
const practiceAudio = new URL('./songs/practice/song.wav', import.meta.url);
const READ_ERROR = 'きょくを よめませんでした。もういちど ためしてね。';
const engine = createEngine();

let storage;
try {
  storage = window.localStorage;
} catch {
  // Restricted browsers can keep the settings in memory for this visit.
}
const settings = loadSettings(storage);
engine.setOffset(settings.offset);

function onSettings(next) {
  saveSettings(storage, next);
  engine.setOffset(next.offset);
}

function updateOrientation() {
  root.inert = orientation.matches;
  rotate.hidden = !orientation.matches;
}

function showLoading() {
  root.innerHTML = '<section class="page loading-page"><p role="status">きょくを よみこんでいます</p></section>';
}

updateOrientation();
orientation.addEventListener('change', updateOrientation);
document.addEventListener('contextmenu', event => event.preventDefault());
document.addEventListener('gesturestart', event => event.preventDefault(), { passive: false });
document.addEventListener('touchmove', event => {
  if (event.touches.length > 1) event.preventDefault();
}, { passive: false });

async function run() {
  let song;
  let message = '';
  while (!song) {
    await titleScreen({ root, engine, message });
    showLoading();
    try {
      const response = await fetch(practiceChart, { mode: 'same-origin', redirect: 'error' });
      if (!response.ok) throw new Error('Chart unavailable');
      song = await response.json();
    } catch {
      message = READ_ERROR;
    }
  }

  message = '';
  while (true) {
    const choice = await selectScreen({ root, song, settings, onSettings, message });
    message = '';
    if (choice.calibrate) {
      await calibrateScreen({ root, engine, settings, onSettings });
      continue;
    }

    const { difficultyId } = choice;
    let retry;
    do {
      showLoading();
      if (!await engine.unlock()) {
        message = SOUND_ERROR + '。消音スイッチと 音の大きさを たしかめてね。';
        break;
      }
      try {
        song.buffer ??= await engine.load(practiceAudio);
        song.tapVolume = settings.tapVolume;
        const result = await playScreen({ root, engine, song, difficultyId, auto });
        retry = result.status === 'retry';
        if (result.status === 'clear' || result.status === 'gameover') {
          retry = await resultScreen({ root, song, difficultyId, result }) === 'retry';
        }
      } catch {
        engine.stop();
        message = READ_ERROR;
        break;
      }
    } while (retry);
  }
}

run();
