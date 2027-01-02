import { createBgm } from './audio/bgm.js';
import { createEngine } from './audio/engine.js';
import { pull } from './game/gacha.js';
import { getItem } from './game/items.js';
import { createPlayer, ownsSong, wear } from './game/player.js';
import { applyResult } from './game/reward.js';
import { MAX_PLAYERS, PRACTICE_ID } from './game/rules.js';
import { createSaves } from './game/save.js';
import { FADE_IN, FADE_OUT, fadeEdges, prepareSong } from './library/audio.js';
import { openStore } from './library/store.js';
import { calibrateScreen } from './screens/calibrate.js';
import { editSongScreen } from './screens/edit-song.js';
import { gachaPrizeScreen, gachaScreen, showLocalGachaPreview } from './screens/gacha.js';
import { homeScreen } from './screens/home.js';
import { packExportScreen, parentGate, parentScreen, removePlayerScreen, starterScreen } from './screens/parent.js';
import { playScreen } from './screens/play.js';
import { playerEditor, playersScreen } from './screens/players.js';
import { canRecordResult, resultScreen } from './screens/result.js';
import { selectScreen } from './screens/select.js';
import { reasonText } from './screens/song-details.js';
import { resolveStarter, songListScreen } from './screens/songs.js';
import { SOUND_ERROR, titleScreen } from './screens/title.js';
import { wardrobeScreen } from './screens/wardrobe.js';
import { createDebugBackup, DEBUG_CHANGES } from './game/debug.js';
import { debugScreen } from './screens/debug.js';
import { sceneImage } from './screens/item-art.js';
import { loadSettings, saveSettings } from './settings.js';

const root = document.querySelector('#app');
const orientation = window.matchMedia('(orientation: landscape) and (max-height: 600px)');
const rotate = document.querySelector('#rotate');
let auto = new URLSearchParams(location.search).get('auto') === '1';
const practiceChart = new URL('./songs/practice/charts.json', import.meta.url);
const practiceAudio = new URL('./songs/practice/song.wav', import.meta.url);
const practice = { id: PRACTICE_ID, title: 'れんしゅうきょく', duration: 40 };
const READ_ERROR = 'きょくを よめませんでした。もういちど ためしてね。';
const LIBRARY_ERROR = '入れた曲を よめませんでした。れんしゅうきょくは あそべるよ。';
const SAVE_NOTICES = {
  broken: 'きろくを よめなかったので、ひかえを のこして あたらしく はじめました。',
  memory: 'きろくを のこせません。いまは あそべるけど、とじると きえるよ。',
  newer: 'あたらしい ばんの きろくが あります。いま あそんだぶんは のこらないよ。',
};
const engine = createEngine();

let storage;
try {
  storage = window.localStorage;
} catch {
  // Restricted browsers can keep the settings in memory for this visit.
}
const settings = loadSettings(storage);
const saves = createSaves(storage);
const seenNotices = new Set();
engine.setOffset(settings.offset);
const bgm = createBgm(engine, { enabled: settings.music });

function toggleMusic() {
  settings.music = !settings.music;
  saveSettings(storage, settings);
  engine.unlock();
  bgm.setEnabled(settings.music);
  return settings.music;
}

function onSettings(next) {
  saveSettings(storage, next);
  engine.setOffset(next.offset);
}

function updateOrientation() {
  root.inert = orientation.matches;
  rotate.hidden = !orientation.matches;
}

