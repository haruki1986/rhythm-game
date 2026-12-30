import { getItem } from './items.js';
import { MAX_PLAYERS, SAVE_VERSION } from './rules.js';

const KEY = 'rhythm:players';
const BROKEN_KEY = 'rhythm:players-broken';
const SLOTS = ['head', 'top', 'bottom', 'shoes', 'accessory', 'background'];

const emptyState = () => ({
  version: SAVE_VERSION, revision: 0, currentId: null, starterId: null, players: [],
});
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isCount = value => Number.isSafeInteger(value) && value >= 0;
const isId = value => typeof value === 'string' && value.length > 0;
const isOptionalId = value => value === null || isId(value);
const isIdList = value => Array.isArray(value) && value.every(isId);

function isRecord(record) {
  return isObject(record) && isCount(record.best) && isCount(record.stars) &&
    typeof record.cleared === 'boolean';
}

function isOutfit(wearing, items) {
  return isObject(wearing) && SLOTS.every(slot => {
    const id = wearing[slot];
    const item = getItem(id);
    return isOptionalId(id) && (!item || (item.kind === slot && items.includes(id)));
  });
}

function isPlayer(player) {
  if (!isObject(player)) return false;
  const { id, name, hero, coins, items, songs, wearing, records, gacha } = player;
  return isId(id) && typeof name === 'string' && (hero === 'hibiki' || hero === 'yura') &&
    isCount(coins) && isIdList(items) && isIdList(songs) &&
    isOutfit(wearing, items) &&
    isObject(records) && Object.values(records).every(song =>
      isObject(song) && Object.values(song).every(isRecord)) &&
    isObject(gacha) && isCount(gacha.sinceSong) && isCount(gacha.duplicates);
}

function isState(state) {
  if (!isObject(state)) return false;
  const { version, revision, currentId, starterId, players } = state;
  return version === SAVE_VERSION && isCount(revision) && isOptionalId(currentId) &&
    isOptionalId(starterId) && Array.isArray(players) && players.length <= MAX_PLAYERS &&
    players.every(isPlayer) && new Set(players.map(player => player.id)).size === players.length &&
    (currentId === null || players.some(player => player.id === currentId));
}

function decode(raw) {
  if (raw === null) return { state: emptyState() };
  let state;
  try {
    state = JSON.parse(raw);
  } catch {
    return { notice: 'broken' };
  }
  if (isObject(state) && Object.hasOwn(state, 'version') && state.version !== SAVE_VERSION) {
    return { notice: 'newer' };
  }
  return isState(state) ? { state } : { notice: 'broken' };
}

export function createSaves(storage) {
  let state = emptyState();
  let notice = null;
  let temporary = false;
  let backedUp;

  function read() {
    if (temporary) return { state };
    let raw;
    try {
      raw = storage.getItem(KEY);
    } catch {
      temporary = true;
      notice = 'memory';
      return { state };
    }

    const decoded = decode(raw);
    state = decoded.state ?? emptyState();
    if (decoded.notice === 'newer') {
      temporary = true;
      notice = 'newer';
    } else if (decoded.notice === 'broken' && backedUp !== raw) {
      try {
        storage.setItem(BROKEN_KEY, raw);
        backedUp = raw;
        notice = 'broken';
      } catch {
        temporary = true;
        notice = 'memory';
      }
    }
    return { state, raw };
  }

  function load() {
    return structuredClone(read().state);
  }

  function update(fn) {
    let latest = read();
    for (;;) {
      const next = { ...fn(structuredClone(latest.state)), revision: latest.state.revision + 1 };
      if (!isState(next)) throw new TypeError('Invalid player save');
      if (!temporary) {
        const current = read();
        // Reapply the change if another tab saved while the callback was running.
        if (temporary || current.raw !== latest.raw) {
          latest = current;
          continue;
        }
        try {
          storage.setItem(KEY, JSON.stringify(next));
        } catch {
          temporary = true;
          notice = 'memory';
        }
      }
      state = structuredClone(next);
      return next;
    }
  }

  return { load, update, get notice() { return notice; } };
}
