import { ownsSong } from '../game/player.js';
import { formatTime } from './song-details.js';

export function showMessage(element, message) {
  element.textContent = message;
  element.hidden = !message;
}

export function resolveStarter(songs, starterId) {
  return songs.find(song => song.id === starterId)?.id ?? songs[0]?.id ?? null;
}

export function songCard(song, player, starterId) {
  if (player && !ownsSong(player, song.id, starterId)) return { locked: true, title: '？' };
  const records = player && Object.hasOwn(player.records, song.id) ? player.records[song.id] : {};
  return {
    locked: false, title: song.title, artist: song.artist,
    duration: formatTime(song.duration),
    stars: Math.min(3, Math.max(0, ...Object.values(records).map(record => record.stars))),
  };
}

export function songListScreen({ root, songs, player, starterId, manage = false, message = '' }) {
  root.innerHTML = `
    <section class="page scroll-page">
      <header class="page-heading"><h1>${manage ? '入れた曲' : '曲えらび'}</h1></header>
      <p class="screen-message" role="status" hidden></p>
      <div class="song-list"></div>
      <footer class="library-footer">
        <button type="button" data-back>もどる</button>
      </footer>
    </section>`;
  const list = root.querySelector('.song-list');
  const status = root.querySelector('.screen-message');
  showMessage(status, message);
  const doc = root.ownerDocument;
  if (!songs.length) {
    const empty = doc.createElement('p');
    empty.className = 'library-note';
    empty.textContent = 'まだ 曲が 入っていないよ。';
    list.append(empty);
  }
  return new Promise(resolve => {
    for (const song of songs) {
      const card = songCard(song, player, starterId);
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = 'song-button';
      const title = doc.createElement('strong');
      title.className = 'song-title';
      title.textContent = card.title;
      button.append(title);
      if (card.locked) {
        button.classList.add('song-locked');
        button.addEventListener('click', () => showMessage(status, 'ガチャで あたるよ'));
        list.append(button);
        continue;
      }
      const artist = doc.createElement('span');
      artist.className = 'song-artist';
      artist.textContent = card.artist ?? '';
      artist.hidden = !card.artist;
      const duration = doc.createElement('span');
      duration.className = 'song-time';
      duration.textContent = card.duration;
      button.append(artist, duration);
      if (!manage) {
        const stars = doc.createElement('span');
        stars.className = 'record-stars';
        stars.textContent = '★'.repeat(card.stars) + '☆'.repeat(3 - card.stars);
        stars.setAttribute('aria-label', '星 ' + card.stars + ' つ');
        button.append(stars);
      }
      button.addEventListener('click', () => resolve(song));
      list.append(button);
    }
    root.querySelector('[data-back]').addEventListener('click', () => resolve('back'));
  });
}
