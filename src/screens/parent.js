import { createAnalyzer } from '../library/analyzer.js';
import { decodeForAnalysis, makeMark } from '../library/audio.js';
import { importFile } from '../library/import.js';
import { makePacks, readPack } from '../library/pack.js';
import { additionQuestion, checkAddition, packReadReason, reasonText } from './song-details.js';
import { showMessage } from './songs.js';

export function starterScreen({ root, songs, starterId, effectiveId }) {
  root.innerHTML = `
    <section class="page scroll-page">
      <header class="page-heading"><h1>さいしょの曲</h1></header>
      <p class="library-note">さいしょから あそべる曲を えらんでね。</p>
      <div class="song-list" data-choices></div>
      <footer class="library-footer"><button type="button" data-back>もどる</button></footer>
    </section>`;
  const choices = root.querySelector('[data-choices]');
  const doc = root.ownerDocument;
  return new Promise(resolve => {
    function add(id, label, selected) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = 'song-button';
      button.setAttribute('aria-pressed', String(selected));
      const name = doc.createElement('strong');
      name.className = 'song-title';
      name.textContent = label;
      button.append(name);
      button.addEventListener('click', () => resolve({ id }));
      choices.append(button);
    }
    const automatic = !songs.some(song => song.id === starterId);
    add(null, 'いちばん先に 入れた曲', automatic);
    for (const song of songs) add(song.id, song.title, !automatic && song.id === effectiveId);
    if (!songs.length) {
      const empty = doc.createElement('p');
      empty.className = 'library-note';
      empty.textContent = 'まだ 曲が 入っていないよ。';
      choices.append(empty);
    }
    root.querySelector('[data-back]').addEventListener('click', () => resolve(null));
  });
}

export function removePlayerScreen({ root, players }) {
  root.innerHTML = `
    <section class="page scroll-page">
      <header class="page-heading"><h1>あそぶ子を けす</h1></header>
      <div class="library-stack" data-players></div>
      <section class="library-panel library-stack" data-confirm hidden>
        <h2></h2>
        <p class="library-note">コインや あそんだ きろくも きえます。</p>
        <button class="remove-button" type="button" data-remove>けす</button>
        <button type="button" data-cancel>やめる</button>
      </section>
      <footer class="library-footer"><button type="button" data-back>もどる</button></footer>
    </section>`;
  const list = root.querySelector('[data-players]');
  const confirm = root.querySelector('[data-confirm]');
  const remove = root.querySelector('[data-remove]');
  let selected;
  let previousButton;
  return new Promise(resolve => {
    for (const player of players) {
      const button = root.ownerDocument.createElement('button');
      button.type = 'button';
      button.className = 'song-button';
      const name = root.ownerDocument.createElement('strong');
      name.className = 'song-title';
      name.textContent = player.name;
      button.append(name);
      button.addEventListener('click', () => {
        selected = player.id;
        previousButton = button;
        confirm.querySelector('h2').textContent = player.name + 'を けしますか？';
        list.hidden = true;
        confirm.hidden = false;
        confirm.querySelector('[data-cancel]').focus();
      });
      list.append(button);
    }
    confirm.querySelector('[data-cancel]').addEventListener('click', () => {
      selected = undefined;
      confirm.hidden = true;
      list.hidden = false;
      previousButton?.focus();
    });
    remove.addEventListener('click', () => { if (selected) resolve(selected); });
    root.querySelector('[data-back]').addEventListener('click', () => resolve(null));
  });
}

