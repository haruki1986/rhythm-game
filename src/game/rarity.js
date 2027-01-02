import { getItem } from './items.js';

export const rarityNames = Object.freeze({
  normal: 'ノーマル',
  rare: 'レア',
  super: 'スーパーレア',
  song: '新しい曲',
});

export const rarityStars = Object.freeze({
  normal: '★',
  rare: '★★',
  super: '★★★',
  song: '★★★★',
});

export function rarityOf(result) {
  return result.type === 'song' ? 'song' : getItem(result.id)?.rarity ?? 'normal';
}
