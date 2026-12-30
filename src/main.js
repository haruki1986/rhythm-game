import { createEngine } from './audio/engine.js';
import { prepareSong } from './library/audio.js';
import { openStore } from './library/store.js';
import { calibrateScreen } from './screens/calibrate.js';
import { editSongScreen } from './screens/edit-song.js';
import { packExportScreen, parentGate, parentScreen } from './screens/parent.js';
import { playScreen } from './screens/play.js';
import { resultScreen } from './screens/result.js';
import { selectScreen } from './screens/select.js';
import { reasonText } from './screens/song-details.js';
import { songListScreen } from './screens/songs.js';
import { SOUND_ERROR, titleScreen } from './screens/title.js';
import { loadSettings, saveSettings } from './settings.js';

const root = document.querySelector('#app');
const orientation = window.matchMedia('(orientation: landscape) and (max-height: 600px)');
const rotate = document.querySelector('#rotate');
const auto = new URLSearchParams(location.search).get('auto') === '1';
const practiceChart = new URL('./songs/practice/charts.json', import.meta.url);
const practiceAudio = new URL('./songs/practice/song.wav', import.meta.url);
const practice = { title: 'れんしゅうきょく', duration: 40 };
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
document.addEventListener('contextmenu', event => {
  if (!event.target.closest?.('.text-input')) event.preventDefault();
});
document.addEventListener('gesturestart', event => event.preventDefault(), { passive: false });
document.addEventListener('touchmove', event => {
  if (event.touches.length > 1) event.preventDefault();
}, { passive: false });

async function getSongs() {
  const store = await openStore();
  return store.list();
}

async function loadSong(selection) {
  if (selection === practice) {
    const response = await fetch(practiceChart, { mode: 'same-origin', redirect: 'error' });
    if (!response.ok) throw new Error('Chart unavailable');
    const song = await response.json();
    return { ...song, buffer: await engine.load(practiceAudio) };
  }
  const store = await openStore();
  const song = await store.get(selection.id);
  const blob = await store.file(selection.id);
  if (!song || !blob) throw new Error('Song unavailable');
  return prepareSong({ context: engine.context, song, blob });
}

async function chooseDifficulty(selection) {
  let message = '';
  while (true) {
    const { difficultyId, ready } = await selectScreen({
      root, song: selection, settings, onSettings, unlock: engine.unlock, message,
    });
    if (!difficultyId) return;
    showLoading();
    if (!await ready) {
      message = SOUND_ERROR + '。消音スイッチと 音の大きさを たしかめてね。';
      continue;
    }
    try {
      const song = await loadSong(selection);
      song.tapVolume = settings.tapVolume;
      while (true) {
        const result = await playScreen({ root, engine, song, difficultyId, auto });
        if (result.status === 'retry') continue;
        if (result.status === 'clear' || result.status === 'gameover') {
          if (await resultScreen({ root, song, difficultyId, result }) === 'retry') continue;
        }
        return;
      }
    } catch {
      message = READ_ERROR;
    } finally {
      engine.stop();
    }
  }
}

async function manageSongs(store) {
  let message = '';
  while (true) {
    const selected = await songListScreen({ root, songs: await store.list(), manage: true, message });
    if (selected === 'back') return;
    message = '';
    try {
      const chartTools = await import('./analyze/index.js');
      let action;
      do {
        const result = await editStoredSong(store, selected.id, chartTools);
        action = result.action;
        if (action === 'trial') await chooseDifficulty({ id: selected.id, title: result.title });
      } while (action === 'trial');
      if (action === 'removed') message = '曲を けしました。';
    } catch {
      message = READ_ERROR;
    }
  }
}

async function editStoredSong(store, id, chartTools) {
  const song = await store.get(id);
  if (!song) throw new Error('Song unavailable');
  return editSongScreen({ root, engine, store, song, ...chartTools });
}

async function parentMenu() {
  if (!await parentGate({ root })) return;
  let message = '';
  while (true) {
    const action = await parentScreen({ root, getStore: openStore, message });
    message = '';
    if (action === 'back') return;
    try {
      if (action === 'calibrate') {
        await calibrateScreen({ root, engine, settings, onSettings });
      } else {
        const store = await openStore();
        if (action === 'manage') await manageSongs(store);
        else await packExportScreen({ root, store, songs: await store.list() });
      }
    } catch {
      message = reasonText('storage');
    }
  }
}

async function run() {
  while (true) {
    await titleScreen({ root, engine });
    while (true) {
      let songs = [];
      let message = '';
      try {
        songs = await getSongs();
      } catch {
        message = '入れた曲を よめませんでした。れんしゅうきょくは あそべるよ。';
      }
      const selected = await songListScreen({ root, songs: [practice, ...songs], message });
      if (selected === 'back') break;
      if (selected === 'parent') await parentMenu();
      else await chooseDifficulty(selected);
    }
  }
}

run();
