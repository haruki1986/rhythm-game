import { formatTime } from './song-details.js';

export function showMessage(element, message) {
  element.textContent = message;
  element.hidden = !message;
}

export function songListScreen({ root, songs, manage = false, message = '' }) {
  root.innerHTML = `
    <section class="page scroll-page">
      <header class="page-heading"><h1>${manage ? '入れた曲' : '曲えらび'}</h1></header>
      <p class="screen-message" role="status" hidden></p>
      <div class="song-list"></div>
      <footer class="library-footer">
        <button type="button" data-back>もどる</button>
        <button type="button" data-parent ${manage ? 'hidden' : ''}>おうちのひと</button>
      </footer>
    </section>`;
  const list = root.querySelector('.song-list');
  showMessage(root.querySelector('.screen-message'), message);
  const doc = root.ownerDocument;
  if (!songs.length) {
    const empty = doc.createElement('p');
    empty.className = 'library-note';
    empty.textContent = 'まだ 曲が 入っていないよ。';
    list.append(empty);
  }
  return new Promise(resolve => {
    for (const song of songs) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = 'song-button';
      const title = doc.createElement('strong');
      title.className = 'song-title';
      title.textContent = song.title;
      const artist = doc.createElement('span');
      artist.className = 'song-artist';
      artist.textContent = song.artist;
      artist.hidden = !song.artist;
      const duration = doc.createElement('span');
      duration.className = 'song-time';
      duration.textContent = formatTime(song.duration);
      button.append(title, artist, duration);
      button.addEventListener('click', () => resolve(song));
      list.append(button);
    }
    root.querySelector('[data-back]').addEventListener('click', () => resolve('back'));
    root.querySelector('[data-parent]').addEventListener('click', () => resolve('parent'));
  });
}
