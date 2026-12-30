import { DIFFICULTIES } from '../logic/difficulty.js';
import { COINS } from './rules.js';

function songRecords(player, songId) {
  return Object.hasOwn(player.records, songId) ? player.records[songId] : {};
}

export function isUnlocked(player, songId, difficultyId) {
  const index = DIFFICULTIES.findIndex(difficulty => difficulty.id === difficultyId);
  if (index <= 0) return index === 0;
  return songRecords(player, songId)[DIFFICULTIES[index - 1].id]?.cleared === true;
}

function rewardParts(result, firstClear) {
  if (result.status === 'gameover') {
    return [{ kind: 'gameover', coins: COINS.gameover[result.gate - 1] }];
  }
  const parts = [{ kind: 'clear', coins: COINS.clear }];
  const bonus = `star${result.stars}`;
  if (bonus === 'star2' || bonus === 'star3') parts.push({ kind: bonus, coins: COINS[bonus] });
  if (firstClear) parts.push({ kind: 'firstClear', coins: COINS.firstClear });
  return parts;
}

export function applyResult(player, { songId, difficultyId, result }) {
  const index = DIFFICULTIES.findIndex(difficulty => difficulty.id === difficultyId);
  const cleared = result.status === 'clear';
  const stopped = result.status === 'gameover' && COINS.gameover[result.gate - 1] !== undefined;
  if (index < 0 || (!cleared && !stopped)) {
    return { player, reward: { total: 0, parts: [] }, unlocked: null, newBest: false };
  }
  const records = songRecords(player, songId);
  const previous = records[difficultyId];
  const firstClear = cleared && !Object.values(records).some(record => record.cleared);
  const parts = rewardParts(result, firstClear);
  const total = parts.reduce((sum, part) => sum + part.coins, 0);
  const record = {
    best: Math.max(previous?.best ?? 0, result.score),
    stars: Math.max(previous?.stars ?? 0, cleared ? result.stars : 0),
    cleared: cleared || previous?.cleared === true,
  };
  return {
    player: {
      ...player, coins: player.coins + total,
      records: { ...player.records, [songId]: { ...records, [difficultyId]: record } },
    },
    reward: { total, parts },
    unlocked: cleared && !previous?.cleared ? DIFFICULTIES[index + 1]?.id ?? null : null,
    newBest: previous === undefined || record.best > previous.best,
  };
}
