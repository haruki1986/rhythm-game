import { odds } from '../game/gacha.js';
import { getItem, ITEMS } from '../game/items.js';
import { GACHA, PRACTICE_ID } from '../game/rules.js';
import { itemArt, itemGroups } from './item-art.js';
import { showMessage } from './songs.js';

export function collectionStatus(player, songIds, starterId) {
  const songs = [...new Set(songIds)].filter(id => id !== starterId && id !== PRACTICE_ID);
  const groups = itemGroups.map(([kind, label]) => ({
    label, ids: ITEMS.filter(item => item.kind === kind).map(item => item.id), owned: player.items,
  }));
  groups.push({ label: '曲', ids: songs, owned: player.songs });
  const chance = odds(player, { songIds, starterId });
  return {
    chance, groups, complete: chance.new === 0,
    untilSong: songs.some(id => !player.songs.includes(id))
      ? Math.max(1, GACHA.songEvery - player.gacha.sinceSong) : null,
  };
}

export function gachaScreen({ root, player, songIds, starterId, onDraw, message = '' }) {
  root.innerHTML = `
    <section class="page scroll-page collect-page">
      <header class="page-heading collect-heading"><h1>ガチャ</h1><span class="coin-count"></span></header>
      <div class="gacha-stage" aria-hidden="true"><i></i></div>
      <button class="primary-button" type="button" data-draw>まわす ${GACHA.cost}コイン</button>
      <p class="screen-message" role="status" hidden></p>
      <p class="library-note" data-guarantee hidden></p>
      <footer class="library-footer">
        <button type="button" data-details aria-expanded="false" aria-controls="gacha-details">出るもの</button>
        <button type="button" data-back>もどる</button>
      </footer>
      <section class="library-panel gacha-details" id="gacha-details" hidden>
        <p data-odds></p>
        <dl></dl>
      </section>
    </section>`;
  const doc = root.ownerDocument;
  const find = selector => root.querySelector(selector);
  const draw = find('[data-draw]');
  const details = find('[data-details]');
  const back = find('[data-back]');
  const box = find('#gacha-details');
  const status = find('.screen-message');
  const data = collectionStatus(player, songIds, starterId);
  find('.coin-count').textContent = player.coins.toLocaleString('ja-JP') + ' コイン';
  const short = GACHA.cost - player.coins;
  draw.disabled = data.complete || short > 0;
  const availability = data.complete ? 'コンプリート' :
    short > 0 ? `あと ${short}コイン。曲を クリアすると もらえるよ` : '';
  showMessage(status, [availability, message].filter(Boolean).join(' '));
  const guarantee = find('[data-guarantee]');
  guarantee.hidden = !data.untilSong;
  guarantee.textContent = data.chance.songGuaranteed ? 'つぎは かならず 曲が出るよ' :
    `あと ${data.untilSong}回で かならず 曲が出るよ`;
  const percent = new Intl.NumberFormat('ja-JP', { style: 'percent' }).format;
  find('[data-odds]').textContent = 'あたらしいもの ' + percent(data.chance.new) +
    ' ／ もっているもの ' + percent(data.chance.owned);
  for (const { label, ids, owned } of data.groups) {
    const term = doc.createElement('dt');
    const count = doc.createElement('dd');
    term.textContent = label;
    count.textContent = ids.filter(id => owned.includes(id)).length + ' / ' + ids.length;
    find('dl').append(term, count);
  }
  details.addEventListener('click', () => {
    box.hidden = !box.hidden;
    details.setAttribute('aria-expanded', String(!box.hidden));
    if (!box.hidden) box.scrollIntoView({ block: 'nearest' });
  });
  return new Promise(resolve => {
    back.addEventListener('click', () => resolve(null));
    draw.addEventListener('click', async () => {
      if (draw.disabled) return;
      draw.disabled = back.disabled = details.disabled = true;
      try {
        resolve(await onDraw());
      } catch {
        draw.disabled = back.disabled = details.disabled = false;
        showMessage(status, 'ガチャを まわせませんでした。もういちど ためしてね。');
      }
    });
  });
}

export async function gachaPrizeScreen({ root, result, song, player }) {
  root.innerHTML = `
    <section class="page scroll-page collect-page">
      <header class="page-heading collect-heading"><h1>ガチャ</h1><span class="coin-count"></span></header>
      <button class="gacha-stage gacha-flash" type="button" aria-label="ひかりの えんしゅつを とばす"><i></i></button>
      <section class="library-panel prize-panel" aria-live="polite" hidden>
        <div class="prize-art" aria-hidden="true"></div>
        <h2 class="song-title"></h2>
        <p class="library-note" data-duplicate hidden></p>
      </section>
      <div class="library-stack prize-actions" hidden>
        <button class="primary-button" type="button" data-use>きてみる</button>
        <button type="button" data-again>ガチャへ</button>
        <button type="button" data-back>もどる</button>
      </div>
    </section>`;
  const find = selector => root.querySelector(selector);
  const flash = find('.gacha-flash');
  const item = result.type === 'item' ? getItem(result.id) : null;
  const use = find('[data-use]');
  find('.coin-count').textContent = player.coins.toLocaleString('ja-JP') + ' コイン';
  find('h2').textContent = item?.name ?? song?.title ?? '曲';
  if (item) find('.prize-art').innerHTML = itemArt(item);
  else find('.prize-art').classList.add('song-prize-art');
  use.hidden = !item && !song;
  if (!item) use.textContent = 'あそぶ';
  showMessage(find('[data-duplicate]'), result.duplicate ?
    `もっているよ。${result.refund}コイン もどったよ` : '');

  const motion = root.ownerDocument.defaultView.matchMedia('(prefers-reduced-motion: reduce)');
  const animated = !motion.matches;
  if (animated) {
    flash.focus({ preventScroll: true });
    await new Promise(resolve => {
      const timer = setTimeout(finish, 1200);
      function finish() {
        clearTimeout(timer);
        flash.removeEventListener('click', finish);
        resolve();
      }
      flash.addEventListener('click', finish);
    });
  }
  flash.hidden = true;
  find('.prize-panel').hidden = false;
  find('.prize-actions').hidden = false;
  if (animated) (use.hidden ? find('[data-again]') : use).focus({ preventScroll: true });
  return new Promise(resolve => {
    for (const action of ['use', 'again', 'back']) {
      find(`[data-${action}]`).addEventListener('click', () => resolve(action));
    }
  });
}