function showScene(player) {
  const image = sceneImage(player?.wearing);
  if (image) root.style.setProperty('--scene', image);
  else root.style.removeProperty('--scene');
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

async function readLibrary() {
  try {
    return { songs: await getSongs(), message: '' };
  } catch {
    return { songs: [], message: LIBRARY_ERROR };
  }
}

function findPlayer(state, id) {
  return state.players.find(player => player.id === id);
}

async function updateSave(change) {
  // Serialize app writes across tabs when the browser supports Web Locks.
  let entered = false;
  try {
    if (navigator.locks) {
      return await navigator.locks.request('rhythm:players', () => {
        entered = true;
        return saves.update(change);
      });
    }
  } catch (error) {
    if (entered) throw error;
  }
  return saves.update(change);
}

async function updatePlayer(id, change) {
  const state = await updateSave(latest => ({
    ...latest,
    players: latest.players.map(player => player.id === id ? change(player, latest) : player),
  }));
  return findPlayer(state, id);
}

async function loadSong(selection) {
  if (selection === practice) {
    const response = await fetch(practiceChart, { mode: 'same-origin', redirect: 'error' });
    if (!response.ok) throw new Error('Chart unavailable');
    const song = await response.json();
    return { ...song, buffer: fadeEdges(await engine.load(practiceAudio), FADE_IN, FADE_OUT) };
  }
  const store = await openStore();
  const song = await store.get(selection.id);
  const blob = await store.file(selection.id);
  if (!song || !blob) throw new Error('Song unavailable');
  return prepareSong({ context: engine.context, song, blob });
}

function previewLoader(song) {
  if (!song) return undefined;
  return async () => {
    const { buffer } = await loadSong(song);
    return { buffer, at: buffer.duration * .35 };
  };
}

async function chooseDifficulty(selection, playerId, { trial = false } = {}) {
  let message = '';
  while (true) {
    const player = findPlayer(saves.load(), playerId);
    if (!player && !trial) return;
    bgm.play();
    const { difficultyId, ready } = await selectScreen({
      root, song: selection, player, trial, settings, onSettings, unlock: engine.unlock, message,
    });
    if (!difficultyId) return;
    bgm.stop();
    showLoading();
    if (!await ready) {
      message = SOUND_ERROR + '。消音スイッチと 音の大きさを たしかめてね。';
      continue;
    }
    try {
      const song = await loadSong(selection);
      song.tapVolume = settings.tapVolume;
      while (true) {
        const outfit = findPlayer(saves.load(), playerId);
        if (!outfit && !trial) return;
        const result = await playScreen({ root, engine, song, difficultyId, auto, player: outfit });
        if (result.status === 'retry') continue;
        if (result.status === 'clear' || result.status === 'gameover') {
          let progress;
          let saved;
          if (canRecordResult({ status: result.status, trial, auto, hostname: location.hostname })) {
            saved = await updatePlayer(playerId, latest => {
              progress = applyResult(latest, { songId: selection.id, difficultyId, result });
              return progress.player;
            });
          }
          bgm.play();
          const action = await resultScreen({
            root, song, difficultyId, result, player: saved ?? outfit,
            reward: saved && progress.reward, unlocked: saved && progress.unlocked, coins: saved?.coins,
          });
          if (action === 'retry') {
            bgm.stop();
            continue;
          }
          return action;
        }
        return;
      }
    } catch {
      message = READ_ERROR;
    } finally {
      engine.stop();
      bgm.play();
    }
  }
}

async function manageSongs(store, playerId) {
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
        if (action === 'trial') {
          await chooseDifficulty({ id: selected.id, title: result.title }, playerId, { trial: true });
        }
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
  bgm.stop();
  try {
    return await editSongScreen({ root, engine, store, song, ...chartTools });
  } finally {
    bgm.play();
  }
}

async function debugRoom(playerId) {
  const backup = createDebugBackup(storage);
  const shows = {
    normal: { id: 'shoes-high-tops' }, rare: { id: 'shoes-platform-sneakers' }, super: { id: 'shoes-glow-sneakers' },
    promoted: { id: 'shoes-glow-sneakers', promoted: true }, song: { type: 'song', id: PRACTICE_ID },
    duplicate: { id: 'shoes-high-tops', duplicate: true },
  };
  let message = '';
  while (true) {
    const player = findPlayer(saves.load(), playerId);
    if (!player) return;
    const { songs } = await readLibrary();
    const action = await debugScreen({
      root, player, songCount: songs.length, auto, canRestore: backup.has(playerId), message,
    });
    message = '';
    if (action === 'back') return;
    if (action === 'auto') {
      auto = !auto;
    } else if (action === 'restore') {
      const before = backup.get(playerId);
      showScene(await updatePlayer(playerId, () => before));
      backup.clear(playerId);
      message = 'さわる前の きろくに もどしました。';
    } else if (action.startsWith('show:')) {
      const { promoted = false, duplicate = false, type = 'item', id } = shows[action.slice(5)];
      const song = type === 'song' ? practice : undefined;
      engine.unlock();
      bgm.stop();
      await gachaPrizeScreen({
        root, result: { type, id, duplicate, refund: 0 }, song, player, random: () => promoted ? 0 : 1,
        context: engine.context, loadPreview: previewLoader(song),
      });
      bgm.play();
    } else if (!backup.keep(player)) {
      message = 'さわる前の きろくを のこせないので、変えませんでした。';
    } else {
      showScene(await updatePlayer(playerId, latest => DEBUG_CHANGES[action](latest, songs.map(song => song.id))));
      message = '変えました。';
    }
  }
}

async function parentMenu(playerId) {
  if (!await parentGate({ root })) return;
  let message = '';
  while (true) {
    const action = await parentScreen({ root, getStore: openStore, message });
    message = '';
    if (action === 'back') return;
    try {
      if (action === 'calibrate') {
        bgm.stop();
        await calibrateScreen({ root, engine, settings, onSettings });
        bgm.play();
      } else if (action === 'trial') {
        await chooseDifficulty(practice, playerId, { trial: true });
      } else if (action === 'debug') {
        await debugRoom(playerId);
      } else if (action === 'remove-player') {
        const id = await removePlayerScreen({ root, players: saves.load().players });
        if (!id) continue;
        await updateSave(state => ({
          ...state, players: state.players.filter(player => player.id !== id),
          currentId: state.currentId === id ? null : state.currentId,
        }));
        if (id === playerId) return;
        message = 'あそぶ子を けしました。';
      } else if (action === 'starter') {
        const songs = await getSongs();
        const { starterId } = saves.load();
        const choice = await starterScreen({ root, songs, starterId, effectiveId: resolveStarter(songs, starterId) });
        if (choice) {
          await updateSave(state => ({ ...state, starterId: choice.id }));
          message = 'さいしょの曲を きめました。';
        }
      } else {
        const store = await openStore();
        if (action === 'manage') await manageSongs(store, playerId);
        else await packExportScreen({ root, store, songs: await store.list() });
      }
    } catch {
      message = reasonText('storage');
    }
  }
}

async function choosePlayer() {
  let message = '';
  while (true) {
    const { players } = saves.load();
    const choice = await playersScreen({ root, players, message });
    if (choice.action === 'back') return null;
    if (choice.action === 'choose') {
      const state = await updateSave(latest => findPlayer(latest, choice.id)
        ? { ...latest, currentId: choice.id } : latest);
      if (state.currentId === choice.id) return choice.id;
    } else {
      const existing = players.find(player => player.id === choice.id);
      const details = await playerEditor({ root, player: existing });
      if (!details) continue;
      if (existing) {
        if (await updatePlayer(existing.id, player => ({ ...player, ...details }))) continue;
      } else {
        const id = crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
        const player = createPlayer({ id, ...details });
        const state = await updateSave(latest => latest.players.length < MAX_PLAYERS
          ? { ...latest, currentId: id, players: [...latest.players, player] } : latest);
        if (state.currentId === id) return id;
        message = 'あそぶ子は ' + MAX_PLAYERS + '人まで つくれるよ。';
        continue;
      }
    }
    message = 'あそぶ子が みつかりませんでした。';
  }
}

async function openWardrobe(playerId, item) {
  const onWear = async (kind, id) => {
    const player = await updatePlayer(playerId, latest => wear(latest, kind, id));
    if (player) showScene(player);
    return player;
  };
  const player = item ? await onWear(item.kind, item.id) : findPlayer(saves.load(), playerId);
  if (player) await wardrobeScreen({ root, player, onWear, initialKind: item?.kind });
}

async function openGacha(playerId) {
  let played = false;
  while (true) {
    const { songs, message } = await readLibrary();
    const state = saves.load();
    const player = findPlayer(state, playerId);
    if (!player) return played;
    engine.unlock(); // The gacha may be the first screen that makes a sound.
    bgm.play();
    const prize = await gachaScreen({
      root, player, songIds: songs.map(song => song.id),
      songTitles: new Map(songs.map(song => [song.id, song.title])),
      starterId: resolveStarter(songs, state.starterId), message,
      context: engine.context, unlock: engine.unlock,
      async onDraw() {
        bgm.stop();
        const { songs: available, message: libraryError } = await readLibrary();
        if (libraryError && !message) return {};
        const songIds = available.map(song => song.id);
        // A retry inside update must see the same random draws.
        const rolls = [Math.random(), Math.random()];
        let result;
        const saved = await updatePlayer(playerId, (latest, save) => {
          let roll = 0;
          const outcome = pull(latest, {
            songIds, starterId: resolveStarter(available, save.starterId), random: () => rolls[roll++],
          });
          result = outcome.result;
          return outcome.player ?? latest;
        });
        if (!saved || !result) return {};
        return { result, player: saved, song: available.find(song => song.id === result.id) };
      },
    });
    if (!prize) return played;
    if (!prize.result) continue;
    const action = await gachaPrizeScreen({
      root, ...prize, context: engine.context, loadPreview: previewLoader(prize.song),
    });
    bgm.play();
    if (action === 'back') return played;
    if (action !== 'use') continue;
    if (prize.result.type === 'item') {
      await openWardrobe(playerId, getItem(prize.result.id));
    } else if (prize.song) {
      played = true;
      if (await chooseDifficulty(prize.song, playerId) !== 'gacha') return played;
    }
  }
}

async function playMenu(playerId) {
  while (true) {
    const { songs, message } = await readLibrary();
    const state = saves.load();
    const player = findPlayer(state, playerId);
    if (!player) return;
    const starterId = resolveStarter(songs, state.starterId);
    const selected = await songListScreen({ root, songs: [practice, ...songs], player, starterId, message });
    if (selected === 'back') return;
    const latest = saves.load();
    const current = findPlayer(latest, playerId);
    if (!current || !ownsSong(current, selected.id, resolveStarter(songs, latest.starterId))) continue;
    if (await chooseDifficulty(selected, playerId) === 'gacha') await openGacha(playerId);
  }
}

async function run() {
  while (true) {
    showScene(null);
    await titleScreen({ root, engine });
    bgm.play();
    const { players } = saves.load();
    let playerId;
    if (players.length === 1) {
      const state = await updateSave(state => state.players.length === 1
        ? { ...state, currentId: state.players[0].id } : state);
      if (state.players.length === 1) playerId = state.currentId;
    }
    playerId ??= await choosePlayer();
    while (playerId) {
      const player = findPlayer(saves.load(), playerId);
      if (!player) {
        playerId = await choosePlayer();
        continue;
      }
      showScene(player);
      const notice = saves.notice;
      const message = seenNotices.has(notice) ? '' : SAVE_NOTICES[notice];
      if (notice) seenNotices.add(notice);
      const action = await homeScreen({ root, player, message, music: settings.music, toggleMusic });
      if (action === 'songs') await playMenu(player.id);
      if (action === 'gacha' && await openGacha(player.id)) await playMenu(player.id);
      if (action === 'wardrobe') await openWardrobe(player.id);
      if (action === 'parent') await parentMenu(player.id);
      if (action === 'players') playerId = await choosePlayer() ?? playerId;
    }
  }
}

await showLocalGachaPreview({
  root, practice, context: engine.context, loadPreview: previewLoader(practice),
  player: createPlayer({ id: 'gacha-preview', name: 'そら', hero: 'hibiki' }),
});
run();
