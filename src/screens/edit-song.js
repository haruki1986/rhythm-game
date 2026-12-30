import { prepareSong } from '../library/audio.js';
import { formatTime, moveBar, reasonText } from './song-details.js';
import { showMessage } from './songs.js';

const PREVIEW_SECONDS = 8;

export function editSongScreen({ root, engine, store, song, makeCharts, pickHighlight, message = '' }) {
  root.innerHTML = `
    <section class="page scroll-page">
      <header class="page-heading"><p>入れた曲</p><h1 class="song-title"></h1></header>
      <form class="library-stack">
        <div class="library-panel library-stack">
          <label class="song-field">題<input class="text-input" name="title" type="text" dir="auto"></label>
          <label class="song-field">歌手<input class="text-input" name="artist" type="text" dir="auto"></label>
        </div>
        <div class="library-panel library-stack">
          <fieldset>
            <legend>長さ</legend>
            <div class="song-choices two-options">
              <label><input type="radio" name="length" value="short"><span>みじかく</span></label>
              <label><input type="radio" name="length" value="full"><span>ぜんぶ</span></label>
            </div>
          </fieldset>
          <div class="library-stack">
            <h2 class="field-heading" id="start-position">始まりの 位置</h2>
            <div class="position-controls" role="group" aria-labelledby="start-position">
              <button type="button" data-before>前へ</button>
              <output data-start></output>
              <button type="button" data-after>後ろへ</button>
            </div>
            <button type="button" data-preview>きいてみる</button>
          </div>
        </div>
        <div class="library-panel library-stack">
          <fieldset>
            <legend>はやさ</legend>
            <div class="song-choices">
              <label><input type="radio" name="tempo" value="0.5"><span>半分</span></label>
              <label><input type="radio" name="tempo" value="1"><span>そのまま</span></label>
              <label><input type="radio" name="tempo" value="2"><span>2ばい</span></label>
            </div>
          </fieldset>
          <fieldset>
            <legend>おんぷ</legend>
            <div class="song-choices">
              <label><input type="radio" name="density" value="-1"><span>少なめ</span></label>
              <label><input type="radio" name="density" value="0"><span>ふつう</span></label>
              <label><input type="radio" name="density" value="1"><span>多め</span></label>
            </div>
          </fieldset>
        </div>
        <p class="screen-message" role="status" hidden></p>
        <button type="submit" class="primary-button">保存する</button>
        <button type="button" data-try>ためしに たたく</button>
      </form>
      <footer class="library-footer">
        <button type="button" data-back>もどる</button>
        <button type="button" class="remove-button" data-remove>けす</button>
      </footer>
    </section>`;
  const doc = root.ownerDocument;
  const view = doc.defaultView;
  const find = selector => root.querySelector(selector);
  const form = find('form');
  const heading = find('h1');
  const status = find('.screen-message');
  const before = find('[data-before]');
  const after = find('[data-after]');
  const preview = find('[data-preview]');
  const trial = find('[data-try]');
  const { title, artist, length, tempo, density } = Object.fromEntries(
    ['title', 'artist', 'length', 'tempo', 'density'].map(name => [name, form.elements.namedItem(name)]),
  );
  const analysis = { ...song.analysis, duration: Math.min(song.duration, song.analysis.duration) };
  const highlight = pickHighlight(analysis);
  const shortDuration = highlight.end - highlight.start;
  let shortStart = song.options.length === 'short' && song.options.start <= analysis.duration - 20
    ? song.options.start : highlight.start;
  let busy = false;
  let preparing = false;
  let source;
  let previewRun = 0;
  let closed = false;

  heading.textContent = title.value = song.title;
  artist.value = song.artist;
  length.value = song.options.length;
  tempo.value = String(song.options.tempo);
  density.value = String(song.options.density);
  showMessage(status, message);

  const startTime = () => length.value === 'full' ? 0 : shortStart;

  function refreshPosition() {
    const full = length.value === 'full';
    find('[data-start]').textContent = formatTime(startTime());
    before.disabled = busy || full || moveBar(analysis, shortStart, -1) === shortStart;
    after.disabled = busy || full || moveBar(analysis, shortStart, 1) === shortStart;
  }

  function resetPreview() {
    preview.textContent = 'きいてみる';
    preview.disabled = busy || preparing;
  }

  function stopPreview() {
    previewRun++;
    if (source) {
      source.onended = null;
      source.stop();
      source.disconnect();
      source = undefined;
    }
    resetPreview();
  }

  async function listen() {
    if (source) {
      stopPreview();
      return;
    }
    if (busy || preparing) return;
    const run = ++previewRun;
    const start = startTime();
    const duration = Math.min(PREVIEW_SECONDS, analysis.duration - start);
    preparing = true;
    resetPreview();
    showMessage(status, '音を よみこんでいます');
    try {
      if (!await engine.unlock()) throw new Error();
      if (run !== previewRun) return;
      const blob = await store.file(song.id);
      if (run !== previewRun) return;
      const context = engine.context;
      const { buffer } = await prepareSong({
        context, blob, song: { ...song, options: { start }, charts: { easy: { duration } } },
      });
      if (run !== previewRun) return;
      if (doc.hidden || context.state !== 'running') {
        showMessage(status, 'もういちど きいてみてね。');
        return;
      }
      source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.start();
      source.onended = () => {
        source.disconnect();
        source = undefined;
        resetPreview();
      };
      showMessage(status, '');
    } catch {
      if (run === previewRun) {
        if (source) {
          source.disconnect();
          source = undefined;
        }
        showMessage(status, '音を ならせませんでした。もういちど ためしてね。');
      }
    } finally {
      preparing = false;
      resetPreview();
      if (source) preview.textContent = '音を とめる';
    }
  }

  function interrupt() {
    const wasPreparing = preparing;
    stopPreview();
    if (wasPreparing) showMessage(status, '');
  }

  function onVisibility() {
    if (doc.hidden) interrupt();
  }
  doc.addEventListener('visibilitychange', onVisibility);
  view.addEventListener('pagehide', interrupt);
  const offInterrupted = engine.onInterrupted(interrupt);
  const landscape = view.matchMedia('(orientation: landscape) and (max-height: 600px)');
  const onRotate = () => { if (landscape.matches) interrupt(); };
  landscape.addEventListener('change', onRotate);

  function setBusy(value) {
    busy = value;
    for (const control of form.elements) {
      if ('disabled' in control) control.disabled = value;
    }
    find('[data-back]').disabled = find('[data-remove]').disabled = value;
    refreshPosition();
    resetPreview();
  }

  async function save() {
    const nextTitle = title.value.trim();
    if (!nextTitle) {
      showMessage(status, '曲の 題を 入れてね。');
      title.focus();
      return false;
    }
    const options = { length: length.value, start: startTime(), tempo: Number(tempo.value), density: Number(density.value) };
    const nextArtist = artist.value.trim();
    const changed = Object.keys(options).some(key => options[key] !== song.options[key]);
    if (!changed && nextTitle === song.title && nextArtist === song.artist) return true;
    interrupt();
    setBusy(true);
    let charts;
    try {
      const end = options.length === 'full' ? analysis.duration : Math.min(analysis.duration, options.start + shortDuration);
      charts = makeCharts(analysis, { ...options, end });
    } catch {
      showMessage(status, reasonText('charts'));
      setBusy(false);
      return false;
    }
    try {
      const updated = { ...song, title: nextTitle, artist: nextArtist, options, charts };
      await store.update(updated);
      song = updated;
      heading.textContent = title.value = nextTitle;
      artist.value = nextArtist;
      return true;
    } catch (error) {
      showMessage(status, reasonText(error?.name === 'QuotaExceededError' ? 'quota' : 'storage'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  for (const [button, direction] of [[before, -1], [after, 1]]) {
    button.addEventListener('click', () => {
      interrupt();
      shortStart = moveBar(analysis, shortStart, direction);
      refreshPosition();
    });
  }
  form.addEventListener('change', event => {
    if (event.target.name === 'length') {
      interrupt();
      refreshPosition();
    }
  });
  preview.addEventListener('click', listen);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!busy && await save() && !closed) showMessage(status, '保存しました。');
  });
  refreshPosition();

  return new Promise(resolve => {
    function close(action) {
      closed = true;
      stopPreview();
      offInterrupted();
      doc.removeEventListener('visibilitychange', onVisibility);
      view.removeEventListener('pagehide', interrupt);
      landscape.removeEventListener('change', onRotate);
      resolve({ action, title: song.title });
    }
    trial.addEventListener('click', async () => {
      if (!busy && await save() && !closed) close('trial');
    });
    find('[data-back]').addEventListener('click', () => close('back'));
    find('[data-remove]').addEventListener('click', async () => {
      if (!view.confirm('この曲を けしますか？')) return;
      interrupt();
      setBusy(true);
      try {
        await store.remove(song.id);
        close('removed');
      } catch (error) {
        showMessage(status, reasonText(error?.name === 'QuotaExceededError' ? 'quota' : 'storage'));
        setBusy(false);
      }
    });
  });
}
