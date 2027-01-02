// デバッグルームの操作。遊ぶ子の記録を受け取り、変えた記録を返す。
import { DIFFICULTIES } from '../logic/difficulty.js';
import { ITEMS } from './items.js';
import { PRACTICE_ID } from './rules.js';

const KEY = 'rhythm:debug-backup';
const plainWearing = player => Object.fromEntries(Object.keys(player.wearing).map(kind => [kind, null]));

export const DEBUG_CHANGES = {
  coins: player => ({ ...player, coins: player.coins + 1000 }),
  noCoins: player => ({ ...player, coins: 0 }),
  items: player => ({ ...player, items: ITEMS.map(item => item.id) }),
  noItems: player => ({ ...player, items: [], wearing: plainWearing(player) }),
  songs: (player, songIds) => ({ ...player, songs: [...new Set([...player.songs, ...songIds])] }),
  // 1つ前の難易度をクリアした形にすると、次の難易度が開く
  levels(player, songIds) {
    const records = { ...player.records };
    for (const id of [PRACTICE_ID, ...songIds]) {
      records[id] = { ...records[id] };
      for (const { id: level } of DIFFICULTIES.slice(0, -1)) {
        records[id][level] = { best: 0, stars: 0, ...records[id][level], cleared: true };
      }
    }
    return { ...player, records };
  },
};

// さわる前の記録を、遊ぶ子ごとに1つだけ残す
export function createDebugBackup(storage) {
  const read = () => {
    try {
      return JSON.parse(storage.getItem(KEY)) ?? {};
    } catch {
      return {};
    }
  };
  return {
    has: id => Object.hasOwn(read(), id),
    get: id => read()[id],
    // 残せなかったときは false
    keep(player) {
      const all = read();
      if (Object.hasOwn(all, player.id)) return true;
      try {
        storage.setItem(KEY, JSON.stringify({ ...all, [player.id]: player }));
        return true;
      } catch {
        return false;
      }
    },
    clear(id) {
      const all = read();
      delete all[id];
      try {
        storage.setItem(KEY, JSON.stringify(all));
      } catch {
        // The old backup stays and can be used again.
      }
    },
  };
}
