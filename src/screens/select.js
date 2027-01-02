import { isUnlocked } from '../game/reward.js';
import { DIFFICULTIES } from '../logic/difficulty.js';
import { songJacket } from './songs.js';

export function difficultyCard(player, songId, difficultyId, trial = false) {
  const index = DIFFICULTIES.findIndex(difficulty => difficulty.id === difficultyId);
  if (!trial && !isUnlocked(player, songId, difficultyId)) {
    return { locked: true, hint: DIFFICULTIES[index - 1].name + 'を クリアすると ひらくよ' };
  }
  const record = !trial && Object.hasOwn(player.records, songId) && player.records[songId][difficultyId];
  if (record) {
    const stars = Math.min(record.stars, 3);
    return { locked: false, hint: record.best.toLocaleString('ja-JP') + ' てん ／ ' +
      '★'.repeat(stars) + '☆'.repeat(3 - stars) };
  }
  return { locked: false, hint: difficultyId === 'easy' ? 'タップ' : 'タップ・どうじ・長おし・スライド' };
}

export function selectScreen({ root, song, player, trial = !player, settings, onSettings, unlock, message = '' }) {
  root.innerHTML = `
    <section class="page select-page scroll-page">
      <header class="page-heading">
        <p>むずかしさを えらぶ</p>
        <h1 class="song-title"></h1>
      </header>
      <p class="screen-message" role="status" hidden></p>
      <div class="jacket-display" aria-hidden="true"><span class="song-jacket">${songJacket(song.id)}</span></div>
      <div class="difficulty-list" aria-label="むずかしさ"></div>
      <div class="select-options">
        <label class="volume-control">
          <span>たたいた 音の大きさ</span><output></output>
          <input type="range" min="0" max="1" step="0.05">
        </label>
        <button data-back type="button">もどる</button>
      </div>
    </section>`;
  root.querySelector('h1').textContent = song.title;
  const status = root.querySelector('.screen-message');
  status.textContent = message;
  status.hidden = !message;
  const list = root.querySelector('.difficulty-list');
  const slider = root.querySelector('input');
  const output = root.querySelector('output');
  slider.value = settings.tapVolume;
  output.textContent = Math.round(settings.tapVolume * 100) + '%';
  slider.addEventListener('input', () => {
    settings.tapVolume = slider.valueAsNumber;
    output.textContent = Math.round(settings.tapVolume * 100) + '%';
    onSettings(settings);
  });

  return new Promise(resolve => {
    for (const difficulty of DIFFICULTIES) {
      const card = difficultyCard(player, song.id, difficulty.id, trial);
      const button = root.ownerDocument.createElement('button');
      button.type = 'button';
      button.className = 'difficulty-button';
      button.dataset.difficulty = difficulty.id;
      const name = root.ownerDocument.createElement('strong');
      name.textContent = difficulty.name;
      const lanes = root.ownerDocument.createElement('span');
      lanes.className = 'lane-count';
      lanes.textContent = difficulty.lanes + ' レーン';
      if (card.locked) {
        button.disabled = true;
        const lock = root.ownerDocument.createElement('span');
        lock.className = 'difficulty-lock';
        lock.setAttribute('role', 'img');
        lock.setAttribute('aria-label', 'とじています');
        lanes.append(lock);
      }
      const notes = root.ownerDocument.createElement('small');
      notes.textContent = card.hint;
      button.append(name, lanes, notes);
      button.addEventListener('click', () => resolve({ difficultyId: difficulty.id, ready: unlock() }));
      list.append(button);
    }
    root.querySelector('[data-back]').addEventListener('click', () => resolve({}));
  });
}
