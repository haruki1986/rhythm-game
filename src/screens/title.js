import { showPortrait } from './home.js';

export const SOUND_ERROR = 'おとが だせません。もういちど タップしてね';
const SOUND_GUIDE = '消音スイッチと 音の大きさを たしかめてね。';

export function titleScreen({ root, engine, message = '' }) {
  root.innerHTML = `
    <section class="page title-page">
      <div class="portrait-stage"><canvas aria-hidden="true"></canvas></div>
      <div class="title-copy">
        <h1>リズム<br>ゲーム<small>（かり）</small></h1>
        <button class="primary-button" type="button">タップして はじめる</button>
        <p class="screen-message" role="status" hidden></p>
      </div>
    </section>`;
  const button = root.querySelector('button');
  const dispose = showPortrait(root.querySelector('canvas'), { hero: 'hibiki' });
  const status = root.querySelector('.screen-message');
  status.textContent = message;
  status.hidden = !message;

  return new Promise(resolve => {
    button.addEventListener('click', async () => {
      button.disabled = true;
      if (await engine.unlock()) {
        dispose();
        resolve();
        return;
      }
      status.textContent = SOUND_ERROR + '。' + SOUND_GUIDE;
      status.hidden = false;
      button.disabled = false;
      button.focus();
    });
  });
}
