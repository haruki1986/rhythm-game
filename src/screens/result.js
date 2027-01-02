import { getDifficulty } from '../logic/difficulty.js';
import { GACHA } from '../game/rules.js';
import { showPortrait } from './home.js';

const number = new Intl.NumberFormat('ja-JP').format;
const rewardLabels = {
  clear: 'クリア', star2: '星 2 つ', star3: '星 3 つ',
  firstClear: 'はじめての クリア', gameover: 'すすんだ ところまで',
};

export function rewardRows(parts) {
  return parts.map(({ kind, coins }) => [rewardLabels[kind], '+' + number(coins)]);
}

export function canRecordResult({ status, trial, auto, hostname }) {
  return (status === 'clear' || status === 'gameover') && !trial &&
    (!auto || hostname === 'localhost' || hostname === '127.0.0.1');
}

export function resultScreen({ root, song, difficultyId, result, reward, unlocked, coins, player }) {
  const cleared = result.status === 'clear';
  root.innerHTML = `
    <section class="page result-page scroll-page">
      <header class="page-heading">
        <p class="result-track song-title"></p>
        <h1>${cleared ? 'クリア！' : 'ゲームオーバー'}</h1>
      </header>
      ${player ? '<div class="portrait-stage"><canvas aria-hidden="true"></canvas></div>' : ''}
      <section class="library-panel result-summary">
        <p class="result-score"><strong></strong> てん</p>
        <div class="result-stars" role="img"></div>
        <p class="result-short" ${cleared ? 'hidden' : ''}></p>
        <strong class="coin-count" data-total hidden></strong>
      </section>
      <div class="result-actions">
        <button type="button" class="primary-button" data-retry>もういちど</button>
        <button type="button" data-select>ほかを えらぶ</button>
        <button type="button" data-gacha hidden>ガチャを まわす</button>
      </div>
      <dl class="result-stats">
        <div><dt>すごい</dt><dd></dd></div>
        <div><dt>いいね</dt><dd></dd></div>
        <div><dt>おしい</dt><dd></dd></div>
        <div><dt>みのがし</dt><dd></dd></div>
        <div class="result-combo"><dt>一ばん つづいた 数</dt><dd></dd></div>
      </dl>
      <section class="library-panel result-reward" aria-label="もらった コイン" hidden>
        <dl data-rewards></dl>
        <p data-unlocked hidden></p>
      </section>
    </section>`;
  root.querySelector('.result-track').textContent = song.title + ' ／ ' + getDifficulty(difficultyId).name;
  root.querySelector('.result-score strong').textContent = number(result.score);
  const stars = root.querySelector('.result-stars');
  const earned = cleared ? result.stars : 0;
  stars.setAttribute('aria-label', '星 ' + earned + ' つ');
  for (let index = 0; index < 3; index++) {
    const star = root.ownerDocument.createElement('span');
    star.textContent = index < earned ? '★' : '☆';
    star.classList.toggle('star-earned', index < earned);
    stars.append(star);
  }
  if (!cleared) {
    root.querySelector('.result-short').textContent = 'あと ' + number(result.short) + ' てん';
  }
  const stats = root.querySelectorAll('.result-stats dd');
  const values = [result.counts.great, result.counts.good, result.counts.ok, result.counts.miss, result.maxCombo];
  stats.forEach((stat, index) => { stat.textContent = number(values[index]); });

  if (reward) {
    root.querySelector('.result-reward').hidden = false;
    const total = root.querySelector('[data-total]');
    total.textContent = 'ごうけい +' + number(reward.total) + ' コイン';
    total.hidden = false;
    const list = root.querySelector('[data-rewards]');
    for (const [label, amount] of rewardRows(reward.parts)) {
      const term = root.ownerDocument.createElement('dt');
      const value = root.ownerDocument.createElement('dd');
      term.textContent = label;
      value.textContent = amount;
      list.append(term, value);
    }
    if (unlocked) {
      const notice = root.querySelector('[data-unlocked]');
      notice.textContent = getDifficulty(unlocked).name + 'が ひらいたよ';
      notice.hidden = false;
    }
  }

  const dispose = player && showPortrait(root.querySelector('canvas'), player, 'bust', cleared ? 1 : -1);
  return new Promise(resolve => {
    root.querySelector('[data-gacha]').hidden = !(coins >= GACHA.cost);
    for (const action of ['retry', 'select', 'gacha']) {
      root.querySelector(`[data-${action}]`).addEventListener('click', () => {
        dispose?.();
        resolve(action);
      }, { once: true });
    }
  });
}
