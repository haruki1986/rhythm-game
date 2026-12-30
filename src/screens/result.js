import { getDifficulty } from '../logic/difficulty.js';
import { GACHA } from '../game/rules.js';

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

export function resultScreen({ root, song, difficultyId, result, reward, unlocked, coins }) {
  const cleared = result.status === 'clear';
  root.innerHTML = `
    <section class="page result-page scroll-page">
      <header class="page-heading">
        <p class="result-track song-title"></p>
        <h1>${cleared ? 'クリア！' : 'ゲームオーバー'}</h1>
      </header>
      <div class="result-stars" ${cleared ? '' : 'hidden'}></div>
      <p class="result-short" ${cleared ? 'hidden' : ''}></p>
      <p class="result-score"><strong></strong> てん</p>
      <dl class="result-stats">
        <div><dt>すごい</dt><dd></dd></div>
        <div><dt>いいね</dt><dd></dd></div>
        <div><dt>おしい</dt><dd></dd></div>
        <div><dt>みのがし</dt><dd></dd></div>
        <div class="result-combo"><dt>一ばん つづいた 数</dt><dd></dd></div>
      </dl>
      <section class="library-panel result-reward" aria-label="もらった コイン" hidden>
        <strong data-total></strong>
        <dl data-rewards></dl>
        <p data-unlocked hidden></p>
      </section>
      <div class="result-actions">
        <button type="button" class="primary-button" data-retry>もういちど</button>
        <button type="button" data-select>ほかを えらぶ</button>
        <button type="button" data-gacha hidden>ガチャを まわす</button>
      </div>
    </section>`;
  root.querySelector('.result-track').textContent = song.title + ' ／ ' + getDifficulty(difficultyId).name;
  root.querySelector('.result-score strong').textContent = number(result.score);
  if (cleared) {
    const stars = root.querySelector('.result-stars');
    stars.setAttribute('aria-label', '星 ' + result.stars + ' つ');
    const earned = root.ownerDocument.createElement('span');
    earned.textContent = '★'.repeat(result.stars);
    stars.append(earned, '☆'.repeat(3 - result.stars));
  } else {
    root.querySelector('.result-short').textContent = 'あと ' + number(result.short) + ' てん';
  }
  const stats = root.querySelectorAll('.result-stats dd');
  const values = [result.counts.great, result.counts.good, result.counts.ok, result.counts.miss, result.maxCombo];
  stats.forEach((stat, index) => { stat.textContent = number(values[index]); });

  if (reward) {
    root.querySelector('.result-reward').hidden = false;
    root.querySelector('[data-total]').textContent = 'ごうけい +' + number(reward.total) + ' コイン';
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

  return new Promise(resolve => {
    root.querySelector('[data-gacha]').hidden = !(coins >= GACHA.cost);
    for (const action of ['retry', 'select', 'gacha']) {
      root.querySelector(`[data-${action}]`).addEventListener('click', () => resolve(action));
    }
  });
}
