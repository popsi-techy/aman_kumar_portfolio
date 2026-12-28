import * as THREE from 'three';
import { mesh } from './materials';

/** Where they sit, in head space: the band's curve, and the middle of the cups. The fur is pressed flat along it. */
export const FIT = { rx: 0.578, ry: 0.5, y: 0.29, z: -0.02, cup: 0.155 };

/** Fine creases, for leather. */
let hide: THREE.CanvasTexture | undefined;
function leatherGrain() {
  if (hide) return hide;
  const N = 256, c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = N;
  const image = g.createImageData(N, N), n = 22, r = (i: number, j: number, k: number) => { const s = Math.sin(((i + n) % n) * 127.1 + ((j + n) % n) * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
  for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o += 4) {
    const u = (x / N) * n, v = (y / N) * n, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9;
    for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) { const d = Math.hypot(i + p + r(i + p, j + q, 0) - u, j + q + r(i + p, j + q, 1) - v); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    image.data.set([0, 0, 0, 255], o); image.data[o] = image.data[o + 1] = image.data[o + 2] = 255 * Math.min(1, (b - a) * 3.2);
  }
  g.putImageData(image, 0, 0); hide = new THREE.CanvasTexture(c); hide.wrapS = hide.wrapT = THREE.RepeatWrapping; hide.anisotropy = 4; return hide;
}

/** A strap bent over the head. `width` runs front to back, `thick` out from the head; both may change along it. */
function strap(from: number, to: number, out: (t: number) => number, width: (t: number) => number, thick: (t: number) => number, square: number, repeat = 10, steps = 120) {
  const sides = 24, at: number[] = [], uv: number[] = [], index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, a = from + (to - from) * t, cap = Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - Math.min(t, 1 - t) * steps / Math.max(4, steps * 0.045)) ** 2)), x = Math.cos(a), y = Math.sin(a);
    const nx = x / FIT.rx, ny = y / FIT.ry, l = Math.hypot(nx, ny);
    for (let s = 0; s <= sides; s++) {
      const b = (s / sides) * Math.PI * 2, p = Math.sign(Math.cos(b)) * Math.abs(Math.cos(b)) ** square * thick(t) * cap, q = Math.sign(Math.sin(b)) * Math.abs(Math.sin(b)) ** square * width(t) * (0.6 + 0.4 * cap), k = out(t) + p;
      at.push(x * FIT.rx + (nx / l) * k, y * FIT.ry + (ny / l) * k, q); uv.push(t * repeat, s / sides);
      if (i < steps && s < sides) { const o = i * (sides + 1) + s, m = o + sides + 1; index.push(o, m, o + 1, o + 1, m, m + 1); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setIndex(index); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  return g;
}

/** Studio headphones: anodised metal, polished steel and stitched leather. */
export function createStudioHeadphones(tint: string) {
  const cans = new THREE.Group(), { PI } = Math;
  const anodised = new THREE.MeshPhysicalMaterial({ color: tint, metalness: 0.72, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.16 });
  const steel = new THREE.MeshPhysicalMaterial({ color: '#d9dce0', metalness: 1, roughness: 0.17 });
  const dark = new THREE.MeshPhysicalMaterial({ color: '#1b2430', metalness: 0.3, roughness: 0.5 });
  const leather = new THREE.MeshPhysicalMaterial({ color: '#e9d9c0', roughness: 0.52, clearcoat: 0.22, clearcoatRoughness: 0.42, bumpMap: leatherGrain(), bumpScale: 1.1 });
  const stitch = new THREE.MeshStandardMaterial({ color: '#fdf6e6', roughness: 0.8 });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D = cans) => { const x = mesh(g, m); to.add(x); return x; };

  // The band: a sprung metal strap over a padded one, sewn into ribs.
  const lo = 0.2, hi = PI - 0.2, taper = (t: number) => 0.034 + 0.03 * Math.sin(PI * t) ** 0.8;
  add(strap(lo, hi, () => 0.016, taper, () => 0.015, 0.45), anodised);
  for (const s of [-1, 1]) { const wire = add(strap(lo, hi, () => 0.027, () => 0.0042, () => 0.0042, 1, 1), steel); const p = wire.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + s * taper(Math.floor(i / 25) / 120) * 0.98); wire.geometry.computeVertexNormals(); }
  const ribs = 11, pad = (t: number) => 0.02 + 0.007 * Math.abs(Math.sin(t * PI * ribs)) ** 0.5;
  const cushion = add(strap(0.42, PI - 0.42, () => -0.012, (t) => taper(0.12 + t * 0.76) * (0.9 + 0.1 * Math.abs(Math.sin(t * PI * ribs)) ** 0.5), pad, 0.7, 12, 220), leather); cushion.castShadow = false;

  for (const s of [-1, 1]) {
    // Slider: a steel blade that runs out of the band and down to the fork.
    const end = new THREE.Vector3(s * Math.cos(lo) * (FIT.rx + 0.012), Math.sin(lo) * FIT.ry, 0);
    const housing = add(new THREE.CapsuleGeometry(0.036, 0.035, 8, 20), anodised); housing.scale.set(0.55, 1, 1.15); housing.position.copy(end).add(new THREE.Vector3(0, 0.012, 0)); housing.rotation.z = s * 0.2;
    const cup = new THREE.Group(); cup.position.set(s * 0.515, -0.012, 0); cup.rotation.set(0, (s * PI) / 2, 0); cup.rotation.order = 'YXZ'; cup.rotation.x = -0.1; cans.add(cup);
    // In here z points away from the head.
    const fork = add(new THREE.TorusGeometry(0.176, 0.0105, 12, 44, PI), steel, cup); fork.position.z = 0.088; fork.scale.z = 1.5;
    const blade = add(new THREE.CapsuleGeometry(0.012, 0.05, 6, 14), steel, cup); blade.position.set(0, 0.196, 0.08); blade.scale.z = 0.6;
    for (const k of [-1, 1]) { const pin = add(new THREE.CylinderGeometry(0.021, 0.021, 0.02, 28), steel, cup); pin.rotation.z = PI / 2; pin.position.set(k * 0.17, 0, 0.088); }

    // Ear cushion: soft, gathered at the seam, squashed a little against the fur.
    const ring = new THREE.TorusGeometry(0.108, 0.05, 28, 96), at = ring.attributes.position, uv = ring.attributes.uv;
    for (let i = 0; i < at.count; i++) { const x = at.getX(i), y = at.getY(i), a = Math.atan2(y, x), l = Math.hypot(x, y), out = Math.max(0, (l - 0.108) / 0.05), k = 1 - 0.022 * out * (0.5 + 0.5 * Math.sin(a * 38 + 2 * Math.sin(a * 5))); at.setXY(i, x * k, y * k); at.setZ(i, at.getZ(i) * 0.86); uv.setXY(i, uv.getX(i) * 9, uv.getY(i) * 3); }
    ring.computeVertexNormals(); add(ring, leather, cup).position.z = 0.012;
    // Turned housing, with a bright chamfer where the tool passed last.
    const turned = (points: [number, number][]) => new THREE.LatheGeometry(points.map(([r, z]) => new THREE.Vector2(r, z)), 88).rotateX(PI / 2);
    add(turned([[0.105, 0.036], [0.146, 0.036], [0.151, 0.041], [0.151, 0.05], [0.146, 0.054], [0.1, 0.054]]), dark, cup);
    add(turned([[0.1, 0.052], [0.152, 0.052], [0.1575, 0.0575], [0.1575, 0.092], [0.154, 0.1005], [0.147, 0.106], [0.128, 0.113]]), anodised, cup);
    add(turned([[0.13, 0.1122], [0.1265, 0.1155], [0.1225, 0.1145], [0.1205, 0.109]]), steel, cup);
    // The outer face dishes in, cut with fine rings that catch the light.
    const face = new THREE.MeshPhysicalMaterial({ color: tint, metalness: 0.85, roughness: 0.24, clearcoat: 0.4, clearcoatRoughness: 0.1 });
    face.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace = position.xy;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFace;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nfloat rr = length(vFace); normal = normalize(normal + (viewMatrix * vec4(0.)).xyz + vec3(vFace / max(rr, .001), 0.) * sin(rr * 1500.) * .05);');
    };
    face.customProgramCacheKey = () => 'turned-face';
    add(turned([[0.0005, 0.1], [0.05, 0.101], [0.09, 0.1045], [0.121, 0.1095]].reverse() as [number, number][]), face, cup);
    const hex = new THREE.Shape(Array.from({ length: 6 }, (_, i) => new THREE.Vector2(Math.sin((i * PI) / 3) * 0.042, Math.cos((i * PI) / 3) * 0.042))); hex.holes.push(new THREE.Path(Array.from({ length: 6 }, (_, i) => new THREE.Vector2(Math.sin((-i * PI) / 3) * 0.03, Math.cos((-i * PI) / 3) * 0.03))));
    add(new THREE.ExtrudeGeometry(hex, { depth: 0.006, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 2 }), steel, cup).position.z = 0.1;
    // A few stitches where the cushion meets the metal.
    const thread = new THREE.CapsuleGeometry(0.0022, 0.009, 3, 6), sewn = new THREE.InstancedMesh(thread, stitch, 44), o = new THREE.Object3D();
    for (let i = 0; i < 44; i++) { const a = (i / 44) * PI * 2; o.position.set(Math.cos(a) * 0.1495, Math.sin(a) * 0.1495, 0.031); o.rotation.set(0, 0, a); o.updateMatrix(); sewn.setMatrixAt(i, o.matrix); }
    cup.add(sewn);
  }
  cans.position.set(0, FIT.y, FIT.z);
  return cans;
}
