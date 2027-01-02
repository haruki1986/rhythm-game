// 演奏中のカメラ。主人公は立ったまま、寄り・引き・パン・傾きを小節に合わせて切り替える。
// zoom: 1 = 全身。 x, y: 画面の中心に来る、絵の上の位置（x は体の中心から）。
// at: 主人公を左右へずらす割合。 roll: 傾き（ラジアン）。
// key: 正 = 見上げる、負 = 見下ろす。 side: 横からの遠近。 turn: 顔の向き。
const KEYS = ['zoom', 'x', 'y', 'at', 'roll', 'key', 'side', 'turn'];
const WIDE = { zoom: 1, x: 0, y: 760, at: 0, roll: 0, key: 0, side: 0, turn: 0 };
const shot = (from, to, glide = false) => ({ from: { ...WIDE, ...from }, to: { ...WIDE, ...from, ...to }, glide });

const SHOTS = [
  // 全身から、ゆっくり寄る
  shot({ zoom: 1.02 }, { zoom: 1.3, y: 660 }),
  // 胸から上を、横へパン
  shot({ zoom: 2.4, y: 285, at: -0.17, turn: 0.5 }, { at: 0.13, turn: -0.3 }),
  // 下から見上げて、足もとから顔へ
  shot({ zoom: 1.75, y: 800, key: 0.14, roll: 0.05 }, { y: 400, roll: -0.02 }),
  // 顔から、全身まで引く
  shot({ zoom: 2.9, y: 205 }, { zoom: 1.08, y: 740 }),
  // 傾けた画面で、横から回りこむ
  shot({ zoom: 1.55, y: 520, at: 0.16, roll: -0.1, side: 0.12, turn: -0.8 },
    { zoom: 1.75, at: -0.08, roll: 0.03, side: -0.1, turn: 0.7 }),
  // 顔の大写し
  shot({ zoom: 2.9, y: 200, at: 0.1, turn: -0.5, roll: 0.04 }, { zoom: 3.2, at: 0.02, turn: 0.2, roll: 0 }),
  // 上から見下ろして、ゆっくり下がる
  shot({ zoom: 1.5, y: 480, key: -0.14, roll: 0.07 }, { zoom: 1.12, y: 700, key: -0.08, roll: -0.02 }, true),
  // ひざから上を、反対へパン
  shot({ zoom: 1.7, y: 440, at: -0.2, turn: 0.6, side: 0.08 }, { at: 0.18, turn: -0.5, side: -0.08 }),
];
const INTRO = shot({ zoom: 1.5, y: 520 }, { zoom: 1.02, y: 750 });
const CUT_IN = shot({ zoom: 2.9, y: 200, roll: -0.05 }, { zoom: 3.15, roll: -0.03 });
const CLEAR = shot({ zoom: 2.7, y: 220, roll: 0.04 }, { zoom: 1.9, y: 400, roll: 0 });
const MISSED = shot({ zoom: 1.5, y: 480, key: -0.1 }, { zoom: 1.25, y: 620, key: -0.14 });
const CUT_IN_SECONDS = 2.4;
const GLIDE_SECONDS = 0.7;

// ライブ映像の絵：0 = 歌う顔、1 = 客席へ手をのばす、2 = うしろ姿と客席
// zoom: 1 = 画面をちょうどおおう大きさ。 x: 余った幅のどこを見るか（-1 = 左のはし、1 = 右のはし）
const PICTURES = [
  [{ zoom: 1.05, x: -0.25 }, { zoom: 1.22, x: 0 }],
  [{ zoom: 1.2, x: -0.15 }, { zoom: 1.05, x: 0.35 }],
  [{ zoom: 1.3, x: 0.05 }, { zoom: 1.02, x: 0 }],
];
const LIVE_EVERY = 3;
const CLEAR_TURN = 2.2;

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const ease = t => t * t * (3 - 2 * t);
const blend = (a, b, t) => Object.fromEntries(KEYS.map(key => [key, a[key] + (b[key] - a[key]) * t]));
// 動きはじめと終わりだけ、少しゆるめる
const along = ({ from, to }, t) => blend(from, to, 0.65 * clamp(t, 0, 1) + 0.35 * ease(clamp(t, 0, 1)));
const mirror = state => ({
  ...state, x: -state.x, at: -state.at, roll: -state.roll, side: -state.side, turn: -state.turn,
});

// 1カットは小節のくり返しに合わせた、およそ3.5〜7秒
export function shotSeconds(bpm) {
  let seconds = 240 / bpm;
  // 読みこんだ曲の速さがおかしくても、くり返しを必ず終わらせる
  if (!(seconds > 0.01 && seconds < 1000)) return 4;
  while (seconds < 3.5) seconds *= 2;
  while (seconds > 7) seconds /= 2;
  return seconds;
}

