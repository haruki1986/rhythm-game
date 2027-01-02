import { createGachaSound, loadGachaAudio } from '../audio/gacha-sound.js';
import { odds } from '../game/gacha.js';
import { createShow } from '../game/gacha-show.js';
import { getItem, ITEMS } from '../game/items.js';
import { rarityNames, rarityOf } from '../game/rarity.js';
import { GACHA, PRACTICE_ID } from '../game/rules.js';
import { createGachaStage, preloadGachaArt } from '../play/gacha-stage.js';
import { createHero, preloadHero } from '../play/hero.js';
import { itemArt, itemGroups, rarityMark } from './item-art.js';
import { showMessage, songJacket } from './songs.js';

const heading = `<header class="page-heading collect-heading">
  <h1>ガチャ</h1><span class="sound-wave" aria-hidden="true"></span><span class="coin-count"></span>
</header>`;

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

export function gachaScreen({ root, player, songIds, songTitles, starterId, onDraw, message = '', context, unlock }) {
  loadGachaAudio(context);
  preloadGachaArt(root.ownerDocument, player.hero);
  root.innerHTML = `
    <section class="page scroll-page collect-page gacha-page">
      ${heading}
      <div class="gacha-stage" aria-hidden="true"><i class="gacha-light"></i></div>
      <button class="primary-button neon-button" type="button" data-draw>まわす ${GACHA.cost}コイン</button>
      <p class="screen-message" role="status" hidden></p>
      <p class="library-note" data-guarantee hidden></p>
      <footer class="library-footer">
        <button type="button" data-details aria-expanded="false" aria-controls="gacha-details">出るもの</button>
        <button type="button" data-back>もどる</button>
      </footer>
      <section class="library-panel gacha-details" id="gacha-details" hidden>
        <p data-odds></p>
        <p>レア度は 演出の ちがいで、出やすさは おなじだよ</p>
        <dl></dl>
        <div class="gacha-catalog"></div>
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
  const dl = find('dl');
  const catalog = find('.gacha-catalog');
  const songs = data.groups.at(-1).ids;
  for (const tier of Object.keys(rarityNames)) {
    const isSong = tier === 'song';
    const entries = isSong ? songs : ITEMS.filter(item => item.rarity === tier);
    const owned = new Set(isSong ? player.songs : player.items);
    const term = doc.createElement('dt');
    const count = doc.createElement('dd');
    term.append(rarityMark(doc, tier));
    count.textContent = entries.filter(entry => owned.has(isSong ? entry : entry.id)).length + ' / ' + entries.length;
    dl.append(term, count);
    if (!entries.length) continue;
    const list = doc.createElement('ul');
    list.setAttribute('aria-label', rarityNames[tier]);
    for (const entry of entries) {
      const id = isSong ? entry : entry.id;
      const known = owned.has(id);
      const row = doc.createElement('li');
      row.append(known ? (isSong ? songTitles?.get(id) ?? '曲' : entry.name) : '？',
        rarityMark(doc, tier, { starsOnly: !known }));
      list.append(row);
    }
    catalog.append(list);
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
      unlock?.();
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

function playPreview(context, { buffer, at }) {
  const length = Math.min(8, buffer.duration - at);
  if (!(length > 0) || !(at >= 0)) return null;
  const now = context.currentTime;
  const fade = Math.min(.4, length / 2);
  const source = context.createBufferSource();
  const gain = context.createGain();
  source.buffer = buffer;
  source.connect(gain);
  gain.connect(context.destination);
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(.5, now + fade);
  gain.gain.setValueAtTime(.5, now + length - fade);
  gain.gain.linearRampToValueAtTime(0, now + length);
  function disconnect() {
    source.disconnect();
    gain.disconnect();
  }
  source.onended = disconnect;
  source.start(now, at, length);
  return () => {
    source.onended = null;
    if (context.currentTime < now + length) source.stop();
    disconnect();
  };
}

export function localGachaPreview({ hostname, search }) {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(hostname)) return null;
  const params = new URLSearchParams(search);
  const tier = params.get('gacha');
  if (!Object.hasOwn(rarityNames, tier)) return null;
  const at = params.get('t')?.trim();
  const result = tier === 'song' ? { type: 'song', id: PRACTICE_ID } : {
    type: 'item',
    id: { normal: 'shoes-high-tops', rare: 'shoes-platform-sneakers', super: 'shoes-glow-sneakers' }[tier],
  };
  return {
    result: { ...result, duplicate: params.get('dup') === '1', refund: 0 },
    hero: params.get('hero') === 'yura' ? 'yura' : undefined,
    random: () => params.get('promoted') === '1' ? 0 : 1,
    stillAt: at && Number.isFinite(Number(at)) ? Math.max(0, Number(at)) : undefined,
  };
}

export async function showLocalGachaPreview({ root, practice, player, context, loadPreview }) {
  const win = root.ownerDocument.defaultView;
  const preview = localGachaPreview(win.location);
  if (!preview) return;
  const song = preview.result.type === 'song' ? practice : undefined;
  let action;
  do {
    action = await gachaPrizeScreen({ root, ...preview, song, player, context, loadPreview });
  } while (action === 'again');
  const url = new URL(win.location.href);
  for (const key of ['gacha', 'promoted', 't', 'dup', 'hero']) url.searchParams.delete(key);
  win.history.replaceState(win.history.state, '', url);
}

export function gachaPrizeScreen({
  root, result, song, player, context, loadPreview, random = Math.random, stillAt, hero: heroId = player.hero,
}) {
  const tier = rarityOf(result);
  const show = createShow({ tier, duplicate: result.duplicate, hero: heroId, random });
  preloadGachaArt(root.ownerDocument, heroId);
  root.innerHTML = `
    <section class="page collect-page gacha-page gacha-prize rarity-${tier}">
      <canvas class="gacha-venue" aria-hidden="true"></canvas>
      <div class="prize-heading" hidden>
        ${heading}
        <div class="prize-band" hidden></div>
      </div>
      <div class="prize-visual">
        <canvas class="prize-hero" aria-hidden="true" hidden></canvas>
        <div class="prize-art" aria-hidden="true" hidden></div>
      </div>
      <button class="gacha-flash" type="button" aria-label="ひかりの えんしゅつを とばす">とばす</button>
      <div class="prize-result" hidden>
        <section class="library-panel prize-panel" aria-live="polite">
          <h2 class="song-title"></h2>
          <p class="library-note" data-duplicate hidden></p>
        </section>
        <div class="library-stack prize-actions">
          <button class="primary-button neon-button" type="button" data-use>きてみる</button>
          <button type="button" data-again>ガチャへ</button>
          <button type="button" data-back>もどる</button>
        </div>
      </div>
    </section>`;
  const find = selector => root.querySelector(selector);
  const page = find('.gacha-prize');
  const flash = find('.gacha-flash');
  const art = find('.prize-art');
  const band = find('.prize-band');
  const heroCanvas = find('.prize-hero');
  const item = result.type === 'item' ? getItem(result.id) : null;
  const use = find('[data-use]');
  const again = find('[data-again]');
  const actions = [[use, 'use'], [again, 'again'], [find('[data-back]'), 'back']];
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const motion = win.matchMedia('(prefers-reduced-motion: reduce)');
  const frozen = Number.isFinite(stillAt);
  if (tier !== 'normal') preloadHero(heroId).catch(() => {});
  const stage = createGachaStage(find('.gacha-venue'), () => {
    if (frozen || motion.matches || !frame) redraw();
  }, heroId);
  const sound = createGachaSound(context);
  const events = new AbortController();
  const { signal } = events;
  const now = () => win.performance.now();
  const startedAt = now();
  const silhouetteAt = show.beats[7].at;
  let finish;
  const choice = new Promise(resolve => { finish = resolve; });
  let revealedAt = null;
  let frame = 0;
  let unlockTimer = 0;
  let ended = false;
  let paused = false;
  let away = false;
  let hero;
  let preview;
  let stopPreview;
  let previewCancelled = false;
  let previewAt = 0;

  find('.coin-count').textContent = player.coins.toLocaleString('ja-JP') + ' コイン';
  find('h2').textContent = item?.name ?? song?.title ?? '曲';
  art.innerHTML = item ? itemArt(item) : `<span class="song-jacket">${songJacket(result.id)}</span>`;
  if (rarityNames[tier]) {
    const label = doc.createElement('span');
    label.className = 'prize-rarity';
    label.append(rarityMark(doc, tier));
    band.append(label);
  }
  if (!result.duplicate) {
    const label = doc.createElement('span');
    label.className = 'prize-new';
    label.textContent = 'NEW';
    band.append(label);
  }
  use.hidden = !item && !song;
  if (!item) use.textContent = 'あそぶ';
  showMessage(find('[data-duplicate]'), result.duplicate ?
    `もっているよ。${result.refund}コイン もどったよ` : '');

  function previewIfReady() {
    if (!preview || paused || ended || previewCancelled || revealedAt === null || context?.state !== 'running') return;
    const wait = previewAt - now();
    if (wait > 0) {
      win.setTimeout(previewIfReady, wait + 5);
      return;
    }
    sound.fadeMusic();
    try {
      stopPreview = playPreview(context, preview);
    } catch { /* A preview is optional. */ }
    preview = null;
  }

  function showHero() {
    if (tier === 'normal' || hero || paused) return;
    heroCanvas.hidden = false;
    hero = createHero(heroCanvas, { hero: heroId, framing: 'bust', mood: 1 });
    if (!page.classList.contains('prize-still')) hero.start();
  }

  function unveil(time, quiet = false) {
    if (revealedAt !== null) return;
    revealedAt = time;
    previewAt = quiet ? time : time + 3200;
    if (quiet || motion.matches || frozen) page.classList.add('prize-still');
    page.classList.add('gacha-revealed');
    flash.hidden = true;
    art.hidden = false;
    band.hidden = !band.childElementCount;
    find('.prize-heading').hidden = false;
    find('.prize-result').hidden = false;
    showHero();
    unlockTimer = win.setTimeout(() => {
      for (const [button] of actions) button.disabled = false;
      if (!paused && (doc.activeElement === doc.body || doc.activeElement === flash)) {
        (use.hidden ? again : use).focus({ preventScroll: true });
      }
    }, 400);
    previewIfReady();
  }

  function draw(time) {
    const still = motion.matches || (revealedAt !== null && page.classList.contains('prize-still'));
    let t = (time - startedAt) / 1000;
    if (frozen) t = stillAt;
    if (revealedAt !== null) {
      const age = still ? 2 : Math.max(0, time - revealedAt) / 1000;
      t = frozen ? Math.max(show.revealAt, stillAt) : show.revealAt + age;
    }
    stage.draw(show, t, { still });
    if (revealedAt === null && t >= silhouetteAt) {
      art.hidden = false;
      if (tier === 'song') {
        const angle = -73 + 65 * Math.min(1, (t - silhouetteAt) / (show.revealAt - silhouetteAt));
        art.style.setProperty('--jacket-turn', angle + 'deg');
      }
    }
    return t;
  }

  function tick(time) {
    frame = 0;
    if (paused || ended) return;
    if (revealedAt === null && (time - startedAt) / 1000 >= show.revealAt) unveil(time);
    const t = draw(time);
    if (revealedAt === null || t < show.duration) frame = win.requestAnimationFrame(tick);
  }

  function redraw() {
    if (paused || ended) return;
    stage.resize();
    draw(now());
  }

  function skip() {
    const time = now();
    if (paused || revealedAt !== null) return;
    sound.skip();
    unveil(time);
    draw(time);
  }

  function stopActivity() {
    win.cancelAnimationFrame(frame);
    frame = 0;
    sound.dispose();
    cancelPreview();
    hero?.dispose();
    hero = null;
  }

  function cancelPreview() {
    previewCancelled = true;
    preview = null;
    stopPreview?.();
    stopPreview = null;
  }

  function checkVisibility() {
    if (!root.contains(page)) {
      close('back');
      return;
    }
    const hidden = doc.hidden || away || Boolean(root.inert);
    if (hidden === paused) return;
    paused = hidden;
    if (paused) {
      stopActivity();
    } else {
      page.classList.add('prize-still');
      unveil(now(), true);
      showHero();
      redraw();
    }
  }

  const observer = new win.MutationObserver(checkVisibility);
  observer.observe(root, { childList: true, attributes: true, attributeFilter: ['inert'] });
  const resize = new win.ResizeObserver(redraw);
  resize.observe(page);

  function close(action) {
    if (ended) return;
    ended = true;
    stopActivity();
    win.clearTimeout(unlockTimer);
    events.abort();
    observer.disconnect();
    resize.disconnect();
    stage.dispose();
    finish(action);
  }

  for (const [button, action] of actions) {
    button.disabled = true;
    button.addEventListener('click', () => {
      if (revealedAt !== null && !paused && now() - revealedAt >= 400) close(action);
    }, { signal });
  }
  // The event that skips cannot also activate a result button.
  page.addEventListener('click', skip, { signal });
  doc.addEventListener('visibilitychange', checkVisibility, { signal });
  win.addEventListener('pagehide', () => { away = true; checkVisibility(); }, { signal });
  win.addEventListener('pageshow', () => { away = false; checkVisibility(); }, { signal });
  motion.addEventListener('change', () => {
    if (!motion.matches || paused) return;
    cancelPreview();
    win.cancelAnimationFrame(frame);
    frame = 0;
    sound.skip({ short: true });
    if (revealedAt === null) {
      unveil(now(), true);
    }
    page.classList.add('prize-still');
    hero?.dispose();
    hero = null;
    showHero();
    redraw();
  }, { signal });

  checkVisibility();
  if (!paused) {
    if (motion.matches || (frozen && stillAt >= show.revealAt)) unveil(startedAt, true);
    if (!frozen) sound.play(show, { immediate: motion.matches });
    redraw();
    if (!motion.matches && !frozen) frame = win.requestAnimationFrame(tick);
    if (revealedAt === null) flash.focus({ preventScroll: true });
  }
  if (tier === 'song' && loadPreview && !frozen && !motion.matches) {
    Promise.resolve().then(loadPreview).then(loaded => {
      if (ended || previewCancelled) return;
      preview = loaded;
      previewIfReady();
    }).catch(() => { /* The result appears even if the song cannot be read. */ });
  }
  return choice;
}
