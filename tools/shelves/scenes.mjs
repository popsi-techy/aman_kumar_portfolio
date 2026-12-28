/** The four shelf cells and what stands in them. One unit is about 20 cm; a cell is 2 wide and its front is at z = 0. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const { PI, sin, cos, tan, sqrt } = Math;
export const R = 2 / sqrt(3), T = 0.062, D = 1;
const FLOOR = -0.46, V = THREE.Vector2;
const hex = (c) => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
const chance = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

const M = {
  oak: { map: 'oak', tint: [0.9, 0.88, 0.86], rough: 0.46 },
  paint: { colour: [0.35, 0.45, 0.555], rough: 0.8, bump: 'plaster' },
  strip: { colour: [0, 0, 0], rough: 1, lamp: true },
  paper: { colour: hex('#e9e3d6'), rough: 0.95 },
  pages: { colour: hex('#ddd3bd'), rough: 0.95 },
  blue: { colour: hex('#28538a'), rough: 0.62 },
  ink: { colour: hex('#25282e'), rough: 0.7 },
  felt: { colour: hex('#1c1e24'), rough: 0.95 },
  gold: { colour: hex('#e2a325'), rough: 0.5 },
  thread: { colour: hex('#dc9c1f'), rough: 0.6 },
  foil: { colour: hex('#e0b04a'), rough: 0.28, metal: true },
  metal: { colour: hex('#b9bdc2'), rough: 0.3, metal: true },
  dark: { colour: hex('#0c0d0f'), rough: 0.22 },
  key: { colour: hex('#17181b'), rough: 0.6 },
  clay: { colour: hex('#e4ddd0'), rough: 0.32 },
  raw: { colour: hex('#a98d6e'), rough: 0.95 },
  coffee: { colour: hex('#1c0d05'), rough: 0.08 },
  leaf: { colour: hex('#4d7f45'), rough: 0.5 },
  soil: { colour: hex('#2c211a'), rough: 1 },
  wood: { colour: hex('#d8b07c'), rough: 0.8 },
  rubber: { colour: hex('#e8e4de'), rough: 0.9 },
};

export function scene(name) {
  const out = [], at = new THREE.Matrix4();
  const add = (geometry, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, parent) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    at.makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z);
    if (parent) at.premultiply(parent);
    g.applyMatrix4(at);
    out.push({ p: g.attributes.position.array, n: g.attributes.normal.array, uv: g.attributes.uv?.array, material });
  };
  const place = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z);
  const box = (w, h, d, r = 0.008, s = 3) => new RoundedBoxGeometry(w, h, d, s, r);
  const lathe = (pts, n = 72) => { const g = new THREE.LatheGeometry(pts.map(([a, b]) => new V(a, b)), n); return g; };
  /** Runs the wood's grain along the board: every face takes a strip of one plank from the drawing. */
  const grained = (g, w, n, shift) => {
    const p = g.attributes.position, m = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), z = p.getZ(i), across = Math.abs(m.getY(i)) > 0.5 ? z + D / 2 : y + T / 2 + D * 0.4, end = Math.abs(m.getX(i)) > 0.9;
      uv.setXY(i, ((end ? y * 0.3 : p.getX(i)) + w) * 0.3 + shift, (n + 0.06 + Math.min(1, across / D) * 0.86) / 5);
    }
    return g;
  };

  // The cell: six mitred boards, a painted back, a floor and two hidden light strips.
  const seed = name.length;
  for (let i = 0; i < 6; i++) {
    const g = box(R, T, D, 0.009, 3), p = g.attributes.position, a = (i * PI) / 3 + PI / 6;
    grained(g, R / 2, (i * 2 + seed) % 5, i * 0.17 + seed * 0.13);
    for (let v = 0; v < p.count; v++) p.setX(v, (p.getX(v) / (R / 2)) * (1 - T / 2 + p.getY(v)) * tan(PI / 6));
    add(g, M.oak, sin(a) * (1 - T / 2), cos(a) * (1 - T / 2), -D / 2, 0, 0, -a);
  }
  const back = new THREE.CircleGeometry(R - 0.03, 6, PI / 6);
  add(back, M.paint, 0, 0, -D + 0.012);
  add(grained(box(2 - 2 * T, 0.05, D - 0.05, 0.007), 1, (seed + 3) % 5, 0.31 + seed * 0.07), M.oak, 0, FLOOR - 0.025, -D / 2 - 0.02);
  for (const s of [-1, 1]) {
    // Tucked behind the front edge of the two roof boards, facing in and back.
    const a = (s * PI) / 6, d = 1 - T - 0.012;
    add(new THREE.PlaneGeometry(0.9, 0.03).rotateX(PI / 2 + 0.5), M.strip, sin(a) * d, cos(a) * d, -0.09, 0, 0, -a);
    add(box(1, 0.026, 0.016, 0.004, 2), M.oak, sin(a) * (d + 0.001), cos(a) * (d + 0.001), -0.064, 0, 0, -a);
  }

  const roll = (x, h, z, len, r = 0.098) => {
    const y = -R + T / cos(PI / 6) + h;
    for (let k = 0, q = r; k < 6; k++, q -= 0.011 + k * 0.0015) add(lathe([[q - 0.004, 0], [q, 0], [q, len], [q - 0.004, len], [q - 0.004, 0]], 56), M.paper, x + (k % 2) * 0.002, y - (r - q) * 0.45, z - len, PI / 2);
  };
  /** Finished drawings, rolled and kept underneath. There are more in each cell. */
  const rolls = (n) => [[0, 0.115], [-0.171, 0.214], [0.171, 0.214], [0, 0.313], [-0.342, 0.313], [0.342, 0.313]].slice(0, n).forEach(([x, h], i) => roll(x, h, -0.07 - ((i * 7) % 5) * 0.022, 0.78));

  const mug = (x, z, turn, tall = 0.3, r = 0.14, coffee = true) => {
    const m = place(x, FLOOR, z, 0, turn);
    add(lathe([[0, 0.004], [r * 0.8, 0.004], [r * 0.83, 0], [r * 0.88, 0.008], [r * 0.88, 0.02]]), M.raw, 0, 0, 0, 0, 0, 0, m);
    add(lathe([[r * 0.88, 0.02], [r * 0.95, 0.04], [r, 0.09], [r, tall - 0.02], [r * 0.985, tall - 0.004], [r * 0.95, tall], [r * 0.91, tall - 0.006], [r * 0.9, tall - 0.03], [r * 0.9, 0.07], [r * 0.7, 0.04], [0, 0.036]], 96), M.clay, 0, 0, 0, 0, 0, 0, m);
    if (coffee) {
      add(lathe([[r * 0.905, tall * 0.8], [0, tall * 0.8]].reverse()), M.coffee, 0, 0, 0, 0, 0, 0, m);
      const curve = new THREE.CatmullRomCurve3([[r * 0.94, tall * 0.78], [r * 1.35, tall * 0.84], [r * 1.72, tall * 0.62], [r * 1.6, tall * 0.34], [r * 0.95, tall * 0.2]].map(([a, b]) => new THREE.Vector3(a, b, 0)));
      add(new THREE.TubeGeometry(curve, 48, 0.02, 16).scale(1, 1, 1.35), M.clay, 0, 0, 0, 0, 0, 0, m);
    }
  };
  const pencil = (m, x, y, z, rx, ry, rz, colour, len = 0.62) => {
    const k = place(x, y, z, rx, ry, rz).premultiply(m), r = 0.017;
    add(new THREE.CylinderGeometry(r, r, len, 6).toNonIndexed(), colour, 0, len / 2, 0, 0, 0, 0, k);
    add(new THREE.CylinderGeometry(0.005, r, 0.055, 24), M.wood, 0, len + 0.0275, 0, 0, 0, 0, k);
    add(new THREE.CylinderGeometry(0.0005, 0.005, 0.016, 12), M.ink, 0, len + 0.063, 0, 0, 0, 0, k);
  };
  const pinned = (map, x, y, w, h, tilt) => {
    const g = new THREE.PlaneGeometry(w, h, 12, 12), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const down = 0.5 - p.getY(i) / h; p.setZ(i, 0.09 * down * down * h + 0.05 * Math.max(0, down + p.getX(i) / w - 0.9) ** 2); }
    g.computeVertexNormals();
    add(g, { map, rough: 0.95, tint: [0.95, 0.95, 0.95] }, x, y, -D + 0.022, 0, 0, tilt);
  };
  const book = (y, w, d, h, turn, x, cover, foil) => {
    const m = place(x, y + h / 2, -0.5, 0, turn);
    add(box(w - 0.05, h - 0.036, d - 0.045, 0.004), M.pages, 0.012, 0, -0.006, 0, 0, 0, m);
    for (const s of [-1, 1]) add(box(w, 0.016, d, 0.005), cover, 0, s * (h / 2 - 0.008), 0, 0, 0, 0, m);
    add(new RoundedBoxGeometry(w, h, 0.03, 4, 0.013), cover, 0, 0, d / 2 - 0.004, 0, 0, 0, m); // spine to the front
    for (const s of foil) add(box(0.014, h * 0.985, 0.002, 0.0008, 1), M.foil, s * w, 0, d / 2 + 0.0115, 0, 0, 0, m);
    add(box(w * 0.3, 0.016, 0.002, 0.0008, 1), M.foil, 0.02, 0, d / 2 + 0.0115, 0, 0, 0, m);
    return y + h;
  };

  if (name === 'education') {
    let y = book(FLOOR, 1.24, 0.76, 0.15, 0.05, -0.02, M.blue, [-0.4, 0.4]);
    y = book(y, 1.12, 0.72, 0.12, -0.07, 0.03, { colour: hex('#cfc4ad'), rough: 0.75 }, [-0.38, 0.38]);
    y = book(y, 1.02, 0.68, 0.14, 0.09, -0.04, { colour: hex('#7d2f2b'), rough: 0.7 }, [-0.4, 0.4]);
    // The cap, tipped towards us so its square shows.
    const cap = place(0.0, y + 0.03, -0.52, 0.3, 0, -0.05);
    add(lathe([[0.27, 0], [0.285, 0.003], [0.29, 0.02], [0.3, 0.17], [0.25, 0.2], [0, 0.215]]), M.felt, 0, 0, 0, 0, 0, 0, cap);
    const top = place(0, 0.215, 0, 0, 0.62).premultiply(cap);
    add(box(0.86, 0.024, 0.86, 0.008), M.felt, 0, 0, 0, 0, 0, 0, top);
    add(new THREE.SphereGeometry(0.026, 24, 16).scale(1, 0.6, 1), M.thread, 0, 0.017, 0, 0, 0, 0, top);
    const cord = new THREE.CatmullRomCurve3([[0, 0.022, 0], [0.12, 0.018, 0.13], [0.3, 0.018, 0.33], [0.428, 0.016, 0.42], [0.446, -0.03, 0.436], [0.446, -0.1, 0.44]].map((v) => new THREE.Vector3(...v)));
    add(new THREE.TubeGeometry(cord, 80, 0.0075, 10), M.thread, 0, 0, 0, 0, 0, 0, top);
    // The tassel hangs straight down whatever the cap does.
    const end = new THREE.Vector3(0.446, -0.1, 0.44).applyMatrix4(top), r = chance(9);
    add(new THREE.SphereGeometry(0.02, 20, 14), M.thread, end.x, end.y, end.z);
    add(lathe([[0.012, -0.012], [0.019, -0.02], [0.02, -0.045], [0.016, -0.055]], 24), M.foil, end.x, end.y, end.z);
    for (let i = 0; i < 90; i++) {
      const a = r() * 2 * PI, s = sqrt(r()), l = 0.2 + r() * 0.025, q = 0.014 * s, e = 0.034 * s;
      const c = new THREE.CatmullRomCurve3([[cos(a) * q, -0.04, sin(a) * q], [cos(a) * e * 0.9, -0.1, sin(a) * e * 0.9], [cos(a) * e + (r() - 0.5) * 0.008, -0.05 - l, sin(a) * e]].map((v) => new THREE.Vector3(...v)));
      add(new THREE.TubeGeometry(c, 8, 0.0028, 5), M.thread, end.x, end.y, end.z);
    }
    // The certificate, across the V underneath.
    const m = place(-0.36, -R + 0.42, -0.36, 0, 0.12, -PI / 2);
    for (const q of [0.082, 0.072, 0.063, 0.055]) add(lathe([[q - 0.004, 0], [q, 0], [q, 0.76], [q - 0.004, 0.76], [q - 0.004, 0]], 56), M.paper, 0, (0.082 - q) * 0.4, (0.082 - q) * 0.3, 0, 0, 0, m);
    add(lathe([[0.083, 0.35], [0.0855, 0.352], [0.0855, 0.408], [0.083, 0.41]], 56), M.blue, 0, 0, 0, 0, 0, 0, m);
  }

  if (name === 'intern') {
    // An open sketchbook, propped against the back.
    const m = place(-0.16, FLOOR + 0.03, -0.5, -0.3, 0.1, 0), w = 0.56, h = 0.76;
    for (const s of [-1, 1]) {
      const g = new THREE.PlaneGeometry(w, h, 24, 2), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const t = s * p.getX(i) / w + 0.5; p.setZ(i, 0.052 * Math.exp(-(((t - 0.16) / 0.2) ** 2)) - 0.05 * Math.exp(-((t / 0.06) ** 2)) + 0.026); }
      g.computeVertexNormals();
      add(g, { map: s < 0 ? 'left' : 'right', rough: 0.95, tint: [0.96, 0.96, 0.96] }, (s * w) / 2, h / 2, 0, 0, 0, 0, m);
      for (let k = 0; k < 5; k++) add(box(w - 0.01, h - 0.004, 0.0035, 0.001, 1), M.pages, s * (w / 2 + 0.004 - k * 0.001), h / 2, 0.018 - k * 0.0052, 0, 0, 0, m);
      add(box(w + 0.02, h + 0.03, 0.014, 0.005), M.blue, s * (w / 2 + 0.01), h / 2, -0.016, 0, 0, 0, m);
    }
    const cup = place(0.66, FLOOR, -0.42), r = chance(5);
    mug(0.66, -0.42, 0, 0.36, 0.145, false);
    [M.gold, M.blue, M.gold, M.ink, M.rubber, M.blue].forEach((c, i) => { const a = i * 1.05 + 0.3; pencil(cup, cos(a) * 0.05, 0.045, sin(a) * 0.05, sin(a) * 0.12, r(), -cos(a) * 0.13, c, 0.5 + r() * 0.13); });
    pencil(place(0, FLOOR + 0.018, 0), -0.02, 0, -0.07, 0, 0.12, PI / 2, M.gold, 0.5);
    add(box(0.13, 0.055, 0.075, 0.016, 5), M.rubber, 0.2, FLOOR + 0.028, -0.13, 0, 0.5);
    pinned('note', 0.52, 0.42, 0.26, 0.26, -0.06);
    rolls(1);
  }

  const screen = (m, w, h, map, bezel) => {
    add(new THREE.PlaneGeometry(w, h), { map, rough: 0.16, glow: true }, 0, h / 2 + bezel, 0, 0, 0, 0, m);
  };
  if (name === 'fulltime') {
    const m = place(-0.17, FLOOR, -0.42, 0, 0.12), w = 1.14, d = 0.7;
    add(new RoundedBoxGeometry(w, 0.034, d, 5, 0.015), M.metal, 0, 0.024, 0, 0, 0, 0, m);
    add(box(w - 0.16, 0.003, 0.36, 0.0012, 1), M.dark, 0, 0.041, -0.095, 0, 0, 0, m);
    for (let row = 0; row < 5; row++) for (let k = 0; k < 13; k++) {
      if (row === 4 && k > 3 && k < 9 && k !== 6) continue;
      const wide = row === 4 && k === 6 ? 0.36 : 0.064;
      add(box(wide, 0.009, 0.058, 0.0035, 2), M.key, (k - 6) * 0.0755, 0.045, -0.235 + row * 0.069, 0, 0, 0, m);
    }
    add(box(0.4, 0.002, 0.2, 0.0008, 1), { colour: hex('#a4a8ad'), rough: 0.2, metal: true }, 0, 0.0412, 0.215, 0, 0, 0, m);
    const lid = place(0, 0.045, -d / 2 + 0.01, -0.17).premultiply(m), h = 0.78;
    add(box(w, h, 0.018, 0.0085, 4), M.metal, 0, h / 2, -0.01, 0, 0, 0, lid);
    add(box(w - 0.014, h - 0.014, 0.004, 0.0018, 1), M.dark, 0, h / 2, 0.0005, 0, 0, 0, lid);
    screen(place(0, 0, 0.0032).premultiply(lid), w - 0.07, (w - 0.07) * 0.625, 'laptop', 0.024);
    mug(0.69, -0.34, -0.5);
    pinned('flow', 0.4, 0.62, 0.42, 0.3, 0.04); pinned('note', -0.5, 0.52, 0.25, 0.25, 0.07);
    rolls(3);
  }

  if (name === 'now') {
    const w = 1.14, h = w * 0.625 + 0.05, up = FLOOR + 0.27;
    add(box(0.42, 0.016, 0.34, 0.006), M.metal, -0.12, FLOOR + 0.008, -0.56);
    add(box(0.13, 0.5, 0.022, 0.009), M.metal, -0.12, FLOOR + 0.25, -0.68, -0.1);
    const m = place(-0.12, up, -0.58, -0.04, 0.05);
    add(new RoundedBoxGeometry(w + 0.04, h, 0.045, 5, 0.018), M.metal, 0, h / 2, -0.026, 0, 0, 0, m);
    add(box(w + 0.026, h - 0.014, 0.004, 0.0018, 1), M.dark, 0, h / 2, -0.0025, 0, 0, 0, m);
    screen(place(0, 0, 0.0004).premultiply(m), w, w * 0.625, 'monitor', 0.025);
    // Blocks that fit together: a component library you can hold.
    const r0 = 0.09, block = (x, y, turn, mat) => {
      const s = new THREE.Shape(Array.from({ length: 6 }, (_, i) => new V(cos((i * PI) / 3) * r0, sin((i * PI) / 3) * r0)));
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.13, bevelEnabled: true, bevelThickness: 0.009, bevelSize: 0.009, bevelSegments: 4 }), uv = g.attributes.uv, p = g.attributes.position;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) * 0.35 + 0.3 + x * 0.4, (3.5 + (p.getY(i) + p.getZ(i) * 0.4) * 0.9) / 5);
      add(g, mat, x, y, -0.3, 0, turn);
    };
    const tall = (r0 + 0.0104) * sqrt(3) / 2, step = (r0 + 0.0104) * 1.5;
    block(0.68 - step, FLOOR + tall, 0, M.oak); block(0.68 + step, FLOOR + tall, 0, M.blue); block(0.68, FLOOR + tall * 2, 0, M.gold);
    // A small plant.
    const px = -0.72, pz = -0.3, r = chance(21);
    add(lathe([[0, 0], [0.09, 0], [0.098, 0.008], [0.122, 0.19], [0.12, 0.2], [0.108, 0.2], [0.104, 0.17], [0, 0.17]]), M.clay, px, FLOOR, pz);
    add(lathe([[0.106, 0.176], [0, 0.182]].reverse()), M.soil, px, FLOOR, pz);
    for (let i = 0; i < 17; i++) {
      const g = new THREE.SphereGeometry(1, 12, 20), p = g.attributes.position, a = i * 2.4, out = 0.15 + 0.6 * (i / 17), len = 0.2 + 0.1 * r();
      for (let v = 0; v < p.count; v++) { const t = (p.getY(v) + 1) / 2, k = sin(PI * Math.min(1, t * 0.92 + 0.08)) ** 0.7; p.setXYZ(v, p.getX(v) * 0.021 * (1 + k * 0.4), t * len, p.getZ(v) * 0.01 + t * t * len * out * 0.8); }
      g.computeVertexNormals();
      add(g, { ...M.leaf, colour: hex(i % 3 ? '#4b7d46' : '#6b9a4f') }, px + sin(a) * 0.035, FLOOR + 0.17, pz + cos(a) * 0.035, 0, a, 0);
    }
    rolls(6);
  }
  return out;
}