// live: 'often' = カットの合間にも絵をはさむ、'special' = 大きなコンボとクリアのときだけ
export function createCamera({ bpm, offset = 0, still = false, live = 'special' }) {
  const length = shotSeconds(bpm);
  const start = offset > 0 ? offset % length : 0;
  let cutInAt = -Infinity;
  let ending;
  let cutIns = 0;

  function scheduled(t) {
    if (t < start) return along(INTRO, (t + 3) / (start + 3));
    const index = Math.floor((t - start) / length);
    const view = (i, progress) => {
      const state = along(SHOTS[i % SHOTS.length], progress);
      return Math.floor(i / SHOTS.length) % 2 ? mirror(state) : state;
    };
    const time = t - start - index * length;
    const state = view(index, time / length);
    if (!index || !SHOTS[index % SHOTS.length].glide || time >= GLIDE_SECONDS) return state;
    return blend(view(index - 1, 1), state, ease(time / GLIDE_SECONDS));
  }

  return {
    cutIn(t) { cutInAt = t; cutIns++; },
    end(t, clear) { ending ??= { t, clear, view: clear ? CLEAR : MISSED, seconds: clear ? 5 : 1 }; },
    // ライブ映像の絵を映すときは { index, progress }、主人公を映すときは null
    liveAt(t) {
      if (still) return null;
      if (ending) {
        if (!ending.clear) return null;
        const time = t - ending.t;
        return time < CLEAR_TURN ? { index: 1, progress: time / CLEAR_TURN } :
          { index: 2, progress: (time - CLEAR_TURN) / 4 };
      }
      const since = t - cutInAt;
      if (since >= 0 && since < CUT_IN_SECONDS) return { index: cutIns % 2, progress: since / CUT_IN_SECONDS };
      if (live !== 'often' || t < start) return null;
      const shot = Math.floor((t - start) / length);
      if (shot % LIVE_EVERY !== LIVE_EVERY - 1) return null;
      return { index: Math.floor(shot / LIVE_EVERY) % PICTURES.length, progress: (t - start) / length - shot };
    },
    at(t) {
      if (still) return WIDE;
      if (ending) return along(ending.view, (t - ending.t) / ending.seconds);
      const since = t - cutInAt;
      if (since >= 0 && since < CUT_IN_SECONDS) return along(CUT_IN, since / CUT_IN_SECONDS);
      return scheduled(t);
    },
  };
}

// 絵（横3:縦2）を、はしが見えないように置く
export function projectPicture({ index, progress }, { width, height }) {
  const [from, to] = PICTURES[index];
  const t = clamp(progress, 0, 1);
  const zoom = from.zoom + (to.zoom - from.zoom) * t;
  const pictureWidth = Math.max(width, height * 1.5) * zoom;
  const pictureHeight = pictureWidth / 1.5;
  const room = (pictureWidth - width) / 2;
  return {
    width: pictureWidth,
    x: -room - (from.x + (to.x - from.x) * t) * room,
    // 顔は絵の上のほうにあるので、上を多く残す
    y: -(pictureHeight - height) * 0.03,
  };
}

// カメラの状態を、主人公と背景の描き方に直す。width, height は主人公の画面、top は上の表示の高さ。
export function projectCamera(state, { width, height, top }, { x: bodyX, top: headTop, bottom: footBottom }) {
  const unit = (height - top) / (footBottom - headTop);
  const scale = unit * state.zoom;
  const middle = (top + height) / 2;
  const wideY = (headTop + footBottom) / 2;
  // 全身のときは、ぼうしから足もとまでを入れる
  const near = clamp((state.zoom - 1) / 0.4, 0, 1);
  const focusY = wideY + (state.y - wideY) * near;
  const shiftX = state.at * width;
  const areaTop = focusY - middle / scale;
  const area = { x: bodyX + state.x - shiftX / scale, top: areaTop, bottom: areaTop + height / scale };
  const lens = {
    roll: state.roll, key: state.key, side: state.side,
    middle: 1 - 2 * middle / height, fade: near * 0.11,
  };

  // 背景は主人公より遠いので、動きを小さくする。はしが見えない範囲に収める。
  const backScale = 1.2 + (state.zoom - 1) * 0.16;
  const sin = Math.abs(Math.sin(state.roll));
  const half = width / 2;
  const roomX = Math.max(0, half * (backScale - 1) - middle * sin * backScale);
  const roomY = Math.max(0, middle * (backScale - 1) - half * sin * backScale);
  const back = {
    scale: backScale, roll: -state.roll, middle,
    x: clamp(shiftX * 0.3 - state.turn * width * 0.02, -roomX, roomX),
    y: clamp((wideY - focusY) * unit * 0.12 + state.key * height * 0.2, -roomY, roomY),
  };
  return { area, lens, back };
}