export function parentGate({ root }) {
  root.innerHTML = `
    <section class="page scroll-page">
      <header class="page-heading"><h1>おうちのひと</h1></header>
      <form class="library-panel library-stack">
        <label for="parent-answer">たし算の こたえを 入れてね</label>
        <p class="parent-question" id="parent-question"></p>
        <input id="parent-answer" class="text-input" type="text" inputmode="numeric"
          autocomplete="off" aria-describedby="parent-question">
        <p class="screen-message" role="status" hidden></p>
        <button type="submit" class="primary-button">すすむ</button>
      </form>
      <footer class="library-footer"><button type="button" data-back>もどる</button></footer>
    </section>`;
  const question = additionQuestion();
  root.querySelector('#parent-question').textContent = `${question.left} ＋ ${question.right} ＝ ？`;
  const answer = root.querySelector('input');
  const status = root.querySelector('.screen-message');
  return new Promise(resolve => {
    root.querySelector('form').addEventListener('submit', event => {
      event.preventDefault();
      if (checkAddition(question, answer.value)) {
        resolve(true);
      } else {
        showMessage(status, 'もういちど たし算を してみてね。');
        answer.focus();
        answer.select();
      }
    });
    root.querySelector('[data-back]').addEventListener('click', () => resolve(false));
  });
}

function needsHomeScreen(nav) {
  const agent = nav.userAgent;
  return /iPhone/.test(agent) && /Safari\//.test(agent) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS/.test(agent) &&
    !nav.standalone && !matchMedia('(display-mode: standalone)').matches;
}

let persistenceRequested = false;
function requestPersistence() {
  if (persistenceRequested) return;
  persistenceRequested = true;
  try {
    navigator.storage?.persist?.()?.catch(() => {});
  } catch {
    // Saving can still work even when the browser cannot grant persistence.
  }
}

function libraryFailure(error) {
  return reasonText(error?.name === 'QuotaExceededError' ? 'quota' : 'storage');
}

