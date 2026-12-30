import { getDifficulty } from '../logic/difficulty.js';

const number = new Intl.NumberFormat('ja-JP').format;

export function resultScreen({ root, song, difficultyId, result }) {
  const cleared = result.status === 'clear';
  root.innerHTML = `
    <section class="page result-page">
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
      <div class="result-actions">
        <button type="button" class="primary-button">もういちど</button>
        <button type="button">ほかを えらぶ</button>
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
  const stats = root.querySelectorAll('dd');
  const values = [result.counts.great, result.counts.good, result.counts.ok, result.counts.miss, result.maxCombo];
  stats.forEach((stat, index) => { stat.textContent = number(values[index]); });

  return new Promise(resolve => {
    const [retry, select] = root.querySelectorAll('button');
    retry.addEventListener('click', () => resolve('retry'));
    select.addEventListener('click', () => resolve('select'));
  });
}
