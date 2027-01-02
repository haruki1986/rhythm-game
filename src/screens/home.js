import { createHero } from '../play/hero.js';
import { showMessage } from './songs.js';

export function showPortrait(canvas, player, framing = 'bust', mood = 0) {
  const hero = createHero(canvas, { hero: player.hero, framing, mood, wearing: player.wearing });
  const observer = new canvas.ownerDocument.defaultView.ResizeObserver(() => hero.render());
  observer.observe(canvas);
  hero.start();
  const dispose = () => {
    observer.disconnect();
    hero.dispose();
  };
  dispose.ready = hero.ready;
  return dispose;
}

const gift = '<svg class="action-icon" viewBox="0 0 32 32" aria-hidden="true"><path d="M4 13h24v6H4z M6 19v10h20V19 M16 13v16 M16 13C1 13 6 1 12 7Z M16 13C31 13 26 1 20 7Z"/></svg>';
const hanger = '<svg class="action-icon" viewBox="0 0 32 32" aria-hidden="true"><path d="M12 9a4 4 0 1 1 7 2.7L16 14v2 L3 24a2 2 0 0 0 1 4h24a2 2 0 0 0 1-4L16 16"/></svg>';

export function homeScreen({ root, player, message = '', music = true, toggleMusic }) {
  root.innerHTML = `
    <section class="page collect-page home-page">
      <header class="page-heading collect-heading">
        <h1></h1>
        <div class="home-status">
          <span class="coin-count"></span>
          <button class="music-button" type="button" data-music></button>
        </div>
      </header>
      <p class="screen-message" role="status" hidden></p>
      <div class="portrait-stage"><canvas aria-hidden="true"></canvas></div>
      <div class="library-stack home-actions">
        <button class="primary-button neon-button" type="button" data-songs><span class="sound-wave" aria-hidden="true"></span>あそぶ</button>
        <div class="collect-pair">
          <button type="button" data-gacha>${gift}ガチャ</button>
          <button type="button" data-wardrobe>${hanger}きせかえ</button>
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
  const musicButton = root.querySelector('[data-music]');
  function showMusic(on) {
    musicButton.textContent = on ? '♪ オン' : '♪ オフ';
    musicButton.setAttribute('aria-pressed', String(on));
    musicButton.setAttribute('aria-label', 'おんがく');
  }
  showMusic(music);
  musicButton.addEventListener('click', () => showMusic(toggleMusic()));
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