export function parentScreen({ root, getStore, message = '' }) {
  root.innerHTML = `
    <section class="page scroll-page">
      <header class="page-heading"><h1>おうちのひと</h1></header>
      <div class="library-stack">
        <p class="library-note home-screen-tip" hidden>先にホーム画面に追加すると、曲をのこしやすくなります。Safariの共有から「ホーム画面に追加」を えらんでね。</p>
        <button type="button" class="primary-button" data-add>曲をついか</button>
        <input type="file" multiple accept="audio/*,.mp3,.m4a" data-audio hidden>
        <button type="button" data-read>曲パックを よむ</button>
        <input type="file" multiple data-pack hidden>
        <button type="button" data-export>曲パックを つくる</button>
        <button type="button" data-manage>入れた曲</button>
        <button type="button" data-calibrate>おとの ずれを なおす</button>
        <button type="button" data-starter>さいしょの曲</button>
        <button type="button" data-trial>ぜんぶの むずかしさを ためす</button>
        <button type="button" data-debug>デバッグルーム</button>
        <button type="button" data-remove-player>あそぶ子を けす</button>
      </div>
      <p class="screen-message" role="status" hidden></p>
      <button type="button" data-cancel hidden>中止する</button>
      <ul class="import-log" aria-label="読みこみの 結果"></ul>
      <footer class="library-footer"><button type="button" data-back>もどる</button></footer>
    </section>`;
  const find = selector => root.querySelector(selector);
  const log = find('.import-log');
  const status = find('.screen-message');
  const actions = [...root.querySelectorAll('button:not([data-cancel])')];
  const cancel = find('[data-cancel]');
  const analyzer = createAnalyzer();
  let cancelled = false;
  find('.home-screen-tip').hidden = !needsHomeScreen(navigator);
  showMessage(status, message);

  function addEntry(label) {
    const row = root.ownerDocument.createElement('li');
    const title = root.ownerDocument.createElement('strong');
    title.className = 'song-title';
    title.textContent = label;
    const phase = root.ownerDocument.createElement('span');
    phase.setAttribute('role', 'status');
    row.append(title, phase);
    log.append(row);
    phase.textContent = 'よみこみ中';
    return { title, phase };
  }

  cancel.addEventListener('click', () => {
    cancelled = true;
    cancel.disabled = true;
    analyzer.stop();
    showMessage(status, '中止しています。');
  });

  async function addAudio(file, store, { title, phase }) {
    let reason;
    let mark;
    let chartTools;
    try {
      chartTools = await import('../analyze/index.js');
    } catch {
      phase.textContent = cancelled ? '中止しました' : reasonText('analysis-unavailable');
      return;
    }
    const result = await importFile(file, {
      decode: async bytes => {
        if (cancelled) throw new Error();
        return decodeForAnalysis(bytes);
      },
      analyze: async (pcm, rate) => {
        if (cancelled) throw new Error();
        phase.textContent = 'しらべ中';
        // importFile computes its mark after analyze(), when the transferred PCM is detached.
        mark = makeMark(pcm, rate);
        try {
          return await analyzer.analyze(pcm);
        } catch (error) {
          reason = error.code;
          throw error;
        }
      },
      pickHighlight: chartTools.pickHighlight,
      makeCharts(analysis, options) {
        try {
          return chartTools.makeCharts(analysis, options);
        } catch (error) {
          reason = 'charts';
          throw error;
        }
      },
      store: {
        get: id => store.get(id),
        async add(song, blob) {
          if (cancelled) throw new Error();
          try {
            await store.add({ ...song, mark }, blob);
          } catch (error) {
            if (error?.name === 'QuotaExceededError') reason = 'quota';
            throw error;
          }
        },
      },
    });
    if (result.status === 'ready') {
      title.textContent = result.song.title;
      phase.textContent = 'できた';
    } else {
      phase.textContent = cancelled ? '中止しました' : reasonText(reason ?? result.reason ?? result.status);
    }
  }

  async function addPack(file, store, { phase }) {
    let entries;
    try {
      entries = await readPack(file);
    } catch (error) {
      phase.textContent = cancelled ? '中止しました' : reasonText(packReadReason(error));
      return;
    }
    phase.textContent = '中の曲を 保存しています';
    for (const { song, blob } of entries) {
      if (cancelled) break;
      const entry = addEntry(song.title);
      try {
        const existing = await store.get(song.id);
        if (cancelled) {
          entry.phase.textContent = '中止しました';
          break;
        }
        if (existing) {
          entry.phase.textContent = reasonText('duplicate');
          continue;
        }
        await store.add(song, blob);
        entry.phase.textContent = 'できた';
      } catch (error) {
        entry.phase.textContent = error?.name === 'ConstraintError' && await store.get(song.id).catch(() => false)
          ? reasonText('duplicate') : libraryFailure(error);
      }
    }
    phase.textContent = cancelled ? '中止しました' : 'よみこみが おわりました';
  }

  async function importSelection(input, add) {
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    requestPersistence();
    cancelled = false;
    for (const button of actions) button.disabled = true;
    cancel.hidden = false;
    cancel.disabled = false;
    showMessage(status, '');
    log.replaceChildren();
    try {
      const store = await getStore();
      for (const file of files) {
        if (cancelled) break;
        await add(file, store, addEntry(file.name));
      }
    } catch (error) {
      showMessage(status, libraryFailure(error));
    } finally {
      analyzer.stop();
      cancel.hidden = true;
      for (const button of actions) button.disabled = false;
      if (cancelled) showMessage(status, 'よみこみを 中止しました。保存できた曲は のこっています。');
    }
  }

  const audioInput = find('[data-audio]');
  const packInput = find('[data-pack]');
  find('[data-add]').addEventListener('click', () => audioInput.click());
  find('[data-read]').addEventListener('click', () => packInput.click());
  audioInput.addEventListener('change', () => importSelection(audioInput, addAudio));
  packInput.addEventListener('change', () => importSelection(packInput, addPack));

  return new Promise(resolve => {
    for (const action of ['back', 'export', 'manage', 'calibrate', 'starter', 'trial', 'debug', 'remove-player']) {
      find(`[data-${action}]`).addEventListener('click', () => resolve(action));
    }
  });
}

