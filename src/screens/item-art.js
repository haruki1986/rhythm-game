import { getItem } from '../game/items.js';
import { PENDING_ART } from '../game/pending-art.js';
import { rarityNames, rarityStars } from '../game/rarity.js';

export function rarityMark(doc, tier, { starsOnly = false } = {}) {
  const mark = doc.createElement('span');
  mark.className = `rarity-mark rarity-${tier}`;
  const stars = doc.createElement('span');
  stars.className = 'rarity-stars';
  stars.textContent = rarityStars[tier];
  mark.append(stars);
  if (!starsOnly) mark.append(' ' + rarityNames[tier]);
  return mark;
}

export const itemGroups = [
  ['head', 'あたま', 'なし'], ['top', 'ふく', 'はじめの ふく'],
  ['bottom', 'ズボン・スカート', 'はじめの ズボン'], ['shoes', 'くつ', 'はじめの くつ'],
  ['accessory', 'アクセサリー', 'なし'], ['background', 'はいけい', 'はじめの はいけい'],
];

const picture = (name, className) =>
  `<img class="${className}" src="${new URL(`../assets/items/${name}.webp`, import.meta.url).href}" alt="" draggable="false" decoding="async">`;

export function itemArt(item, hidden = false) {
  return picture(item.id, `item-art${hidden ? ' item-hidden' : ''}${item.kind === 'background' ? ' item-scene' : ''}`);
}

// 何も着けていないときの、はじめの服とはいけい。あたまとアクセサリーには無い。
export function starterItemArt(kind, hero) {
  if (kind === 'background') return picture('starter-background', 'item-art item-scene');
  return ['top', 'bottom', 'shoes'].includes(kind) ? picture(`starter-${hero}-${kind}`, 'item-art') : '';
}

export function sceneImage(wearing) {
  const item = getItem(wearing?.background);
  return item && !PENDING_ART.has(item.id) ? `url("${new URL(`../assets/scenes/${item.id}.webp`, import.meta.url).href}")` : '';
}
