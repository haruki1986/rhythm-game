// 着けた絵がまだ無い物。絵ができたらここから消す。
const ids = {
  top: ['future-jacket'],
  bottom: ['slim-denim', 'cargo-pants', 'joggers', 'shorts', 'pleated-skirt', 'long-skirt', 'plaid-slacks',
    'denim-skirt', 'hakama-pants', 'future-pants'],
  head: ['cap', 'beanie', 'bucket-hat', 'glow-headphones', 'beret', 'fedora', 'goggles', 'cat-headphones',
    'silver-crown', 'fox-mask'],
  accessory: ['sunglasses', 'round-glasses', 'chain-necklace', 'scarf', 'shoulder-bag', 'backpack',
    'fingerless-gloves', 'glow-wristband', 'belt-bag'],
  background: ['live-stage', 'dawn-pier', 'starry-highland', 'cherry-river', 'snowy-station', 'music-studio', 'space-station'],
};

export const PENDING_ART = new Set(Object.entries(ids).flatMap(([kind, slugs]) => slugs.map(slug => `${kind}-${slug}`)));

// 絵のある物だけを残す。無い所は、はじめの服のまま見せる。
export function drawable(wearing = {}) {
  return Object.fromEntries(Object.entries(wearing ?? {}).map(([kind, id]) => [kind, PENDING_ART.has(id) ? null : id]));
}