export function packExportScreen({ root, store, songs }) {
  root.innerHTML = `
    <section class="page scroll-page">
      <header class="page-heading"><h1>曲パックを つくる</h1></header>
      <div class="library-panel library-stack">
        <p class="library-note">自分のGoogleドライブに おいてね。ほかの人には わたさないでね。</p>
        <p data-progress role="status"></p>
        <button type="button" class="primary-button" data-share disabled>ファイルで 保存する</button>
        <button type="button" data-download hidden>ファイルで 保存する</button>
        <button type="button" data-next hidden>つぎの 曲パック</button>
        <p class="screen-message" role="status" hidden></p>
      </div>
      <footer class="library-footer"><button type="button" data-back>もどる</button></footer>
    </section>`;
  const find = selector => root.querySelector(selector);
  const share = find('[data-share]');
  const download = find('[data-download]');
  const next = find('[data-next]');
  const back = find('[data-back]');
  const progress = find('[data-progress]');
  const status = find('.screen-message');
  const total = Math.ceil(songs.length / 10);
  let index = 0;
  let file;
  let canShare = false;
  let closed = false;

  async function prepare() {
    file = undefined;
    share.disabled = true;
    download.hidden = true;
    next.hidden = true;
    showMessage(status, '');
    progress.textContent = '曲パックを つくっています';
    try {
      const group = await Promise.all(songs.slice(index * 10, index * 10 + 10).map(song => store.get(song.id)));
      if (closed) return;
      const packs = makePacks(group, id => store.file(id));
      const { value } = await packs.next();
      await packs.return();
      if (closed) return;
      file = new File([value.blob], `rhythm-${index + 1}.kyoku`, { type: 'application/octet-stream' });
      try {
        canShare = typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [file] });
      } catch {
        canShare = false;
      }
      share.textContent = canShare ? '曲パックを わたす' : 'ファイルで 保存する';
      progress.textContent = `${total}こ 中 ${index + 1}こ目の 曲パック`;
      share.disabled = false;
    } catch (error) {
      if (closed) return;
      progress.textContent = '';
      showMessage(status, error?.name === 'QuotaExceededError' ? reasonText('quota') : reasonText('pack-write'));
      if (index + 1 < total) next.hidden = false;
    }
  }

  async function deliver(useShare) {
    if (!file || share.disabled) return;
    share.disabled = true;
    download.disabled = true;
    showMessage(status, '');
    try {
      if (useShare) {
        await navigator.share({ files: [file] });
      } else {
        const url = URL.createObjectURL(file);
        try {
          const link = root.ownerDocument.createElement('a');
          link.href = url;
          link.download = file.name;
          root.append(link);
          try { link.click(); } finally { link.remove(); }
        } finally {
          setTimeout(() => URL.revokeObjectURL(url), 30_000);
        }
      }
      if (closed) return;
      progress.textContent = useShare ? '曲パックを わたしました。' : 'ファイルの 保存を はじめました。';
      if (index + 1 < total) next.hidden = false;
    } catch (error) {
      if (closed || error?.name === 'AbortError') return;
      showMessage(status, reasonText(error?.name === 'QuotaExceededError' ? 'quota' : useShare ? 'share' : 'download'));
      if (useShare) download.hidden = false;
    } finally {
      share.disabled = false;
      download.disabled = false;
    }
  }

  share.addEventListener('click', () => deliver(canShare));
  download.addEventListener('click', () => deliver(false));
  next.addEventListener('click', () => {
    if (share.disabled && file) return;
    index++;
    prepare();
  });
  if (total) prepare();
  else {
    progress.textContent = 'まだ 曲が 入っていないよ。';
    share.hidden = true;
  }
  return new Promise(resolve => back.addEventListener('click', () => {
    closed = true;
    file = undefined;
    resolve();
  }));
}
