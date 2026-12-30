import { validateChart } from '../logic/chart.js';
import { DIFFICULTIES } from '../logic/difficulty.js';
import { songId } from './import.js';

const magic = 'RHYTHMP1';
const prefixSize = 12;
const maxHeader = 10 * 1024 * 1024;
const maxSongs = 10;
const typedArrays = new Map([
  Uint8Array, Uint8ClampedArray, Int8Array, Uint16Array, Int16Array,
  Uint32Array, Int32Array, Float32Array, Float64Array,
].map(type => [type.name, type]));
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

const record = value => value !== null && typeof value === 'object' &&
  Object.getPrototypeOf(value) === Object.prototype;
const finiteBetween = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const validMime = value => typeof value === 'string' && /^[\x20-\x7e]*$/.test(value);
const numericView = value => ArrayBuffer.isView(value) && typedArrays.has(value.constructor.name);

function encodeValue(key, value) {
  if (!numericView(value)) return value;
  const bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return { $typedArray: value.constructor.name, bytes: btoa(binary) };
}

function decodeValue(key, value) {
  if (!record(value) || !Object.hasOwn(value, '$typedArray')) return value;
  const Type = typedArrays.get(value.$typedArray);
  if (!Type || typeof value.bytes !== 'string') throw new TypeError();
  const binary = atob(value.bytes);
  const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
  return new Type(bytes.buffer);
}

function validateSong(song) {
  if (!record(song) || typeof song.id !== 'string' || !/^[a-f0-9]{64}$/.test(song.id) ||
      typeof song.title !== 'string' || typeof song.artist !== 'string' || !validMime(song.type) ||
      !finiteBetween(song.duration, 20, 600) || !Number.isFinite(song.addedAt)) {
    throw new Error('曲パックの曲の情報が正しくありません。');
  }

  const { options, analysis, mark } = song;
  if (!record(options) || !['short', 'full'].includes(options.length) ||
      !finiteBetween(options.start, 0, song.duration) || ![0.5, 1, 2].includes(options.tempo) ||
      ![-1, 0, 1].includes(options.density) || !record(analysis) || analysis.version !== 1 ||
      !finiteBetween(analysis.duration, 20, 600) || !Number.isFinite(analysis.bpm) || analysis.bpm <= 0 ||
      !Number.isFinite(analysis.offset) || !finiteBetween(analysis.confidence, 0, 1) ||
      !(numericView(analysis.cells) || (record(analysis.cells) && Object.values(analysis.cells).every(numericView)))) {
    throw new Error('曲パックの曲の情報が正しくありません。');
  }
  if (mark !== null && (!record(mark) || !Number.isInteger(mark.start) ||
      !finiteBetween(mark.start, -1500, song.duration * 1000) || !(mark.shape instanceof Float32Array) ||
      mark.shape.length !== 3001 || !mark.shape.every(value => Number.isFinite(value) && value >= 0))) {
    throw new Error('曲パックの音のずれを測る印が正しくありません。');
  }

  const duration = song.charts?.easy?.duration;
  const available = song.duration - options.start + 1e-6;
  if (!finiteBetween(duration, Number.EPSILON, available)) {
    throw new Error('曲パックの譜面の長さが正しくありません。');
  }
  for (const { id, lanes } of DIFFICULTIES) {
    const chart = song.charts?.[id];
    if (!record(chart) || chart.lanes !== lanes || chart.duration !== duration ||
        !boundedOverlap(chart.notes) || validateChart(chart).length) {
      throw new Error('曲パックの譜面が正しくありません。');
    }
  }
}

// Reject dense overlap before the shared validator compares notes in each lane.
function boundedOverlap(notes) {
  if (!Array.isArray(notes)) return false;
  let latest = -Infinity, second = -Infinity, previous = -Infinity;
  for (const note of notes) {
    if (!record(note) || !Number.isFinite(note.t) || note.t < previous || note.t <= second) return false;
    const end = note.type === 'tap' ? note.t : note.end;
    if (!Number.isFinite(end) || end < note.t || (note.type === 'tap' && note.end !== undefined)) return false;
    second = end > latest ? latest : Math.max(second, end);
    latest = Math.max(latest, end);
    previous = note.t;
  }
  return true;
}

export async function* makePacks(songs, getFile) {
  for (let start = 0; start < songs.length; start += maxSongs) {
    const entries = [];
    const files = [];
    for (const song of songs.slice(start, start + maxSongs)) {
      validateSong(song);
      const blob = await getFile(song.id);
      if (!(blob instanceof Blob) || blob.size === 0) throw new Error('曲パックに入れる音のファイルが見つかりません。');
      entries.push({ song, size: blob.size, type: blob.type });
      files.push(blob);
    }
    const header = encoder.encode(JSON.stringify({ songs: entries }, encodeValue));
    if (header.byteLength > maxHeader) throw new Error('曲パックの見出しが大きすぎます。');

    const prefix = new Uint8Array(prefixSize);
    prefix.set(encoder.encode(magic));
    new DataView(prefix.buffer).setUint32(8, header.byteLength, true);
    yield { name: `rhythm-${start / maxSongs + 1}.kyoku`, blob: new Blob([prefix, header, ...files]) };
  }
}

export async function readPack(blob) {
  if (blob.size < prefixSize) throw new Error('曲パックの形式が正しくありません。');
  const prefix = await blob.slice(0, prefixSize).arrayBuffer();
  if (new Uint8Array(prefix, 0, 8).some((byte, index) => byte !== magic.charCodeAt(index))) {
    throw new Error('曲パックの形式が正しくありません。');
  }
  const length = new DataView(prefix).getUint32(8, true);
  let offset = prefixSize + length;
  if (length === 0 || length > maxHeader || offset > blob.size) {
    throw new Error('曲パックの見出しの長さが正しくありません。');
  }
  let header;
  try {
    header = JSON.parse(decoder.decode(await blob.slice(prefixSize, offset).arrayBuffer()), decodeValue);
  } catch {
    throw new Error('曲パックの見出しを読めません。');
  }
  if (!Array.isArray(header?.songs) || header.songs.length < 1 || header.songs.length > maxSongs) {
    throw new Error('曲パックの曲数が正しくありません。');
  }

  const entries = [];
  const ids = new Set();
  for (const entry of header.songs) {
    if (!record(entry) || !Number.isSafeInteger(entry.size) || entry.size <= 0 || entry.size > blob.size - offset) {
      throw new Error('曲パックの音のファイルの長さが正しくありません。');
    }
    if (!validMime(entry.type)) throw new Error('曲パックの音のファイルの種類が正しくありません。');
    validateSong(entry.song);
    if (ids.has(entry.song.id)) throw new Error('曲パックに同じ曲が複数入っています。');
    ids.add(entry.song.id);
    entries.push({ song: entry.song, blob: blob.slice(offset, offset + entry.size, entry.type) });
    offset += entry.size;
  }
  if (offset !== blob.size) throw new Error('曲パックの音のファイルの長さが正しくありません。');

  // Web Crypto hashes one original file at a time. The rest stay as Blob slices.
  for (const entry of entries) {
    if (await songId(await entry.blob.arrayBuffer()) !== entry.song.id) {
      throw new Error('曲パックの音のファイルの指紋が一致しません。');
    }
  }
  return entries;
}
