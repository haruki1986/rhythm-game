// 1枚の絵をパーツに分け、網目ごとゆがめて動かす（Live2Dに似た考え方の自作）。
const STEP = 14;
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;

// 行列 [a, b, c, d, e, f]：x' = a x + c y + e,  y' = b x + d y + f
const mul = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
function about([x, y], angle, sx = 1, sy = 1, dx = 0, dy = 0) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const a = c * sx;
  const b = s * sx;
  const k = -s * sy;
  const d = c * sy;
  return [a, b, k, d, x + dx - a * x - k * y, y + dy - b * x - d * y];
}
const apply = (m, [x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
// 骨 from→to を、別の2点の間に置く
function place(from, to, p, q) {
  const l0 = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const l1 = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const turn = Math.atan2(q[1] - p[1], q[0] - p[0]) - Math.atan2(to[1] - from[1], to[0] - from[0]);
  // 長さだけを縮め、太さは保つ
  const axis = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const s = l1 / l0;
  const c = Math.cos(axis);
  const n = Math.sin(axis);
  const scale = [c * c * s + n * n, c * n * (s - 1), c * n * (s - 1), n * n * s + c * c, 0, 0];
  const spin = [Math.cos(turn), Math.sin(turn), -Math.sin(turn), Math.cos(turn), 0, 0];
  const m = mul(spin, scale);
  m[4] = p[0] - m[0] * from[0] - m[2] * from[1];
  m[5] = p[1] - m[1] * from[0] - m[3] * from[1];
  return m;
}

export const REST = {
  hipX: 0, hipY: 0, hip: 0, chest: 0, breath: 0, head: 0, yaw: 0, nod: 0, sway: 0,
  outL: 0, bendL: 0, wristL: 0, foreL: 1, outR: 0, bendR: 0, wristR: 0, foreR: 1,
  footL: 0, footR: 0, liftL: 0, liftR: 0, blink: 0, smile: 0,
};

export async function loadPuppet(url) {
  const data = await (await fetch(url + '.json')).json();
  const image = new Image();
  image.src = url + '.webp';
  await image.decode();
  return { data, image };
}

const VERTEX = `#version 300 es
in vec2 pos; in vec2 uv; in vec2 src; uniform vec4 view; out vec2 vUv; out vec2 vSrc;
uniform vec4 lens; uniform vec2 pivot;
void main(){
  vUv=uv; vSrc=src;
  // pivot: 回転の中心の高さと、画面の横/縦。lens: 回転の cos・sin、左右と上下の遠近
  vec2 q=pos*view.xy+view.zw-vec2(0.,pivot.x);
  q.x*=pivot.y;
  q=vec2(q.x*lens.x-q.y*lens.y,q.x*lens.y+q.y*lens.x);
  float w=1.+dot(q,lens.zw);
  gl_Position=vec4(q.x/pivot.y,q.y+pivot.x*w,0.,w);
}`;
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv; in vec2 vSrc; out vec4 color;
uniform sampler2D art; uniform vec2 toBlink; uniform vec2 toSmile; uniform vec2 face;
uniform vec4 eyes; uniform vec4 mouth; uniform vec4 light; uniform float fade;
float inside(vec4 b){ vec2 p=smoothstep(b.xy,b.xy+4.,vSrc)*(1.-smoothstep(b.zw-4.,b.zw,vSrc)); return p.x*p.y; }
void main(){
  color=texture(art,vUv);
  if(face.x>0.) color=mix(color,texture(art,vUv+toBlink),face.x*inside(eyes));
  if(face.y>0.) color=mix(color,texture(art,vUv+toSmile),face.y*inside(mouth));
  color.rgb*=light.rgb;
  color*=clamp(gl_FragCoord.y/max(fade,1.),0.,1.);
}`;

export function createPuppet(canvas, { data, image }) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  ['pos', 'uv', 'src'].forEach((name, i) => gl.bindAttribLocation(program, i, name));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const at = name => gl.getUniformLocation(program, name);
  const U = Object.fromEntries(['view', 'toBlink', 'toSmile', 'face', 'eyes', 'mouth', 'light', 'lens', 'pivot', 'fade'].map(n => [n, at(n)]));
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const [aw, ah] = data.size;
  const B = data.bones;
  const L = data.layers;
  function grid(name) {
    const { box: [x0, y0, x1, y1], at: [u, v] } = L[name];
    const nx = Math.ceil((x1 - x0) / STEP);
    const ny = Math.ceil((y1 - y0) / STEP);
    const points = [];
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) points.push([mix(x0, x1, i / nx), mix(y0, y1, j / ny)]);
    }
    const index = [];
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i;
        index.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1);
      }
    }
    const buffer = new Float32Array(points.length * 6);
    points.forEach(([x, y], i) => buffer.set([x, y, (x - x0 + u) / aw, (y - y0 + v) / ah, x, y], i * 6));
    const vbo = gl.createBuffer();
    const ibo = gl.createBuffer();
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, buffer, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 2, gl.FLOAT, false, 24, i * 8);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
    return { points, buffer, vbo, vao, count: index.length };
  }
  const parts = ['body', 'head', 'armL', 'armR'].filter(name => L[name]);
  const meshes = Object.fromEntries(parts.map(name => [name, grid(name)]));
  const shift = name => [(L[name].at[0] - L.head.at[0]) / aw, (L[name].at[1] - L.head.at[1]) / ah];
  gl.uniform2fv(U.toBlink, shift('blink'));
  gl.uniform2fv(U.toSmile, shift('smile'));
  gl.uniform4fv(U.eyes, data.face.eyes);
  gl.uniform4fv(U.mouth, data.face.mouth);

  const mid = B.hip[0];
  const hipJoint = { L: [B.kneeL[0] + 16, B.hip[1] + 45], R: [B.kneeR[0] - 16, B.hip[1] + 45] };

  function bonesFor(p) {
    const hip = about(B.hip, p.hip, 1, 1, p.hipX, p.hipY);
    const chest = mul(hip, about([B.hip[0], B.hip[1] - 60], p.chest, 1 + p.breath * 0.4, 1 + p.breath));
    const head = mul(chest, about(B.neck, p.head, 1, 1 - Math.abs(p.nod) * 0.05, 0, p.nod * 5));
    const leg = {};
    for (const [s, sign] of [['L', -1], ['R', 1]]) {
      const top = apply(hip, hipJoint[s]);
      const knee = B['knee' + s];
      const ankle = B['ankle' + s];
      const foot = [ankle[0] + p['foot' + s], ankle[1] - p['lift' + s]];
      const l1 = Math.hypot(knee[0] - hipJoint[s][0], knee[1] - hipJoint[s][1]);
      const l2 = Math.hypot(ankle[0] - knee[0], ankle[1] - knee[1]);
      const d = Math.hypot(foot[0] - top[0], foot[1] - top[1]);
      // 正面を向いたひざの曲げ：大半は縮み、残りを外への曲がりで見せる
      const k = mix(1, d / (l1 + l2), d < l1 + l2 ? 0.86 : 1.002);
      const a = l1 * k;
      const b = l2 * k;
      const cos = Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d)));
      const angle = Math.atan2(foot[1] - top[1], foot[0] - top[0]) - sign * Math.acos(cos);
      const kneeAt = [top[0] + Math.cos(angle) * a, top[1] + Math.sin(angle) * a];
      leg[s] = {
        thigh: place(hipJoint[s], knee, top, kneeAt),
        shin: place(knee, ankle, kneeAt, foot),
        foot: [1, 0, 0, 1, foot[0] - ankle[0], foot[1] - ankle[1]],
      };
    }
    return { hip, chest, head, leg };
  }

  function blend(point, list) {
    let x = 0;
    let y = 0;
    for (const [m, w] of list) {
      if (!w) continue;
      const q = apply(m, point);
      x += q[0] * w;
      y += q[1] * w;
    }
    return [x, y];
  }

  const movers = {
    body(point, b, p) {
      const [x, y] = point;
      if (!L.armL && y > B.shoulderL[1] && y < B.wristL[1] + 220) {
        // 腕を切り分けていない絵では、体から離れた所だけを少し回す
        const s = x < mid ? 'L' : 'R';
        const sign = s === 'L' ? 1 : -1;
        const line = mix(B['shoulder' + s][0], B['wrist' + s][0] + sign * 45, (y - B.shoulderL[1]) / (B.wristL[1] - B.shoulderL[1]));
        const away = smooth(-12, 22, (line - x) * sign) * smooth(B.shoulderL[1], B.elbowL[1], y);
        if (away) {
          const q = apply(about(B['shoulder' + s], sign * (p['out' + s] + p['bend' + s] * 0.5 - 0.04) * away), point);
          const c = 1 - smooth(B.hip[1] - 230, B.hip[1] + 10, B.elbowL[1]);
          return blend(q, [[b.chest, c], [b.hip, 1 - c]]);
        }
      }
      if (y < B.hip[1] + 20) {
        const c = 1 - smooth(B.hip[1] - 230, B.hip[1] + 10, y);
        const h = y < B.neck[1] + 8 ? 1 - smooth(B.neck[1] - 26, B.neck[1] + 8, y) : 0;
        return blend(point, [[b.head, h], [b.chest, c * (1 - h)], [b.hip, 1 - c]]);
      }
      const side = b.leg[x < mid ? 'L' : 'R'];
      const t = smooth(B.hip[1] + 20, B.hip[1] + 130, y);
      const knee = smooth(B.kneeL[1] - 60, B.kneeL[1] + 60, y);
      const foot = smooth(B.ankleL[1] - 45, B.ankleL[1] + 15, y);
      return blend(point, [
        [b.hip, 1 - t], [side.thigh, t * (1 - knee)], [side.shin, t * knee * (1 - foot)], [side.foot, t * knee * foot],
      ]);
    },
    head(point, b, p) {
      let [x, y] = point;
      const [cx, cy] = data.face.center;
      const dx = (x - cx) / 105;
      const dy = (y - cy) / 120;
      const front = Math.max(0, 1 - dx * dx - dy * dy * 0.5);
      x += p.yaw * (front * 13 - 3);
      y += p.nod * front * 6;
      const tips = Math.max(smooth(0.5, 1.0, Math.abs(dx)) * smooth(-0.8, 0.3, dy), smooth(-0.85, -1.05, dy) * 1.4);
      x += p.sway * tips * 9;
      y += Math.abs(p.sway) * tips * -2;
      // 肩より下へ垂れる結んだ髪は、先ほど大きくゆれる
      const tail = smooth(B.neck[1], B.neck[1] + 210, point[1]);
      x += p.sway * tail * 11;
      return apply(b.head, [x, y]);
    },
  };
  for (const s of ['L', 'R']) {
    const e = B['elbow' + s];
    const w = B['wrist' + s];
    const sh = B['shoulder' + s];
    const axis = [(e[0] - sh[0]), (e[1] - sh[1])];
    const len = Math.hypot(...axis);
    const sign = s === 'L' ? 1 : -1;
    // 関節の前後で角度を少しずつ変え、曲げても太さがつぶれないようにする
    movers['arm' + s] = (point, b, p) => {
      const along = ((point[0] - sh[0]) * axis[0] + (point[1] - sh[1]) * axis[1]) / len;
      const t = smooth(-42, 62, along);
      const f = smooth(len - 62, len + 50, along);
      const h = smooth(w[1] - 16, w[1] + 20, point[1]);
      const fs = p['fore' + s];
      let q = point;
      // 上げた腕の付け根は、体の側へ太さを足す
      const nx = -axis[1] / len * sign;
      const ny = axis[0] / len * sign;
      const side = (point[0] - sh[0]) * nx + (point[1] - sh[1]) * ny;
      const raise = Math.max(0, Math.min(1, p['out' + s] / 1.1));
      const pad = raise * 0.75 * smooth(-30, 60, along) * (1 - smooth(70, len, along)) * Math.abs(side);
      const way = Math.sign(side) * pad * (point[0] * sign > sh[0] * sign ? 1 : 0.15);
      q = [q[0] + nx * way, q[1] + ny * way];
      // 前へ出した腕は、ひじから先を短く見せる
      q = [q[0], q[1] - Math.max(0, Math.min(q[1], w[1]) - e[1]) * (1 - fs)];
      const wristAt = [w[0], w[1] - (w[1] - e[1]) * (1 - fs)];
      q = apply(about(wristAt, sign * p['wrist' + s] * h), q);
      q = apply(about(e, sign * p['bend' + s] * f), q);
      const up = Math.max(0, p['out' + s] - 0.5) * 20 * t;
      q = apply(about(sh, sign * p['out' + s] * t, 1, 1, sign * up * 0.3, -up), q);
      return apply(b.chest, q);
    };
  }

  function draw(pose, { area, light = [1, 1, 1], lens = {} } = {}) {
    const p = { ...REST, ...pose };
    const ratio = Math.min(globalThis.devicePixelRatio || 1, 3) * (draw.scale ?? 1);
    const w = Math.round(canvas.clientWidth * ratio);
    const h = Math.round(canvas.clientHeight * ratio);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const view = area ?? { x: 512, top: -60, bottom: 1530 };
    const sy = 2 / (view.bottom - view.top);
    const sx = sy * h / w;
    gl.uniform4f(U.view, sx, -sy, -view.x * sx, 1 + view.top * sy);
    gl.uniform4f(U.light, light[0], light[1], light[2], 1);
    const { roll = 0, key = 0, side = 0, middle = 0, fade = 0 } = lens;
    gl.uniform4f(U.lens, Math.cos(roll), Math.sin(roll), side, key);
    gl.uniform2f(U.pivot, middle, w / h);
    gl.uniform1f(U.fade, fade * h);
    const bones = bonesFor(p);
    for (const name of parts) {
      const mesh = meshes[name];
      const move = movers[name];
      for (let i = 0; i < mesh.points.length; i++) {
        const q = move(mesh.points[i], bones, p);
        mesh.buffer[i * 6] = q[0];
        mesh.buffer[i * 6 + 1] = q[1];
      }
      gl.uniform2f(U.face, name === 'head' ? p.blink : 0, name === 'head' ? p.smile : 0);
      gl.bindVertexArray(mesh.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh.buffer);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
    }
  }
  return {
    draw,
    setScale(value) { draw.scale = value; },
    dispose() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
