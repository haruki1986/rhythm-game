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

// 曲のidから決まる模様。色と、5種類の柄（波・輪・光線・都会・ひし形）が変わる。
export function songJacket(id) {
  let seed = 2166136261;
  for (const character of String(id)) seed = Math.imul(seed ^ character.codePointAt(0), 16777619);
  const random = () => {
    seed = seed + 0x6d2b79f5 | 0;
    let value = Math.imul(seed ^ seed >>> 15, 1 | seed);
    value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
  const pattern = Math.floor(random() * 5);
  const hue = Math.floor(random() * 360);
  const turn = (random() < 0.5 ? -1 : 1) * (45 + random() * 60);
  const ink = (step, light = 62) => `hsl(${Math.round(hue + turn * step)} 92% ${light}%)`;
  const round = value => Math.round(value * 10) / 10;
  let art = '';
  for (let index = 0; index < 7; index++) {
    const t = index / 6;
    if (pattern === 0) {
      const y = 22 + index * 11;
      const swing = round(8 + random() * 16);
      art += `<path d="M-25 ${y}q19 -${swing} 38 0t38 0 38 0 38 0V130H-25Z" fill="${ink(t, 34 + index * 6)}" fill-opacity=".8"/>`;
    } else if (pattern === 1) {
      art += `<circle cx="50" cy="50" r="${62 - index * 9}" fill="none" stroke="${ink(t)}"
        stroke-width="${round(1.5 + random() * 5)}" stroke-dasharray="${round(20 + random() * 90)} ${round(4 + random() * 14)}"/>`;
    } else if (pattern === 2) {
      const from = index * 51 + random() * 18;
      const point = angle => round(50 + 90 * Math.cos(angle * Math.PI / 180)) + ' ' + round(50 + 90 * Math.sin(angle * Math.PI / 180));
      art += `<path d="M50 50L${point(from)}L${point(from + 13 + random() * 17)}Z" fill="${ink(t)}" fill-opacity=".85"/>`;
    } else if (pattern === 3) {
      const height = round(22 + random() * 48);
      art += `<path d="M${index * 17 - 9} 130V${95 - height}l8 -7 8 7V130Z" fill="${ink(t, 42 + index % 3 * 11)}"/>`;
    } else {
      const size = round(9 + random() * 20);
      const x = round(12 + random() * 76);
      const y = round(12 + random() * 76);
      art += `<path d="M${x} ${round(y - size)}L${round(x + size * .7)} ${y} ${x} ${round(y + size)} ${round(x - size * .7)} ${y}Z"
        fill="${ink(t)}" fill-opacity=".72" stroke="#fff" stroke-opacity=".5"/>`;
    }
  }
  const sun = pattern === 3 ? `<circle cx="62" cy="34" r="17" fill="${ink(1.3, 74)}"/>` : '';
  return `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    <rect width="100" height="100" fill="hsl(${hue} 62% 17%)"/>
    <g transform="rotate(-45 50 50)">${sun}${art}</g>
  </svg>`;
}

export function songListScreen({ root, songs, player, starterId, manage = false, message = '' }) {
  root.innerHTML = `
    <section class="page scroll-page ${manage ? '' : 'songs-page'}">
      <header class="page-heading"><h1>${manage ? '入れた曲' : '曲えらび'}</h1></header>
      <p class="screen-message" role="status" hidden></p>
      ${manage ? '' : '<div class="jacket-display" aria-hidden="true" hidden></div>'}
      <div class="song-list"></div>
      <footer class="library-footer">
        <button type="button" data-back>もどる</button>
      </footer>
    </section>`;
  const list = root.querySelector('.song-list');
  const status = root.querySelector('.screen-message');
  const display = root.querySelector('.jacket-display');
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
      if (!manage) {
        const jacket = doc.createElement('span');
        jacket.className = 'song-jacket';
        jacket.innerHTML = songJacket(song.id);
        button.classList.add('has-jacket');
        button.prepend(jacket);
        if (display.hidden) {
          display.append(jacket.cloneNode(true));
          display.hidden = false;
        }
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
