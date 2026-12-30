import { decodeForAnalysis, makeMark } from './audio.js';
import { openStore } from './store.js';
import { hasProtectedAudio, readTags } from './tags.js';

const analysisRate = 22050;
const error = reason => ({ status: 'error', reason });

export async function songId(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function importFile(file, deps = {}) {
  const { decode = decodeForAnalysis } = deps;
  const type = file.type || (/\.m4a$/i.test(file.name) ? 'audio/mp4' : 'audio/mpeg');
  let data, id, copy;
  try {
    data = await file.arrayBuffer();
    const bytes = new Uint8Array(data);
    if (hasProtectedAudio(bytes)) return error('protected');
    id = await songId(bytes);
    // Files picked from cloud storage can become unreadable later, so keep our own copy.
    copy = new Blob([data], { type });
  } catch {
    return error('unreadable');
  }

  let store;
  try {
    store = deps.store ?? await openStore();
    if (await store.get(id)) return { status: 'duplicate', id };
  } catch {
    return error('storage');
  }

  let song;
  try {
    // Web Audio may detach the input buffer during decoding.
    const { title, artist } = readTags(new Uint8Array(data), file.name);
    const pcm = await decode(data);
    if (!(pcm instanceof Float32Array)) return error('unreadable');
    const duration = pcm.length / analysisRate;
    if (duration < 20) return error('short');
    if (duration > 600) return error('long');
    if (!pcm.some(sample => Math.abs(sample) > 0.00001)) return error('silent');

    let { analyze, makeCharts, pickHighlight } = deps;
    if (!analyze || !makeCharts || !pickHighlight) {
      const modules = await import('../analyze/index.js');
      analyze ??= modules.analyze;
      makeCharts ??= modules.makeCharts;
      pickHighlight ??= modules.pickHighlight;
    }
    const analysis = await analyze(pcm, analysisRate);
    const { start, end } = pickHighlight(analysis);
    const options = { length: 'short', start, tempo: 1, density: 0 };
    const charts = makeCharts(analysis, { start, end, tempo: options.tempo, density: options.density });
    song = { id, title, artist, type, duration, analysis, options, charts,
      mark: makeMark(pcm, analysisRate), addedAt: Date.now() };
  } catch {
    return error('unreadable');
  }

  try {
    await store.add(song, copy);
    return { status: 'ready', song };
  } catch (failure) {
    if (failure?.name === 'ConstraintError') {
      try {
        if (await store.get(id)) return { status: 'duplicate', id };
      } catch {
        return error('storage');
      }
    }
    return error('storage');
  }
}
