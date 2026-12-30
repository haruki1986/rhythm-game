import { createDancer } from '../play/dancer.js';
import { stageColor } from './item-art.js';
import { showMessage } from './songs.js';

export function showPortrait(canvas, player) {
  canvas.parentElement.style.setProperty('--stage-color', stageColor(player.wearing));
  const dancer = createDancer(canvas, player);
  const observer = new canvas.ownerDocument.defaultView.ResizeObserver(() => dancer.render());
  observer.observe(canvas);
  dancer.render();
  return () => {
    observer.disconnect();
    dancer.dispose();
  };
}

export function homeScreen({ root, player, message = '' }) {
  root.innerHTML = `
    <section class="page scroll-page collect-page">
      <header class="page-heading collect-heading">
        <div><p>ホーム</p><h1></h1></div>
        <span class="coin-count"></span>
      </header>
      <p class="screen-message" role="status" hidden></p>
      <div class="portrait-stage"><canvas aria-hidden="true"></canvas></div>
      <div class="library-stack">
        <button class="primary-button" type="button" data-songs>あそぶ</button>
        <div class="collect-pair">
          <button type="button" data-gacha>ガチャ</button>
          <button type="button" data-wardrobe>きせかえ</button>
        </div>
      </div>
      <footer class="library-footer">
        <button type="button" data-players>あそぶ子を かえる</button>
        <button type="button" data-parent>おうちのひと</button>
      </footer>
    </section>`;
  root.querySelector('h1').textContent = player.name;
  root.querySelector('.coin-count').textContent = player.coins.toLocaleString('ja-JP') + ' コイン';
  showMessage(root.querySelector('.screen-message'), message);
  const dispose = showPortrait(root.querySelector('canvas'), player);
  return new Promise(resolve => {
    for (const action of ['songs', 'gacha', 'wardrobe', 'players', 'parent']) {
      root.querySelector(`[data-${action}]`).addEventListener('click', () => {
        dispose();
        resolve(action);
      }, { once: true });
    }
  });
}
