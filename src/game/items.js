const catalog = {
  head: [
    ['cap', 'キャップ', 'cap', '#30bdbb'],
    ['beanie', 'ニット帽', 'beanie', '#dd6a78'],
    ['bucket-hat', 'バケットハット', 'hat', '#4f9d81'],
    ['glow-headphones', '光るヘッドホン', 'headphones', '#30d4ec'],
    ['beret', 'ベレー帽', 'beret', '#a85979'],
    ['fedora', '中折れ帽', 'hat', '#8d6e53'],
    ['goggles', 'ゴーグル', 'glasses', '#fbab4e'],
    ['cat-headphones', '猫耳ヘッドホン', 'headphones', '#b477e6'],
    ['silver-crown', '銀の王冠', 'crown', '#aebccf'],
    ['fox-mask', '狐のお面', 'mask', '#efc9aa'],
  ],
  top: [
    ['hoodie', 'パーカー', 'hoodie', '#2cabba', 'bounce'],
    ['rider-jacket', 'ライダースジャケット', 'jacket', '#695477', 'sharp'],
    ['varsity-jacket', 'スタジャン', 'jacket', '#b8566c', 'bounce'],
    ['oversize-tee', 'オーバーサイズTシャツ', 'tee', '#b1bcef', 'swing'],
    ['denim-jacket', 'デニムジャケット', 'jacket', '#5a85bb', 'sharp'],
    ['shirt-and-tie', 'シャツとネクタイ', 'shirt', '#e6ddd5', 'swing'],
    ['haori', '羽織', 'long-jacket', '#a3549a', 'flow'],
    ['mountain-parka', 'マウンテンパーカー', 'hoodie', '#638d77', 'groove'],
    ['stage-coat', 'ステージ用ロングジャケット', 'long-jacket', '#bc594a', 'flow'],
    ['future-jacket', '近未来ジャケット', 'jacket', '#43c8ca', 'groove'],
  ],
  bottom: [
    ['slim-denim', '細身デニム', 'pants', '#4c68a3'],
    ['cargo-pants', 'カーゴパンツ', 'pants', '#71865f'],
    ['joggers', 'ジョガーパンツ', 'pants', '#626679'],
    ['shorts', 'ハーフパンツ', 'shorts', '#dba460'],
    ['pleated-skirt', 'プリーツスカート', 'skirt', '#ac6591'],
    ['long-skirt', 'ロングスカート', 'long-skirt', '#725889'],
    ['plaid-slacks', 'チェックのスラックス', 'pants', '#ab715b'],
    ['denim-skirt', 'デニムスカート', 'skirt', '#668ec1'],
    ['hakama-pants', '袴風パンツ', 'wide-pants', '#583f69'],
    ['future-pants', '近未来パンツ', 'pants', '#37a6b1'],
  ],
  shoes: [
    ['high-tops', 'ハイカットスニーカー', 'boot', '#d46568', 'clap'],
    ['platform-sneakers', '厚底スニーカー', 'sneaker', '#a08bd8', 'low-drum'],
    ['ankle-boots', 'ショートブーツ', 'boot', '#87634f', 'snare'],
    ['lace-up-boots', '編み上げブーツ', 'boot', '#43475d', 'guitar'],
    ['loafers', 'ローファー', 'slip-on', '#955e4e', 'piano'],
    ['running-shoes', 'ランニングシューズ', 'sneaker', '#51b79b', 'shaker'],
    ['slip-ons', 'スリッポン', 'slip-on', '#e8a95c', 'snap'],
    ['sports-sandals', 'スポーツサンダル', 'sandal', '#5d91c4', 'droplet'],
    ['geta', '下駄', 'sandal', '#bc865c', 'wood'],
    ['glow-sneakers', '光るスニーカー', 'sneaker', '#4dd3df', 'electronic'],
  ],
  accessory: [
    ['sunglasses', 'サングラス', 'glasses', '#625c85'],
    ['round-glasses', '丸めがね', 'glasses', '#dda965'],
    ['chain-necklace', 'チェーンネックレス', 'necklace', '#aeb9cc'],
    ['scarf', 'マフラー', 'scarf', '#c95875'],
    ['shoulder-bag', 'ショルダーバッグ', 'bag', '#6b94b9'],
    ['backpack', 'バックパック', 'bag', '#52876f'],
    ['fingerless-gloves', '指なし手袋', 'gloves', '#675e84'],
    ['glow-wristband', '光るリストバンド', 'band', '#4dd1cc'],
    ['belt-bag', 'ベルトバッグ', 'bag', '#cb9168'],
    ['light-wings', '光の羽', 'wings', '#c5abec'],
  ],
  background: [
    ['neon-street', '雨上がりのネオン街', 'city', '#563f86'],
    ['sunset-rooftop', '夕焼けの屋上', 'city', '#dc8561'],
    ['live-stage', 'ライブステージ', 'stage', '#943f92'],
    ['dawn-pier', '夜明けの桟橋', 'water', '#5a9fb6'],
    ['night-subway', '夜の地下鉄のホーム', 'station', '#46597b'],
    ['starry-highland', '星空の高原', 'hills', '#485389'],
    ['cherry-river', '夜桜の川辺', 'water', '#ab679d'],
    ['snowy-station', '雪の駅前広場', 'station', '#86b8d0'],
    ['music-studio', '音楽スタジオ', 'stage', '#ab7366'],
    ['space-station', '宇宙ステーション', 'space', '#35375e'],
  ],
};

const superItems = new Set([
  'silver-crown', 'stage-coat', 'future-pants', 'glow-sneakers', 'light-wings', 'space-station',
]);
const rareItems = new Set([
  'cat-headphones', 'fox-mask', 'haori', 'future-jacket', 'hakama-pants', 'pleated-skirt',
  'geta', 'platform-sneakers', 'glow-wristband', 'chain-necklace', 'cherry-river', 'live-stage',
]);

export const ITEMS = Object.entries(catalog).flatMap(([kind, entries]) =>
  entries.map(([slug, name, shape, color, mark]) => {
    const rarity = superItems.has(slug) ? 'super' : rareItems.has(slug) ? 'rare' : 'normal';
    const item = { id: `${kind}-${slug}`, kind, name, rarity, look: { shape, color } };
    if (kind === 'shoes') item.sound = mark;
    if (kind === 'top') item.dance = mark;
    return item;
  }));

const itemsById = new Map(ITEMS.map(item => [item.id, item]));

export function getItem(id) {
  return itemsById.get(id);
}
