const TAU = 2 * Math.PI;
const palettes = {
  normal: ['#59dfff', '#2863fb', '#d0f7ff', '#5e8df6'],
  rare: ['#ffce6d', '#e89235', '#fff2bc', '#ffd98d'],
  super: ['#ff71da', '#ab30cb', '#fff2bc', '#ffbd68'],
  song: ['#67e8ff', '#9b89ff', '#ff8bda', '#ffd582', '#8ff7bb'],
};
const counts = { normal: 30, rare: 90, super: 148, song: 206 };
const lamps = [.13, .33, .67, .87];
const clamp = value => Math.max(0, Math.min(1, value));
const ease = value => 1 - (1 - clamp(value)) ** 3;
const progress = (time, start, end) => clamp((time - start) / (end - start));
const depthOrder = (a, b) => a.depth - b.depth;
const artwork = new WeakMap();
const angles = {
  front: { tilt: 0, pitch: 1, light: 0, driftX: 0, driftY: -.09 },
  low: { tilt: -.025, pitch: 1.1, light: -.37, driftX: .25, driftY: -.31 },
  top: { tilt: .045, pitch: .76, light: .48, driftX: -.28, driftY: .29 },
  side: { tilt: -.16, pitch: .95, light: -.54, driftX: .44, driftY: -.06 },
  close: { tilt: .045, pitch: 1, light: .7, driftX: -.15, driftY: .42 },
};
const venueAngles = ['low', 'top', 'side'];
const crystalAngles = ['low', 'top', 'close'];
const fissures = [
  [0, .026, [-.13, -.81, -.04, -.54, -.13, -.30, .10, -.13, -.02, .11, .24, .40, .13, .70, .24, .88]],
  [.23, .016, [-.13, -.30, -.29, -.39, -.36, -.24, -.48, -.20]],
  [.38, .013, [.10, -.13, .29, -.22, .36, -.07, .49, -.02]],
  [.54, .022, [-.02, .11, -.18, .23, -.24, .49, -.41, .60]],
  [.62, .009, [-.18, .23, -.36, .17, -.47, .32]],
  [.70, .012, [.24, .40, .37, .33, .49, .46]],
  [.81, .009, [.13, .70, -.02, .86, .02, 1.07]],
];

export function preloadGachaArt(doc, hero = 'hibiki') {
  let assets = artwork.get(doc);
  const first = !assets;
  if (first) {
    assets = { images: Object.create(null), listeners: new Set() };
    artwork.set(doc, assets);
  }
  function load(key, url, priority) {
    if (assets.images[key]) return;
    const image = doc.createElement('img');
    assets.images[key] = image;
    image.decoding = 'async';
    image.fetchPriority = priority;
    image.addEventListener('load', () => {
      for (const listener of assets.listeners) listener(key, image);
    }, { once: true });
    image.src = new URL(url, import.meta.url).href;
  }
  const sprite = (key, priority) => load(key, `../assets/gacha/${key}.webp`, priority);
  const portraits = (id, priority) => {
    sprite(`eyes-${id}`, priority);
    sprite(`cutin-${id}`, priority);
  };
  load('stage', '../assets/stage.webp', 'high');
  sprite('crystal-normal', 'high');
  portraits(hero, 'high');
  if (first) {
    const win = doc.defaultView;
    const later = () => {
      for (const tier of Object.keys(palettes)) sprite(`crystal-${tier}`, 'auto');
      for (const angle of venueAngles) sprite(`venue-${angle}`, 'low');
      for (const angle of crystalAngles) {
        for (const tier of Object.keys(palettes)) sprite(`crystal-${angle}-${tier}`, 'low');
      }
      portraits(hero === 'yura' ? 'hibiki' : 'yura', 'low');
    };
    if (win?.requestIdleCallback) win.requestIdleCallback(later, { timeout: 400 });
    else win?.setTimeout(later, 120);
  }
  return assets;
}

function crystalMesh() {
  const vertices = [{ x: 0, y: -1.27, z: 0 }, { x: 0, y: 1.29, z: 0 }];
  for (let ring = 0; ring < 2; ring++) {
    for (let i = 0; i < 6; i++) {
      const angle = TAU * (i + ring * .5) / 6;
      const radius = ring ? .83 : .56;
      vertices.push({ x: Math.cos(angle) * radius, y: ring ? .35 : -.56, z: Math.sin(angle) * radius });
    }
  }
  const faces = [];
  for (let i = 0; i < 6; i++) {
    const a = 2 + i;
    const b = 2 + (i + 1) % 6;
    const c = 8 + i;
    const d = 8 + (i + 5) % 6;
    faces.push({ a: 0, b: a, c: b }, { a, b: c, c: b },
      { a, b: d, c }, { a: 1, b: c, c: d });
  }
  const points = vertices.map(() => ({ x: 0, y: 0, z: 0 }));
  return { vertices, faces, points };
}

