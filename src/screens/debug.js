import { showMessage } from './songs.js';

const groups = [
  ['コイン', [['coins', 'コイン ＋1,000'], ['noCoins', 'コインを 0に']]],
  ['もちもの', [['items', 'アイテムを ぜんぶ もつ'], ['noItems', 'アイテムを ぜんぶ なくす'],
    ['songs', '曲を ぜんぶ あそべる'], ['levels', 'むずかしさを ぜんぶ ひらく']]],
  ['ガチャの えんしゅつを 見る', [['show:normal', '★ ノーマル'], ['show:rare', '★★ レア'],
    ['show:super', '★★★ スーパーレア'], ['show:promoted', 'とちゅうで 昇格'],
    ['show:song', '曲'], ['show:duplicate', 'もっている物']]],
];

export function debugScreen({ root, player, songCount, auto, canRestore, message = '' }) {
  root.innerHTML = `
    <section class="page scroll-page debug-page">
      <header class="page-heading"><h1>デバッグルーム</h1></header>
      <p class="library-note" data-player></p>
      <p class="screen-message" role="status" hidden></p>
      <div class="library-stack" data-groups></div>
      <section class="library-panel">
        <h2>えんそう</h2>
        <button type="button" data-action="auto" aria-pressed="${auto}">じどうで たたく：${auto ? 'オン' : 'オフ'}</button>
        <p class="library-note">オンの あいだは、きろくも コインも つきません。</p>
      </section>
      <section class="library-panel">
        <h2>もとに もどす</h2>
        <button type="button" data-restore>さわる前の きろくに もどす</button>
        <p class="library-note" data-restore-note></p>
      </section>
      <footer class="library-footer"><button type="button" data-action="back">もどる</button></footer>
    </section>`;
  const doc = root.ownerDocument;
  const find = selector => root.querySelector(selector);
  find('[data-player]').textContent =
    `${player.name} ／ ${player.coins.toLocaleString('ja-JP')}コイン ／ アイテム ${player.items.length}こ ／ 入れた曲 ${songCount}きょく`;
  showMessage(find('.screen-message'), message);
  for (const [title, buttons] of groups) {
    const panel = doc.createElement('section');
    panel.className = 'library-panel';
    const heading = doc.createElement('h2');
    heading.textContent = title;
    const grid = doc.createElement('div');
    grid.className = 'debug-grid';
    for (const [action, label] of buttons) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.dataset.action = action;
      button.textContent = label;
      grid.append(button);
    }
    panel.append(heading, grid);
    find('[data-groups]').append(panel);
  }
  const restore = find('[data-restore]');
  const note = find('[data-restore-note]');
  restore.disabled = !canRestore;
  note.textContent = canRestore
    ? 'さわった後に あそんだ きろくも、さわる前に もどります。' : 'まだ なにも 変えていません。';
  return new Promise(resolve => {
    for (const button of root.querySelectorAll('[data-action]')) {
      button.addEventListener('click', () => resolve(button.dataset.action));
    }
    let sure = false;
    restore.addEventListener('click', () => {
      if (sure) resolve('restore');
      sure = true;
      restore.textContent = 'もういちど おすと もどします';
    });
  });
}
