// 着けている物の絵を、主人公の絵に重ねて1枚のアトラスにする。位置は art/wear/make.py が決める。
const folder = new URL('../assets/wear/', import.meta.url);
const SLOTS = ['head', 'top', 'bottom', 'shoes', 'accessory'];
// 筒の高いくつは細いズボンの上に、ほかのくつはすその下に入れる
const TALL = new Set(['starter-shoes', 'shoes-high-tops', 'shoes-ankle-boots', 'shoes-lace-up-boots', 'shoes-glow-sneakers']);
const WIDE = new Set(['bottom-long-skirt', 'bottom-hakama-pants']);
const SHORT_SLEEVES = new Set(['top-oversize-tee', 'top-haori']);
const ON_FACE = new Set(['accessory-sunglasses', 'accessory-round-glasses']);
const BEHIND = new Set(['accessory-light-wings']);

export function isDressed(wearing) {
  return SLOTS.some(kind => wearing?.[kind]);
}

// 奥から手前への順番
export function layersFor(wearing = {}) {
  const { head, accessory } = wearing;
  const top = wearing.top ?? 'starter-top';
  const bottom = wearing.bottom ?? 'starter-bottom';
  const shoes = wearing.shoes ?? 'starter-shoes';
  const legs = TALL.has(shoes) && !WIDE.has(bottom) ? [bottom, shoes] : [shoes, bottom];
  const body = ['inner', ...legs, SHORT_SLEEVES.has(top) ? 'arms' : 'hands', top, `${top}-neck`];
  const face = [];
  if (BEHIND.has(accessory)) body.unshift(accessory);
  else if (ON_FACE.has(accessory)) face.push(accessory);
  else if (accessory) body.push(accessory);
  if (head) face.push(head);
  return { body, face };
}

let manifest;
const loadManifest = () => manifest ??= fetch(new URL('wear.json', folder)).then(response => {
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}).catch(error => {
  manifest = undefined;
  throw error;
});

async function loadPiece(places, hero, id) {
  return Promise.all((places[hero]?.[id] ?? []).map(async place => {
    const image = new Image();
    image.src = new URL(place.file, folder).href;
    await image.decode();
    return { ...place, image };
  }));
}

const join = boxes => [
  Math.min(...boxes.map(box => box[0])), Math.min(...boxes.map(box => box[1])),
  Math.max(...boxes.map(box => box[2])), Math.max(...boxes.map(box => box[3])),
];

export async function dressHero(art, hero, wearing, doc = document) {
  const places = await loadManifest();
  const plan = layersFor(wearing);
  const load = ids => Promise.all(ids.map(id => loadPiece(places, hero, id))).then(list => list.flat());
  const [body, face] = await Promise.all([load(plan.body), load(plan.face)]);
  const { layers } = art.data;
  const bodyBox = join(body.map(piece => piece.box));
  const headBox = join([layers.head.box, ...face.map(piece => piece.box)]);
  const bw = bodyBox[2] - bodyBox[0];
  const bh = bodyBox[3] - bodyBox[1];
  const hw = headBox[2] - headBox[0];
  const hh = headBox[3] - headBox[1];
  const size = [bw + hw + 6, Math.max(bh + 4, 3 * (hh + 4) + 2)];
  const canvas = doc.createElement('canvas');
  [canvas.width, canvas.height] = size;
  const ctx = canvas.getContext('2d');
  function put({ image, box, flip }, from, at) {
    const [x0, y0, x1, y1] = box;
    const x = x0 - from[0] + at[0];
    const y = y0 - from[1] + at[1];
    if (!flip) {
      ctx.drawImage(image, x, y, x1 - x0, y1 - y0);
      return;
    }
    ctx.save();
    ctx.translate(x + x1 - x0, y);
    ctx.scale(-1, 1);
    ctx.drawImage(image, 0, 0, x1 - x0, y1 - y0);
    ctx.restore();
  }
  const info = { body: { box: bodyBox, at: [2, 2] } };
  for (const piece of body) put(piece, bodyBox, [2, 2]);
  ['head', 'blink', 'smile'].forEach((name, i) => {
    const at = [bw + 4, 2 + i * (hh + 4)];
    const { box, at: [u, v] } = layers[name];
    const w = box[2] - box[0];
    const h = box[3] - box[1];
    ctx.drawImage(art.image, u, v, w, h, box[0] - headBox[0] + at[0], box[1] - headBox[1] + at[1], w, h);
    for (const piece of face) put(piece, headBox, at);
    info[name] = { box: headBox, at };
  });
  return { data: { ...art.data, size, layers: info }, image: canvas };
}
