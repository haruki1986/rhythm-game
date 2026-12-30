import { MAX_PLAYERS } from '../game/rules.js';
import { showMessage } from './songs.js';

const heroes = { hibiki: 'ヒビキ', yura: 'ユラ' };

export function normalizePlayerName(value) {
  return Array.from(value.trim()).slice(0, 8).join('');
}

export function playersScreen({ root, players, message = '' }) {
  root.innerHTML = `
    <section class="page scroll-page">
      <header class="page-heading"><h1>あそぶ子を えらぶ</h1></header>
      <p class="screen-message" role="status" hidden></p>
      <div class="library-stack" data-players></div>
      <footer class="library-footer">
        <button class="primary-button" type="button" data-add>あそぶ子を つくる</button>
        <button type="button" data-back>もどる</button>
      </footer>
    </section>`;
  showMessage(root.querySelector('.screen-message'), message);
  const add = root.querySelector('[data-add]');
  add.hidden = players.length >= MAX_PLAYERS;
  const list = root.querySelector('[data-players]');
  const doc = root.ownerDocument;
  return new Promise(resolve => {
    for (const player of players) {
      const row = doc.createElement('div');
      row.className = 'player-row';
      const choose = doc.createElement('button');
      choose.type = 'button';
      choose.className = 'song-button';
      const name = doc.createElement('strong');
      name.className = 'song-title';
      name.textContent = player.name;
      const hero = doc.createElement('span');
      hero.textContent = heroes[player.hero];
      choose.append(name, hero);
      const edit = doc.createElement('button');
      edit.type = 'button';
      edit.textContent = 'へんこう';
      edit.setAttribute('aria-label', player.name + 'を へんこう');
      row.append(choose, edit);
      list.append(row);
      choose.addEventListener('click', () => resolve({ action: 'choose', id: player.id }));
      edit.addEventListener('click', () => resolve({ action: 'edit', id: player.id }));
    }
    add.addEventListener('click', () => resolve({ action: 'add' }));
    root.querySelector('[data-back]').addEventListener('click', () => resolve({ action: 'back' }));
  });
}

export function playerEditor({ root, player }) {
  root.innerHTML = `
    <section class="page scroll-page">
      <header class="page-heading"><h1>${player ? 'あそぶ子を へんこう' : 'あそぶ子を つくる'}</h1></header>
      <form class="library-panel library-stack">
        <label class="song-field">なまえ（8もじまで）
          <input class="text-input" name="player-name" type="text" autocomplete="off" required>
        </label>
        <fieldset>
          <legend>しゅじんこう</legend>
          <div class="song-choices two-options player-heroes">
            <label><input type="radio" name="hero" value="hibiki"><span>ヒビキ</span></label>
            <label><input type="radio" name="hero" value="yura"><span>ユラ</span></label>
          </div>
        </fieldset>
        <p class="screen-message" role="status" hidden></p>
        <button class="primary-button" type="submit">これで けってい</button>
      </form>
      <footer class="library-footer"><button type="button" data-back>もどる</button></footer>
    </section>`;
  const form = root.querySelector('form');
  const input = form.elements.namedItem('player-name');
  const hero = form.elements.namedItem('hero');
  input.value = player?.name ?? '';
  hero.value = player?.hero ?? 'hibiki';
  input.addEventListener('input', event => {
    if (!event.isComposing && Array.from(input.value).length > 8) {
      input.value = Array.from(input.value).slice(0, 8).join('');
    }
  });
  return new Promise(resolve => {
    form.addEventListener('submit', event => {
      event.preventDefault();
      const name = normalizePlayerName(input.value);
      if (!name) {
        showMessage(root.querySelector('.screen-message'), 'なまえを 入れてね。');
        input.focus();
        return;
      }
      resolve({ name, hero: hero.value });
    });
    root.querySelector('[data-back]').addEventListener('click', () => resolve(null));
  });
}
