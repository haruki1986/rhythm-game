import { getItem } from './items.js';
import { GACHA, PRACTICE_ID } from './rules.js';

export function createPlayer({ id, name, hero }) {
  return {
    id, name, hero, coins: 0, items: [], songs: [],
    wearing: { head: null, top: null, bottom: null, shoes: null, accessory: null, background: null },
    records: {}, gacha: { sinceSong: GACHA.songEvery - 1, duplicates: 0 },
  };
}

export function wear(player, kind, itemId) {
  if (!Object.hasOwn(player.wearing, kind) || player.wearing[kind] === itemId) return player;
  if (itemId !== null && (getItem(itemId)?.kind !== kind || !player.items.includes(itemId))) return player;
  return { ...player, wearing: { ...player.wearing, [kind]: itemId } };
}

export function ownsSong(player, songId, starterId) {
  return typeof songId === 'string' &&
    (songId === PRACTICE_ID || songId === starterId || player.songs.includes(songId));
}
