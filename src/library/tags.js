const utf8 = new TextDecoder();
const shiftJis = new TextDecoder('shift_jis', { fatal: true });
const utf16be = new TextDecoder('utf-16be');
const utf16le = new TextDecoder('utf-16le');

function latin1(bytes) {
  let value = '';
  for (const byte of bytes) value += String.fromCharCode(byte);
  return value;
}

function clean(value) {
  return value.split('\0', 1)[0].trim();
}

function decodeId3(bytes) {
  const data = bytes.subarray(1);
  switch (bytes[0]) {
    case 0:
      try {
        const value = clean(shiftJis.decode(data));
        if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(value)) return value;
      } catch {
        // Some Latin-1 bytes are invalid in Shift_JIS.
      }
      return clean(latin1(data));
    case 1:
      return clean((data[0] === 0xfe && data[1] === 0xff ? utf16be : utf16le).decode(data));
    case 2:
      return clean(utf16be.decode(data));
    case 3:
      return clean(utf8.decode(data));
    default:
      return '';
  }
}

function syncSafe(view, offset) {
  const value = view.getUint32(offset);
  if (value & 0x80808080) return -1;
  return (value >>> 24) * 2 ** 21 + ((value >>> 16) & 127) * 2 ** 14 +
    ((value >>> 8) & 127) * 128 + (value & 127);
}

function removeUnsync(bytes) {
  const result = new Uint8Array(bytes.length);
  let size = 0;
  for (let i = 0; i < bytes.length; i++) {
    result[size++] = bytes[i];
    if (bytes[i] === 255 && bytes[i + 1] === 0) i++;
  }
  return result.subarray(0, size);
}

function readId3(bytes, tags) {
  if (bytes.length < 10) return;
  const version = bytes[3];
  const flags = bytes[5];
  if (![2, 3, 4].includes(version) || (version === 2 && (flags & 0x40))) return;
  const size = syncSafe(new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), 6);
  if (size < 0 || size > bytes.length - 10) return;

  let body = bytes.subarray(10, 10 + size);
  if (version < 4 && (flags & 0x80)) body = removeUnsync(body);
  const view = new DataView(body.buffer, body.byteOffset, body.byteLength);
  let offset = 0;
  if (version !== 2 && (flags & 0x40)) {
    if (body.length < 4) return;
    offset = version === 3 ? 4 + view.getUint32(0) : syncSafe(view, 0);
    if (offset < 6) return;
  }
  const header = version === 2 ? 6 : 10;
  const nameSize = version === 2 ? 3 : 4;
  while (offset + header <= body.length) {
    const name = latin1(body.subarray(offset, offset + nameSize));
    if (!/^[A-Z0-9]+$/.test(name)) break;
    const length = version === 2 ? view.getUint32(offset + 2) & 0xffffff :
      version === 3 ? view.getUint32(offset + 4) : syncSafe(view, offset + 4);
    const dataStart = offset + header;
    if (length < 0 || length > body.length - dataStart) break;
    const format = version === 2 ? 0 : body[offset + 9];
    offset = dataStart + length;
    const key = name === 'TT2' || name === 'TIT2' ? 'title' :
      name === 'TP1' || name === 'TPE1' ? 'artist' : null;
    if (!key || tags[key]) continue;
    if ((version === 3 && (format & 0xc0)) || (version === 4 && (format & 0x0c))) continue;

    let data = body.subarray(dataStart, offset);
    if (version === 4) {
      if ((flags & 0x80) || (format & 0x02)) data = removeUnsync(data);
      if (format & 0x40) data = data.subarray(1);
      if (format & 0x01) data = data.subarray(4);
    } else if (version === 3 && (format & 0x20)) {
      data = data.subarray(1);
    }
    tags[key] = decodeId3(data);
    if (tags.title && tags.artist) return;
  }
}

function* boxes(bytes, start = 0, end = bytes.length) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let offset = start; offset + 8 <= end;) {
    const type = latin1(bytes.subarray(offset + 4, offset + 8));
    let size = view.getUint32(offset);
    let header = 8;
    if (size === 1) {
      header = 16;
      if (offset + header > end) return;
      size = view.getUint32(offset + 8) * 2 ** 32 + view.getUint32(offset + 12);
    } else if (size === 0) {
      size = end - offset;
    }
    if (size < header || size > end - offset) return;
    yield { type, start: offset + header, end: offset + size };
    offset += size;
  }
}

function readM4a(bytes, tags) {
  let range = { start: 0, end: bytes.length };
  for (const type of ['moov', 'udta', 'meta', 'ilst']) {
    let next;
    for (const box of boxes(bytes, range.start, range.end)) {
      if (box.type === type) {
        next = box;
        break;
      }
    }
    if (!next) return;
    range = next;
    if (type === 'meta') range.start += 4;
  }

  for (const item of boxes(bytes, range.start, range.end)) {
    const key = item.type === '©nam' ? 'title' : item.type === '©ART' ? 'artist' : null;
    if (!key || tags[key]) continue;
    for (const data of boxes(bytes, item.start, item.end)) {
      if (data.type !== 'data' || data.end - data.start < 8) continue;
      const encoding = bytes[data.start + 3];
      const decoder = encoding === 1 ? utf8 : encoding === 2 ? utf16be : null;
      if (decoder) tags[key] = clean(decoder.decode(bytes.subarray(data.start + 8, data.end)));
      if (tags[key]) break;
    }
  }
}

export function hasProtectedAudio(bytes) {
  const containers = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl']);
  function scan(start, end, depth) {
    for (const box of boxes(bytes, start, end)) {
      if (box.type === 'drms') return true;
      if (depth >= 6) continue;
      if (containers.has(box.type) && scan(box.start, box.end, depth + 1)) return true;
      if (box.type === 'stsd' && scan(box.start + 8, box.end, depth + 1)) return true;
    }
    return false;
  }
  return scan(0, bytes.length, 0);
}

export function readTags(bytes, fileName) {
  const tags = { title: '', artist: '' };
  if (latin1(bytes.subarray(0, 3)) === 'ID3') readId3(bytes, tags);
  else readM4a(bytes, tags);
  if (!tags.title) {
    const stem = fileName.replace(/\.[^.]+$/, '').trim();
    tags.title = stem.replace(/^\d+(?:\s*[-._–—]\s*|\s+)/u, '').trim() || stem;
  }
  return tags;
}