export function createGachaStage(canvas, onArtReady, hero) {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return { draw() {}, resize() {}, dispose() {} };
  const win = canvas.ownerDocument.defaultView;
  const { images, listeners } = preloadGachaArt(canvas.ownerDocument, hero);
  const venues = Object.create(null);
  function layer(width, height) {
    const surface = canvas.ownerDocument.createElement('canvas');
    surface.width = width;
    surface.height = height;
    return surface;
  }
  const glint = layer(96, 1);
  const glintContext = glint.getContext('2d');
  const shine = glintContext.createLinearGradient(0, 0, 96, 0);
  shine.addColorStop(0, '#ffffff00');
  shine.addColorStop(.47, '#aef2ff16');
  shine.addColorStop(.60, '#ffffffb0');
  shine.addColorStop(.72, '#fff1c52a');
  shine.addColorStop(1, '#ffffff00');
  glintContext.fillStyle = shine;
  glintContext.fillRect(0, 0, 96, 1);
  const polish = layer(1, 1);
  const polishContext = polish.getContext('2d');
  const rim = layer(256, 64);
  const rimContext = rim.getContext('2d');
  const metal = rimContext.createLinearGradient(0, 8, 0, 59);
  metal.addColorStop(0, '#314361');
  metal.addColorStop(.42, '#121c33');
  metal.addColorStop(.69, '#435677');
  metal.addColorStop(.83, '#1b2941');
  metal.addColorStop(1, '#080c18');
  rimContext.fillStyle = metal;
  rimContext.beginPath();
  rimContext.ellipse(128, 37, 126, 25, 0, 0, TAU);
  rimContext.fill();
  const top = rimContext.createLinearGradient(0, 3, 0, 45);
  top.addColorStop(0, '#101a30');
  top.addColorStop(.59, '#283a56');
  top.addColorStop(1, '#14253c');
  rimContext.beginPath();
  rimContext.ellipse(128, 25, 126, 22, 0, 0, TAU);
  rimContext.fillStyle = top;
  rimContext.fill();
  rimContext.strokeStyle = '#8eabce';
  rimContext.lineWidth = 2;
  rimContext.stroke();
  const effects = {};
  for (const [tier, colors] of Object.entries(palettes)) {
    const bloom = layer(256, 256);
    const glow = bloom.getContext('2d');
    const halo = glow.createRadialGradient(128, 128, 1, 128, 128, 127);
    halo.addColorStop(0, colors[0] + 'cf');
    halo.addColorStop(.28, colors[0] + '61');
    halo.addColorStop(.63, colors[1] + '2f');
    halo.addColorStop(1, colors[1] + '00');
    glow.fillStyle = halo;
    glow.fillRect(0, 0, 256, 256);
    const beam = layer(128, 256);
    const light = beam.getContext('2d');
    const falloff = light.createLinearGradient(0, 0, 0, 256);
    falloff.addColorStop(0, colors[2] + 'd0');
    falloff.addColorStop(.42, colors[0] + '71');
    falloff.addColorStop(1, colors[1] + '00');
    light.fillStyle = falloff;
    for (let y = 0; y < 256; y++) {
      const spread = 4 + y * .23;
      light.fillRect(64 - spread, y, spread * 2, 1);
    }
    const softBeam = layer(144, 272);
    const diffuser = softBeam.getContext('2d');
    diffuser.filter = 'blur(6px)';
    diffuser.drawImage(beam, 8, 8);
    const rays = layer(512, 512);
    const radial = rays.getContext('2d');
    radial.translate(256, 256);
    const rayCount = { normal: 9, rare: 17, super: 25, song: 21 }[tier];
    for (let i = 0; i < rayCount; i++) {
      const length = 91 + 157 * (.5 + .5 * Math.sin(i * 8.73 + 1));
      const breadth = 1.1 + 5 * (.5 + .5 * Math.sin(i * 2.37));
      const fade = radial.createLinearGradient(0, 0, length, 0);
      fade.addColorStop(0, colors[2] + 'ad');
      fade.addColorStop(.14, colors[i % colors.length] + '80');
      fade.addColorStop(.58, colors[i % colors.length] + '25');
      fade.addColorStop(1, colors[i % colors.length] + '00');
      radial.save();
      radial.rotate(i * TAU / rayCount + .13 * Math.sin(i * 14.2));
      radial.filter = `blur(${1.4 + breadth * .62}px)`;
      radial.fillStyle = fade;
      radial.beginPath();
      radial.ellipse(length * .5, 0, length * .5, breadth, 0, 0, TAU);
      radial.fill();
      radial.restore();
    }
    const specks = colors.map(color => {
      const surface = layer(24, 24);
      const brush = surface.getContext('2d');
      const fade = brush.createRadialGradient(12, 12, 0, 12, 12, 12);
      fade.addColorStop(0, '#fffffff4');
      fade.addColorStop(.28, color + 'd9');
      fade.addColorStop(.63, color + '43');
      fade.addColorStop(1, color + '00');
      brush.fillStyle = fade;
      brush.fillRect(0, 0, 24, 24);
      return surface;
    });
    effects[tier] = { bloom, beam: softBeam, rays, specks, shards: [] };
  }

  let seed = 12306;
  function random() {
    seed = (seed + 0x6d2b79f5) | 0;
    let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  }
  // One pool serves the gathering, burst and drifting particles.
  const particles = Array.from({ length: counts.song }, () => ({
    angle: random() * TAU, radius: .2 + random() * .85, phase: random(),
    size: .9 + random() * 3.1, speed: .48 + random() * 1.05, depth: .55 + random() * .85,
    light: .54 + random() * .46, blur: random(),
  }));
  const { vertices, faces, points } = crystalMesh();
  let width = 1;
  let height = 1;
  let unit = 1;
  let pixel = 1;
  let floor = 1;
  let reach = 1;
  let rainbow;

  function resize() {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    const dpr = Math.min(win.devicePixelRatio || 1, 1.6, Math.sqrt(1800000 / (w * h)));
    if (w === width && h === height && dpr === pixel && canvas.width === Math.round(w * dpr)) return;
    width = w;
    height = h;
    pixel = dpr;
    unit = Math.min(w, h * .82, 650);
    floor = .68 * h;
    reach = Math.hypot(w, h);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(pixel, 0, 0, pixel, 0, 0);
    rainbow = ctx.createLinearGradient(0, 0, width, height);
    const colors = palettes.song;
    for (let i = 0; i < colors.length; i++) rainbow.addColorStop(i / (colors.length - 1), colors[i]);
  }

  function ready(key, image) {
    if (key === 'stage' || key.startsWith('venue-')) {
      venues[key] = image;
    } else if (key.startsWith('crystal-')) {
      const tier = key.slice('crystal-'.length);
      if (effects[tier] && !effects[tier].shards.length) prepareShards(tier, image);
    }
  }

  function cover(image, x, y, w, h, zoom = 1) {
    const iw = image.naturalWidth || image.width;
    const ih = image.naturalHeight || image.height;
    const scale = Math.max(w / iw, h / ih) * zoom;
    ctx.drawImage(image, x + (w - iw * scale) / 2, y + (h - ih * scale) / 2, iw * scale, ih * scale);
  }

  function prepareShards(tier, image) {
    const { shards } = effects[tier];
    for (let i = 0; i < 12; i++) {
      const surface = layer(72, 72);
      const cut = surface.getContext('2d');
      const crop = image.naturalWidth * (i % 3 ? .095 : .20);
      const sx = image.naturalWidth * (.38 + (i % 4) * .082) - crop / 2;
      const sy = image.naturalHeight * (.22 + Math.floor(i / 4) * .25) - crop / 2;
      cut.beginPath();
      cut.moveTo(5 + (i % 3) * 9, 5);
      cut.lineTo(68, 17 + (i % 5) * 8);
      cut.lineTo(16 + (i % 4) * 6, 68);
      cut.closePath();
      cut.clip();
      cut.drawImage(image, sx, sy, crop, crop, 0, 0, 72, 72);
      shards.push(surface);
    }
  }

  function ellipse(x, y, rx, ry) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  }

  function beam(tier, x, y, angle, spread, length, strength) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha = strength;
    ctx.drawImage(effects[tier].beam, -spread / 2, 0, spread, length);
    ctx.restore();
  }

  function platform(x, colors, power) {
    const rx = unit * .37;
    const ry = unit * .065;
    ctx.drawImage(rim, x - rx, floor - ry * 1.18, rx * 2, ry * 3);
    ctx.globalAlpha = clamp(power * .73);
    ellipse(x, floor + ry * .78, rx * .96, ry * .91);
    ctx.strokeStyle = colors[1];
    ctx.stroke();
    for (let i = 0; i < 2; i++) {
      ellipse(x, floor, rx * (.91 - .14 * i), ry * (.86 - .17 * i));
      ctx.globalAlpha = clamp(power * (i ? .54 : 1));
      ctx.strokeStyle = colors[i * 2];
      ctx.lineWidth = i ? 1 : 2;
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    ctx.globalAlpha = 1;
  }

  function facet(cx, cy, a, b, c) {
    ctx.beginPath();
    ctx.moveTo(cx + a.x, cy + a.y);
    ctx.lineTo(cx + b.x, cy + b.y);
    ctx.lineTo(cx + c.x, cy + c.y);
    ctx.closePath();
  }

  function crystal(x, y, size, turn, colors) {
    const sin = Math.sin(turn);
    const cos = Math.cos(turn);
    for (let i = 0; i < vertices.length; i++) {
      const v = vertices[i];
      const p = points[i];
      const z = v.x * sin + v.z * cos;
      const scale = size / (1 - z * .19);
      p.x = (v.x * cos - v.z * sin) * scale;
      p.y = (v.y * .978 - z * .208) * scale;
      p.z = z;
    }
    for (const face of faces) face.depth = points[face.a].z + points[face.b].z + points[face.c].z;
    faces.sort(depthOrder);
    for (const face of faces) {
      const a = points[face.a];
      const b = points[face.b];
      const c = points[face.c];
      const side = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      if (side <= 0) continue;
      facet(x, y, a, b, c);
      const shade = clamp(.5 + (face.depth + (a.x - b.x) / size) * .21);
      ctx.fillStyle = '#0b1737';
      ctx.globalAlpha = 1;
      ctx.fill();
      ctx.globalAlpha = .31 + shade * .57;
      ctx.fillStyle = colors[Math.floor((face.a + face.b) % colors.length)];
      ctx.fill();
      ctx.strokeStyle = colors[2];
      ctx.globalAlpha = .32 + shade * .52;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function crackLines(size, growth, colors) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [start, weight, points] of fissures) {
      const reached = progress(growth, start, Math.min(1, start + .50));
      if (!reached) continue;
      const segments = (points.length / 2 - 1) * reached;
      ctx.beginPath();
      ctx.moveTo(size * points[0], size * points[1]);
      for (let j = 0; j < segments; j++) {
        const i = j * 2;
        const fraction = Math.min(1, segments - j);
        const px = points[i] + (points[i + 2] - points[i]) * fraction;
        const py = points[i + 1] + (points[i + 3] - points[i + 1]) * fraction;
        ctx.lineTo(size * px, size * py);
      }
      ctx.strokeStyle = colors[0];
      ctx.lineWidth = size * weight * 4.8;
      ctx.globalAlpha = .14 + growth * .17;
      ctx.stroke();
      ctx.lineWidth = size * weight * 2;
      ctx.globalAlpha = .55 + growth * .23;
      ctx.stroke();
      ctx.strokeStyle = '#fff5ea';
      ctx.lineWidth = Math.max(.65, size * weight * .67);
      ctx.globalAlpha = .93;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function paintedCrystal(x, y, size, time, tier, angle, split) {
    const front = images[`crystal-${tier}`];
    const alternate = images[`crystal-${angle}-${tier}`];
    const image = alternate?.naturalWidth ? alternate : front;
    const colors = palettes[tier];
    ctx.save();
    if (!image?.naturalWidth) {
      crystal(x, y, size, time * 2.5, colors);
      if (split > 0) {
        ctx.translate(x, y);
        crackLines(size, split, colors);
      }
      ctx.restore();
      return;
    }

    const alternateView = image === alternate;
    const w = alternateView ? size * (angle === 'top' ? 2.13 : 1.76) : size * 2.12;
    const h = w * image.naturalHeight / image.naturalWidth;
    ctx.translate(x, y);
    ctx.rotate((angle === 'side' ? -.23 : 0) + Math.sin(time * 1.76) * .075);
    ctx.scale((angle === 'side' ? .80 : 1) + .075 * Math.sin(time * 2.45), 1);
    ctx.drawImage(image, -w / 2, -h / 2, w, h);
    if (angle !== 'close') {
      const pw = polish.width;
      const ph = polish.height;
      polishContext.clearRect(0, 0, pw, ph);
      polishContext.save();
      polishContext.translate(pw * (.1 + (time * .28 % 1) * .8), 0);
      polishContext.transform(1, 0, -.19, 1, 0, 0);
      polishContext.drawImage(glint, -pw * .09, 0, pw * .18, ph);
      polishContext.restore();
      polishContext.globalCompositeOperation = 'destination-in';
      polishContext.drawImage(image, 0, 0, pw, ph);
      polishContext.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = .45;
      ctx.drawImage(polish, -w / 2, -h / 2, w, h);
    }
    if (split > 0) crackLines(size, split, colors);
    ctx.restore();
  }

  function motes(tier, colors, x, y, elapsed, gathering, bursting, revealed, view) {
    const count = counts[tier];
    const { shards, specks } = effects[tier];
    for (let i = 0; i < count; i++) {
      const p = particles[i];
      const phase = (p.phase + elapsed * p.speed * .24) % 1;
      const travel = bursting ? elapsed * p.speed : 0;
      const radius = (revealed ? .53 + .17 * Math.sin(phase * TAU) :
        bursting ? .025 + travel * 1.28 : 1 - phase * gathering) * p.radius * (bursting ? reach : unit * .61);
      const angle = p.angle + (bursting ? 0 : elapsed * .38 + view.light);
      const confetti = (bursting || revealed) && tier === 'rare' && i % 2 === 0;
      const px = x + Math.cos(angle) * radius * p.depth + phase * unit * view.driftX +
        (confetti ? Math.sin(phase * TAU) * 18 : 0);
      const py = confetti && revealed ? (phase * 1.16 - .08) * height : y + Math.sin(angle) * radius * .8 +
        (revealed ? -phase * unit * .16 : bursting ? travel ** 2 * unit * .13 :
          (1 - phase) * (floor - y) * .61 + phase * unit * view.driftY);
      const opacity = bursting ? clamp(1 - elapsed * .95) :
        revealed ? .36 + Math.sin(phase * Math.PI) * .54 : gathering * (.28 + phase * .63);
      const size = p.size * (tier === 'normal' ? .84 : 1.1) * (bursting ? 1.6 + travel * p.depth : 1);
      ctx.globalAlpha = opacity * p.light;
      ctx.fillStyle = colors[i % colors.length];
      if (bursting && i < Math.max(12, count * .13)) {
        const fragment = shards[i % shards.length];
        const scale = unit * (.047 + p.phase * .12) * (.48 + travel * p.depth * 2.45);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(p.angle + elapsed * p.speed * 6);
        ctx.scale(.16 + .84 * Math.abs(Math.cos(p.angle + elapsed * p.speed * 8)), 1);
        if (fragment) ctx.drawImage(fragment, -scale / 2, -scale / 2, scale, scale);
        else {
          ctx.beginPath();
          ctx.moveTo(-scale * .34, -scale * .45);
          ctx.lineTo(scale * .51, -scale * .19);
          ctx.lineTo(-scale * .12, scale * .46);
          ctx.closePath();
          ctx.fill();
        }
        ctx.strokeStyle = colors[2];
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-scale * .29, -scale * .40);
        ctx.lineTo(scale * .43, -scale * .22);
        ctx.stroke();
        ctx.restore();
      } else if (confetti) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(p.angle + elapsed * p.speed * 3);
        const turn = Math.cos(p.angle + elapsed * p.speed * 9);
        ctx.fillStyle = turn > 0 ? colors[0] : colors[1];
        ctx.fillRect(-size * .5, -size * .9, size * Math.max(.1, Math.abs(turn)), size * 1.8);
        ctx.restore();
      } else if ((bursting || revealed) && tier === 'song' && i % 7 === 0) {
        ellipse(px, py, size, size * .64);
        ctx.fill();
        ctx.fillRect(px + size * .72, py - size * 3, 1.15, size * 3);
        ctx.fillRect(px + size, py - size * 3, size * 1.45, 1.25);
      } else if ((bursting || revealed) && tier === 'super' && i % 4 === 0) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(.8 * Math.sin(phase * TAU) + p.angle * .3);
        const feather = size * 1.65;
        ctx.beginPath();
        ctx.moveTo(-feather, feather * .68);
        ctx.quadraticCurveTo(-feather * .27, -feather * .72, feather * 1.38, -feather * .73);
        ctx.quadraticCurveTo(feather * .97, feather * .48, -feather, feather * .68);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-feather * 1.2, feather * .78);
        ctx.quadraticCurveTo(0, 0, feather * .94, -feather * .49);
        ctx.strokeStyle = colors[2];
        ctx.lineWidth = .7;
        ctx.stroke();
        ctx.restore();
      } else if (p.blur > .34) {
        const diameter = size * (2.8 + p.blur * 1.8);
        ctx.drawImage(specks[i % colors.length], px - diameter / 2, py - diameter / 2, diameter, diameter);
      } else {
        ctx.fillRect(px, py, size * .65, size * .65);
      }
    }
    ctx.globalAlpha = 1;
  }

  function spectrum(t, y, colors, strength) {
    for (let side = -1; side <= 1; side += 2) {
      for (let line = 0; line < colors.length; line++) {
        const rate = (t * .95 + line * .075) % 1;
        ctx.strokeStyle = colors[line];
        ctx.globalAlpha = Math.sin(rate * Math.PI) * strength * .73;
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        for (let i = 0; i < 39; i++) {
          const p = i / 38;
          const x = width / 2 + side * width * .55 * (1 - rate - p * .43);
          const wave = Math.sin(p * 23 + t * 11 + line * .69) * Math.sin(p * Math.PI) ** 2;
          const waveY = y + wave * unit * .09 + (line - 2) * unit * .016;
          if (i === 0) ctx.moveTo(x, waveY);
          else ctx.lineTo(x, waveY);
        }
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;
  }

  function lightning(x, y, count, strength, colors) {
    ctx.globalAlpha = strength;
    ctx.lineWidth = 1.3;
    for (let i = 0; i < count; i++) {
      const angle = i * TAU / count + .19;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      ctx.strokeStyle = colors[i % colors.length];
      ctx.beginPath();
      ctx.moveTo(x + c * 18, y + s * 18);
      for (let j = 1; j < 6; j++) {
        const r = unit * (.05 + .078 * j);
        const bend = unit * .029 * Math.sin(i * 5 + j * 8.17);
        ctx.lineTo(x + c * r - s * bend, y + s * r + c * bend);
      }
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    ctx.globalAlpha = 1;
  }

  function edge(tier, colors, strength) {
    ctx.globalAlpha = strength;
    ctx.strokeStyle = tier === 'song' ? rainbow : colors[0];
    ctx.lineWidth = 2;
    ctx.strokeRect(5, 5, width - 10, height - 10);
    ctx.strokeStyle = colors[3];
    ctx.lineWidth = 1;
    ctx.strokeRect(10.5, 10.5, width - 21, height - 21);
    ctx.globalAlpha = 1;
  }

  function streak(x, y, tilt, thickness, opacity) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.globalAlpha = opacity;
    ctx.drawImage(glint, -thickness / 2, -reach, thickness, reach * 2);
    ctx.restore();
  }

  function cutin(show, t, tier, colors) {
    for (let i = 0; i < show.cutins.length; i++) {
      const cut = show.cutins[i];
      if (t < cut.at || t >= cut.until) continue;
      const base = cut.kind === 'eyes' ? 'eyes-' : 'cutin-';
      const image = images[base + cut.hero];
      if (!image?.naturalWidth) continue;
      const first = i > 0 && show.cutins[i - 1].at === cut.at ? i - 1 : i;
      const pair = show.cutins[first + 1]?.at === cut.at;
      const second = first !== i;
      const p = progress(t, cut.at, cut.until);
      const swing = (1 - ease(p / .18)) - ease((p - .82) / .18);
      const split = pair && cut.kind === 'large';
      const direction = second ? 1 : -1;
      const band = cut.kind === 'eyes' ? Math.min(height * .155, width * .35) : height * .54;
      const center = height * (pair && !split ? (second ? .53 : .33) : .43);
      const slope = Math.min(55, width * .106) * (second && !split ? -.78 : 1);
      const slide = (swing * 1.16 * width + (p - .5) * width * .062) * direction;
      const left = split && second ? width * .50 : -width * .035;
      const right = split && !second ? width * .50 : width * 1.035;
      const topY = center - band / 2;
      const bottomY = center + band / 2;
      const outsideTop = split && second ? .23 * width : 0;
      const outsideBottom = split && second ? -.23 * width : 0;
      const insideTop = split && !second ? .23 * width : 0;
      const insideBottom = split && !second ? -.23 * width : 0;
      ctx.save();
      ctx.translate(slide, 0);
      ctx.beginPath();
      ctx.moveTo(left + outsideTop, topY + slope * .52);
      ctx.lineTo(right + insideTop, topY - slope * .52);
      ctx.lineTo(right + insideBottom, bottomY - slope * .52);
      ctx.lineTo(left + outsideBottom, bottomY + slope * .52);
      ctx.closePath();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#0a102b';
      ctx.fillRect(left - width, topY - Math.abs(slope), width * 3, band + Math.abs(slope) * 2);
      const drawWidth = split ? width * .72 : width * 1.18;
      const drawX = split ? (second ? width * .40 : -width * .12) : -width * .09;
      ctx.globalAlpha = 1;
      cover(image, drawX, topY - Math.abs(slope) * .65, drawWidth, band + Math.abs(slope) * 1.3, 1.03);
      ctx.globalAlpha = .27;
      const rays = effects[tier].rays;
      ctx.drawImage(rays, width * (.06 - p * .32), center - reach * .48, reach, reach * .96);
      ctx.restore();
      ctx.strokeStyle = colors[0];
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.strokeStyle = '#121529';
      ctx.lineWidth = 5.8;
      ctx.stroke();
      ctx.strokeStyle = colors[3];
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
  }

  function draw(show, t, { still = false } = {}) {
    if (still) t = show.duration;
    const [, lights, gather, tell, , crack, burst] = show.beats;
    const revealed = t >= show.revealAt;
    const age = Math.max(0, t - show.revealAt);
    const afterBurst = t >= burst.at;
    const burstAge = t - burst.at;
    const freeze = still || t >= show.duration;
    const time = freeze ? show.duration : t;
    let index = show.shots.length - 1;
    while (index > 0 && time < show.shots[index].at) index--;
    const shot = show.shots[index];
    const tier = shot.color;
    const colors = palettes[tier];
    const bloom = effects[tier].bloom;
    const x = width / 2;
    const y = height * .415;
    const blackout = show.blackout;
    ctx.setTransform(pixel, 0, 0, pixel, 0, 0);
    if (!freeze && blackout && time >= blackout.at && time < blackout.until) {
      ctx.fillStyle = '#050611';
      ctx.fillRect(0, 0, width, height);
      return;
    }

    const venue = venues[`venue-${shot.angle}`];
    const angleCrystal = images[`crystal-${shot.angle}-${tier}`]?.naturalWidth;
    const hasAngle = shot.angle === 'close' ? angleCrystal :
      venue && (shot.angle === 'side' || angleCrystal);
    const angle = !hasAngle || revealed ? 'front' : shot.angle;
    const view = angles[angle];
    let first = index;
    let last = index;
    while (first > 0 && show.shots[first - 1].angle === shot.angle) first--;
    while (last + 1 < show.shots.length && show.shots[last + 1].angle === shot.angle) last++;
    const offset = time - show.shots[first].at;
    const phase = progress(time, show.shots[first].at, Math.min(show.shots[last].until, show.revealAt));
    const movement = freeze ? 0 : Math.sin(offset * 1.7);
    let zoom = 1.12;
    if (!freeze && !revealed) {
      if (shot.move === 'push') zoom += .13 * phase;
      if (shot.move === 'pull') zoom += .33 * (1 - ease(phase));
      if (shot.move === 'dive') zoom += .29 * ease(phase);
    }
    const sway = shot.move === 'orbit' ? .085 : .034;
    const shake = !freeze && angle === 'low' && shot.move === 'shake' && tier === 'super'
      ? Math.sin(offset * 32) * .009 * (1 - phase) : 0;
    ctx.fillStyle = '#121d38';
    ctx.fillRect(0, 0, width, height);
    const background = angle === 'front' || angle === 'close' ? venues.stage : venue;
    if (background) {
      ctx.save();
      ctx.translate(x + unit * (sway * movement + shake), height / 2);
      const roll = angle === 'side' ? view.tilt * .43 : shot.move === 'tilt' && !freeze ? .028 * movement : 0;
      ctx.rotate(roll);
      cover(background, -x, -height / 2, width, height, zoom);
      ctx.restore();
    }
    const power = ease(progress(time, gather.at, tell.at));
    const rise = index > 0 && shot.color !== show.shots[index - 1].color
      ? 1 - progress(time, shot.at, shot.at + .43) : 0;
    ctx.fillStyle = '#080b20';
    ctx.globalAlpha = .69 - .17 * power - (revealed ? .14 : 0);
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = tier === 'song' ? rainbow : colors[1];
    ctx.globalAlpha = .08 + rise * .11;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;

    if (angle !== 'close') {
      for (let i = 0; i < lamps.length; i++) {
        const at = lights.at + .035 * i;
        const on = ease(progress(time, at, at + .26));
        const lx = width * lamps[i];
        const fromBelow = angle === 'top';
        const tilt = view.light + (i - 1.5) * .26 + Math.sin(time * 2 + i) * .04;
        beam(tier, lx, height * (fromBelow ? .82 : .097), tilt + (fromBelow ? Math.PI : 0),
          unit * .41, height * .70, on * .43);
      }
      ctx.globalAlpha = power * .66;
      ctx.drawImage(bloom, x - unit * .62, floor - unit * .085, unit * 1.24, unit * .29);
      ctx.globalAlpha = 1;
      if (angle === 'front') platform(x, colors, .17 + power * .79);
    }

    if (tier === 'song' && !freeze && (angle === 'low' || afterBurst)) {
      spectrum(time, y, colors, revealed ? .33 : .86);
    }

    if (!afterBurst && power > 0) {
      const cy = y + (1 - power) * (floor - y) * .52 + movement * unit * .022;
      const approach = angle === 'close' ? unit * .32 + reach * (.46 + .73 * ease(phase)) :
        unit * (.080 + power * (.146 + .045 * phase)) * view.pitch;
      const size = approach * (1 + shake);
      ctx.globalAlpha = power * (.76 + rise * .23);
      ctx.drawImage(bloom, x - size * 2.6, cy - size * 2.6, size * 5.2, size * 5.2);
      ctx.globalAlpha = 1;
      const split = ease(progress(t, crack.at, burst.at));
      const crystalX = x + unit * (view.driftX * .15 * movement + shake);
      paintedCrystal(crystalX, cy, size, time, tier, angle, angle === 'close' ? 0 : split);
      motes(tier, colors, crystalX, cy, time - gather.at, power, false, false, view);
      if (split > 0 && blackout) lightning(x, cy, 11, .83 * split, colors);
      if (angle === 'close' && split > 0) {
        ctx.save();
        ctx.translate(x, cy);
        crackLines(Math.max(width, height) * .62, split, colors);
        ctx.restore();
      }
      streak(width * (((time * .38) % 1) * 1.28 - .14), y, .64, unit * .5, .07 + rise * .2);
    }

    if (afterBurst) {
      const rays = effects[tier].rays;
      const expand = ease(burstAge / .56);
      const radius = freeze ? unit * 1.5 : reach * (.105 + expand * 1.38);
      const pulse = freeze ? .46 : Math.max(.36, 1 - burstAge * .93);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = pulse * (freeze ? .58 : .85);
      ctx.drawImage(bloom, x - radius / 2, y - radius / 2, radius, radius);
      ctx.translate(x, y);
      ctx.rotate(freeze ? .24 : burstAge * .14);
      ctx.globalAlpha = pulse * .85;
      ctx.drawImage(rays, -radius / 2, -radius / 2, radius, radius);
      ctx.restore();
      if (!freeze && burstAge < 1.12) {
        const rings = tier === 'normal' ? 1 : tier === 'rare' ? 2 : 3;
        for (let i = 0; i < rings; i++) {
          const wave = clamp((burstAge - i * .095) / .63);
          if (!wave || wave === 1) continue;
          const radius = reach * (.04 + ease(wave) * .7);
          ellipse(x, y, radius, radius * (.66 + wave * .28));
          ctx.globalAlpha = (1 - wave) * .82;
          ctx.strokeStyle = colors[i % colors.length];
          ctx.lineWidth = 1 + (1 - wave) * 4;
          ctx.stroke();
        }
        ctx.lineWidth = 1;
        motes(tier, colors, x, y, burstAge, 1, true, false, view);
        streak(x + (burstAge - .44) * width * 2.8, y, -.57, unit * .5, (1 - burstAge / 1.12) * .4);
      } else if (!freeze && revealed && tier !== 'normal') {
        motes(tier, colors, x, y, age, 1, false, true, view);
      }
    }

    edge(tier, colors, .37 + .25 * power + rise * .35);
    if (!freeze && first > 0 && offset < .13) {
      const swipe = offset / .13;
      streak(width * (swipe * 1.48 - .24), y, -.32, unit * .5, .6 * (1 - swipe));
    }
    if (!freeze) cutin(show, t, tier, colors);
  }

  resize();
  for (const [key, image] of Object.entries(images)) {
    if (image.complete && image.naturalWidth) ready(key, image);
  }
  function artLoaded(key, image) {
    ready(key, image);
    onArtReady?.();
  }
  listeners.add(artLoaded);
  polish.width = 210;
  polish.height = 315;
  return {
    draw, resize,
    dispose() {
      listeners.delete(artLoaded);
      for (const surface of [rim, glint, polish]) {
        surface.width = surface.height = 1;
      }
      for (const { bloom, beam: light, rays, specks, shards } of Object.values(effects)) {
        for (const surface of [bloom, light, rays, ...specks, ...shards]) surface.width = surface.height = 1;
      }
      canvas.width = canvas.height = 1;
    },
  };
}
