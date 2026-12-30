import { ITEMS } from './items.js';
import { ownsSong } from './player.js';
import { COINS, GACHA, PRACTICE_ID } from './rules.js';

function pools(player, { songIds, starterId }) {
  const items = new Set(player.items);
  const fresh = [];
  const owned = [];
  for (const { id } of ITEMS) {
    (items.has(id) ? owned : fresh).push({ type: 'item', id });
  }
  const missingSongs = [];
  for (const id of new Set(songIds)) {
    if (id === PRACTICE_ID || id === starterId) continue;
    (ownsSong(player, id, starterId) ? owned : missingSongs).push({ type: 'song', id });
  }
  fresh.push(...missingSongs);
  return { fresh, owned, missingSongs };
}

function chances(player, { fresh, owned, missingSongs }) {
  if (!fresh.length) return { new: 0, owned: 0, songGuaranteed: false };
  const songGuaranteed = missingSongs.length > 0 && player.gacha.sinceSong >= GACHA.songEvery - 1;
  const newRate = songGuaranteed || !owned.length || player.gacha.duplicates >= GACHA.maxDuplicates
    ? 1 : GACHA.newRate;
  return { new: newRate, owned: 1 - newRate, songGuaranteed };
}

export function odds(player, options) {
  return chances(player, pools(player, options));
}

export function pull(player, { songIds, starterId, random = Math.random }) {
  const candidates = pools(player, { songIds, starterId });
  if (!candidates.fresh.length) return { complete: true };
  if (player.coins < GACHA.cost) return { short: GACHA.cost - player.coins };

  const chance = chances(player, candidates);
  const duplicate = chance.new < 1 && random() >= chance.new;
  const pool = chance.songGuaranteed ? candidates.missingSongs : duplicate ? candidates.owned : candidates.fresh;
  const { type, id } = pool[Math.floor(random() * pool.length)];
  const refund = duplicate ? COINS.duplicate : 0;
  const isSong = type === 'song';
  return {
    player: {
      ...player,
      coins: player.coins - GACHA.cost + refund,
      items: !duplicate && !isSong ? [...player.items, id] : player.items,
      songs: !duplicate && isSong ? [...player.songs, id] : player.songs,
      gacha: {
        sinceSong: isSong ? 0 : player.gacha.sinceSong + 1,
        duplicates: duplicate ? player.gacha.duplicates + 1 : 0,
      },
    },
    result: { type, id, duplicate, refund },
  };
}
