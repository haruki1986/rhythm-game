import {
  AmbientLight, BoxGeometry, DirectionalLight, Group, Mesh, MeshLambertMaterial,
  OrthographicCamera, Scene, SphereGeometry, WebGLRenderer,
} from '../../vendor/three.module.js';
import { getItem } from '../game/items.js';

export function createDancer(canvas, { hero, wearing } = {}) {
  let renderer;
  try {
    const context = canvas.getContext('webgl2', { alpha: true, antialias: false });
    if (context) renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: false });
  } catch {
    // Leave the note canvas running on devices without usable WebGL.
  }
  if (!renderer) {
    const noop = () => {};
    return { setBeat: noop, setQuality: noop, cheer: noop, sad: noop, render: noop, dispose: noop };
  }

  const scene = new Scene();
  const camera = new OrthographicCamera(-2, 2, 3.7, -3.7, 0.1, 40);
  camera.position.set(3.1, 4.0, 14);
  camera.lookAt(0, 3.25, 0);
  scene.add(new AmbientLight('#b9baff', 1.5));
  const key = new DirectionalLight('#fff1db', 2.4);
  key.position.set(-3, 7, 5);
  scene.add(key);
  const rim = new DirectionalLight('#40dcff', 2);
  rim.position.set(2, 3, -4);
  scene.add(rim);

  const box = new BoxGeometry(1, 1, 1);
  const sphere = new SphereGeometry(0.5, 12, 8);
  const materials = [];
  function material(color) {
    const surface = new MeshLambertMaterial({ color });
    materials.push(surface);
    return surface;
  }
  const colorOf = kind => getItem(wearing?.[kind])?.look.color;
  const yura = hero === 'yura';
  const navy = material('#22203d');
  const skin = material('#dba899');
  const hair = material(yura ? '#a3574a' : '#a09297');
  const accent = material(yura ? '#df709d' : '#21cedb');
  const eyes = material(yura ? '#32bcb3' : '#e2a449');
  const top = material(colorOf('top') ?? '#22203d');
  const lining = material(colorOf('top') ?? '#e0ddec');
  const bottom = material(colorOf('bottom') ?? '#22203d');
  const shoes = material(colorOf('shoes') ?? '#e0ddec');

  function part(parent, geometry, material, x, y, z, w, h, d) {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    parent.add(mesh);
    return mesh;
  }

  function joint(parent, x, y) {
    const group = new Group();
    group.position.set(x, y, 0);
    parent.add(group);
    return group;
  }

  const body = joint(scene, 0, 3.16);
  part(body, box, top, 0, 0.88, 0, 1.36, 1.7, 0.63);
  part(body, box, lining, -0.40, 0.9, 0.02, 0.61, 1.72, 0.68);
  part(body, box, accent, 0.64, 0.38, 0.28, 0.07, 0.65, 0.07);
  part(body, sphere, lining, 0, 1.58, -0.2, 1.15, 0.65, 0.75);
  part(body, box, skin, 0, 1.78, 0, 0.39, 0.37, 0.40);
  const head = joint(body, 0, 2.31);
  head.scale.setScalar(0.8);
  part(head, sphere, skin, 0, 0, 0.04, 0.89, 1, 0.8);
  part(head, sphere, hair, 0, 0.23, -0.08, 1.05, 0.74, 0.92);
  part(head, sphere, hair, -0.22, 0.24, 0.32, 0.37, 0.58, 0.31).rotation.z = -0.5;
  part(head, sphere, accent, 0.39, 0.10, 0.03, 0.13, 0.5, 0.38).rotation.z = -0.3;
  if (yura) part(head, sphere, hair, -0.42, -0.38, -0.23, 0.37, 1.15, 0.43).rotation.z = -0.32;
  const headColor = colorOf('head');
  if (headColor) part(head, sphere, material(headColor), 0, 0.48, 0.01, 1.14, 0.45, 1.04);
  const accessoryColor = colorOf('accessory');
  if (accessoryColor) part(body, box, material(accessoryColor), 0, 1.51, 0.35, 0.75, 0.16, 0.12);
  for (const side of [-1, 1]) {
    part(head, box, navy, side * 0.17, 0.04, 0.414, 0.16, 0.055, 0.025);
    part(head, box, eyes, side * 0.16, 0.02, 0.431, 0.065, 0.06, 0.012);
  }

  const limbs = [-1, 1].map(side => {
    const sleeve = side < 0 ? lining : top;
    const arm = joint(body, side * 0.77, 1.44);
    part(arm, box, sleeve, 0, -0.39, 0, 0.44, 0.84, 0.45);
    const elbow = joint(arm, 0, -0.77);
    part(elbow, box, sleeve, 0, -0.30, 0, 0.40, 0.67, 0.40);
    part(elbow, box, accent, 0, -0.56, 0, 0.41, 0.10, 0.41);
    part(elbow, sphere, skin, 0, -0.69, 0, 0.32, 0.31, 0.33);

    const leg = joint(body, side * 0.34, 0.11);
    part(leg, box, bottom, 0, -0.76, 0, 0.57, 1.6, 0.62);
    const knee = joint(leg, 0, -1.46);
    part(knee, box, bottom, 0, -0.63, 0, 0.44, 1.38, 0.48);
    part(knee, box, shoes, 0, -1.40, 0.14, 0.52, 0.34, 0.87);
    part(knee, box, accent, 0, -1.39, 0.45, 0.50, 0.13, 0.12);
    return { arm, elbow, leg, knee, side };
  });

  let beat = 0;
  let quality = 'high';
  let pose = 0;
  let skip = false;
  let sizeDirty = true;
  let width = 0;
  let height = 0;

  function render() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    if (w !== width || h !== height || sizeDirty) {
      width = w;
      height = h;
      const ratio = quality === 'high' ? Math.min(2, globalThis.devicePixelRatio || 1) : 1;
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      camera.left = -3.7 * w / h;
      camera.right = -camera.left;
      camera.updateProjectionMatrix();
      sizeDirty = false;
    } else if (quality === 'low') {
      skip = !skip;
      if (skip) return;
    }

    const step = Math.sin(beat * Math.PI);
    const bounce = (1 - Math.cos(beat * Math.PI * 2)) * 0.5;
    body.position.y = 3.16 - bounce * 0.15 + pose * 0.08;
    body.rotation.z = 0.09 * step;
    head.rotation.x = -pose * 0.16;
    head.rotation.y = 0.22 * step;
    for (const { arm, elbow, leg, knee, side } of limbs) {
      arm.rotation.z = side * (0.26 + bounce * 0.42 + Math.max(0, pose) * 1.3);
      arm.rotation.x = -0.35 - side * 0.32 * step;
      elbow.rotation.x = -0.45 - 0.55 * bounce;
      leg.rotation.z = side * (0.12 + bounce * 0.10);
      leg.rotation.x = -0.10 - side * 0.20 * step - 0.24 * bounce;
      knee.rotation.x = 0.10 + 0.48 * bounce;
    }
    renderer.render(scene, camera);
  }

  return {
    setBeat(value) { beat = value; },
    setQuality(level) {
      if (level === quality) return;
      quality = level;
      skip = false;
      sizeDirty = true;
    },
    cheer() { pose = 1; },
    sad() { pose = -1; },
    render,
    dispose() {
      box.dispose();
      sphere.dispose();
      for (const material of materials) material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
