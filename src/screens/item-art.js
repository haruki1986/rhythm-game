import { getItem } from '../game/items.js';

export const itemGroups = [
  ['head', 'あたま', 'なし'], ['top', 'ふく', 'はじめの ふく'],
  ['bottom', 'ズボン・スカート', 'はじめの ズボン'], ['shoes', 'くつ', 'はじめの くつ'],
  ['accessory', 'アクセサリー', 'なし'], ['background', 'はいけい', 'はじめの はいけい'],
];

const paths = {
  cap: 'M7 32q0-18 19-18t19 18l11 5v5H7z',
  hat: 'M17 15h30l6 24h7v8H4v-8h7z',
  beanie: 'M9 38v-8a23 23 0 0146 0v18H9z',
  beret: 'M8 37q-2-16 21-21l6-7 5 2-3 5q23 3 20 20l-10 9H15z',
  headphones: 'M8 32a24 24 0 0148 0v17H44V30h6a18 18 0 00-36 0h6v19H8z',
  glasses: 'M5 25h54l-6 17H39l-7-11-7 11H11z',
  crown: 'M7 16l14 10 11-16 11 16 14-10-5 31H12z',
  mask: 'M10 10l15 8h14l15-8v26L32 53 10 36z',
  tee: 'M22 13l10 5 10-5 17 12-8 14-8-4v17H21V35l-8 4-8-14z',
  jacket: 'M22 10h20l12 11 6 29-11 3-6-22v24H21V31l-6 22-11-3 6-29z',
  'long-jacket': 'M22 7h20l12 12 6 30-9 3-8-24 7 30H14l7-30-8 24-9-3 6-30z',
  hoodie: 'M22 18l3-12h14l3 12 12 6 5 26H46l-4-19v23H22V31l-4 19H5l5-26z',
  pants: 'M16 9h32l4 46H36l-4-26-4 26H12z',
  shorts: 'M15 14h34l5 29H36l-4-10-4 10H10z',
  'wide-pants': 'M18 9h28l10 46H35l-3-28-3 28H8z',
  skirt: 'M20 16h24l12 29H8z',
  'long-skirt': 'M21 10h22l13 45H8z',
  boot: 'M13 11h23v24l17 6 4 10H8v-8z',
  sneaker: 'M11 27l18-3 11 11 16 6 2 9H6v-7z',
  sandal: 'M7 39h10l6-12h8l-5 12h8l7-12h8l-4 13 12 3v6H7z',
  bag: 'M19 25v-5a13 13 0 0126 0v5h8l4 27H7l4-27zm5 0h16v-5a8 8 0 00-16 0z',
  necklace: 'M14 12h6v13q0 11 12 16 12-5 12-16V12h6v13q0 14-14 22l-4 7-4-7q-14-8-14-22z',
  scarf: 'M12 19h40v15H40v21H29V34H12z',
  gloves: 'M15 29v-9h6v9h4V13h6v16h4V12h6v17h4V17h6v25l-9 12H23L11 36z',
  band: 'M10 22h44v20H10z',
  wings: 'M30 44Q8 45 4 12q19 5 28 22 9-17 28-22-4 33-26 32l-2 8z',
  city: 'M5 53V28h13V15h15v19h10V23h16v30z',
  stage: 'M8 13h48v7H8zm13 10 5 18H7zm22 0 14 18H38zM6 46h52v8H6z',
  water: 'M4 25h56v5H4zm0 12h36v5H4zm20 11h36v5H24z',
  station: 'M6 54V16h52v38H44V27H20v27z',
  hills: 'M4 53l20-35 11 17 7-10 18 28z',
  space: 'M7 32a25 15 0 1050 0 25 15 0 10-50 0zm12 0a13 7 0 1126 0 13 7 0 11-26 0z',
};

const aliases = { shirt: 'tee', 'slip-on': 'sneaker' };

export function itemArt(item, hidden = false) {
  const shape = item.look.shape;
  const path = paths[aliases[shape] ?? shape];
  const color = hidden ? '#514969' : item.look.color;
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><path fill="${color}" fill-rule="evenodd" d="${path}"/></svg>`;
}

export function stageColor(wearing) {
  return getItem(wearing?.background)?.look.color ?? '';
}
