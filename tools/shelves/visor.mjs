/** The inside of Waggle's armoured helmet, as the eye sees it: `visor-wide` for landscape windows, `visor-tall` for phones. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const { PI, sin, cos, hypot, atan2 } = Math;
export const VIEW = { 'visor-wide': { aspect: 1.6, half: 0.62 }, 'visor-tall': { aspect: 0.5, half: 0.8 } };
const M = {
  gold: { colour: [0.72, 0.4, 0.045], rough: 0.36, wear: 0.62 },
  steel: { colour: [0.42, 0.44, 0.47], rough: 0.36, metal: true, wear: 0.9 },
  gun: { colour: [0.13, 0.14, 0.16], rough: 0.42, metal: true, wear: 0.72 },
  dark: { colour: [0.035, 0.037, 0.042], rough: 0.5, wear: 0.78 },
  rubber: { colour: [0.018, 0.018, 0.02], rough: 0.7 },
  copper: { colour: [0.7, 0.36, 0.2], rough: 0.3, metal: true },
  lamp: { colour: [0, 0, 0], rough: 1, lamp: true },
};
export function visor(name) {
  const { aspect, half } = VIEW[name], tall = aspect < 1, out = [], at = new THREE.Matrix4(), W = half * aspect, H = half;
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const add = (geometry, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    z = -1.3 + (z + 1.3) * 0.65;
    at.makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z); g.applyMatrix4(at);
    out.push({ p: g.attributes.position.array, n: g.attributes.normal.array, uv: null, material });
  };
  // Half the outline of the opening, mirrored: a brow with a notch, swept corners, and a bridge over the nose.
  const right = tall
    ? [[0, 0.8], [0.2, 0.84], [0.62, 0.84], [0.86, 0.72], [0.9, 0.4], [0.9, -0.5], [0.78, -0.76], [0.4, -0.86], [0.16, -0.86], [0, -0.82]]
    : [[0, 0.7], [0.1, 0.77], [0.5, 0.82], [0.78, 0.76], [0.9, 0.5], [0.93, 0.08], [0.85, -0.42], [0.66, -0.74], [0.3, -0.82], [0.13, -0.76], [0, -0.64]];
  const corners = [...right, ...right.slice(1, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => new THREE.Vector2(x * W * 1.13, y * H * 1.13));
  // Walk the outline at an even pace, with slightly rounded corners.
  const path = []; const N = 480;
  { const L = corners.map((c, i) => c.distanceTo(corners[(i + 1) % corners.length])), all = L.reduce((a, b) => a + b);
    for (let k = 0; k < N; k++) { let d = (k / N) * all, i = 0; while (d > L[i]) d -= L[i++]; path.push(corners[i].clone().lerp(corners[(i + 1) % corners.length], d / L[i])); }
    for (let r = 0; r < 5; r++) { const c = path.map((p) => p.clone()); path.forEach((p, i) => p.copy(c[(i + N - 1) % N]).add(c[i]).add(c[(i + 1) % N]).multiplyScalar(1 / 3)); } }
  const normal = path.map((_, i) => { const a = path[(i + N - 2) % N], b = path[(i + 2) % N], d = b.clone().sub(a).normalize(); return new THREE.Vector2(-d.y, d.x); });
  const outward = normal[0].y > 0 ? 1 : -1;
  /** A point on the outline moved outwards by `o`; `t` runs once round. */
  const on = (t, far) => { const o = far * 0.62, i = ((Math.round(t * N) % N) + N) % N; return new THREE.Vector2(path[i].x + normal[i].x * o * outward, path[i].y + normal[i].y * o * outward); };
  const angle = (t) => { const i = ((Math.round(t * N) % N) + N) % N; return atan2(normal[i].y * outward, normal[i].x * outward); };
  /** A ring of separate bevelled plates between two offsets. */
  const ring = (inner, outer, z, thick, count, gap, mats, shift = 0, bevel = 0.004, jag = 0) => {
    for (let s = 0; s < count; s++) {
      const a = (s + shift) / count + gap / 2, b = (s + 1 + shift) / count - gap / 2, n = Math.max(3, Math.ceil((b - a) * 150)), k = jag * (s % 2), pts = [];
      for (let i = 0; i <= n; i++) pts.push(on(a + ((b - a) * i) / n, inner + k));
      for (let i = n; i >= 0; i--) pts.push(on(a + ((b - a) * i) / n, outer));
      const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: thick, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3 });
      add(g, mats[s % mats.length], 0, 0, z);
    }
  };
  const bolt = (t, o, z, r = 0.008) => {
    const p = on(t, o);
    add(new THREE.CylinderGeometry(r * 1.45, r * 1.5, 0.004, 24), M.gun, p.x, p.y, z + 0.002, PI / 2);
    add(new THREE.CylinderGeometry(r * 0.94, r, 0.01, 6), M.steel, p.x, p.y, z + 0.007, PI / 2, 0, rnd() * 3);
  };
  const cable = (from, to, o, z, r, mat, wobble = 0.004) => {
    const n = 40, ph = rnd() * 9, pts = Array.from({ length: n + 1 }, (_, i) => { const p = on(from + ((to - from) * i) / n, o + sin(i * 0.5 + ph) * wobble); return new THREE.Vector3(p.x, p.y, cos(i * 0.37 + ph) * wobble); });
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, r, 12), mat, 0, 0, z);
  };

  // A shell behind everything, so no daylight leaks between the plates.
  { const far = (o) => Array.from({ length: N }, (_, i) => on(i / N, o)), s = new THREE.Shape([[-4, -4], [4, -4], [4, 4], [-4, 4]].map(([x, y]) => new THREE.Vector2(x, y))); s.holes.push(new THREE.Path(far(0.045)));
    add(new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: false }), M.dark, 0, 0, -1.29); }
  // From the outside in: painted lip, glass seat, structure, then padding by the cheeks.
  ring(-0.004, 0.06, -1.3, 0.05, 14, 0.0025, [M.gold], 0, 0.006);
  ring(0.012, 0.075, -1.235, 0.02, 28, 0.0016, [M.gun, M.steel], 0.5, 0.003);
  ring(0.03, 0.1, -1.2, 0.035, 22, 0.004, [M.gun, M.dark, M.gun], 0.25, 0.004, 0.012);
  ring(0.068, 0.2, -1.17, 0.02, 1, 0, [M.dark], 0, 0.002);
  ring(0.074, 0.13, -1.12, 0.03, 16, 0.006, [M.gold, M.gun, M.gun, M.steel], 0.5, 0.005, 0.01);
  ring(0.15, 0.24, -1.08, 0.04, 18, 0.005, [M.gun, M.dark], 0.1, 0.006, 0.016);
  ring(0.225, 0.42, -1.0, 0.05, 12, 0.004, [M.dark, M.gun, M.dark], 0.4, 0.008, 0.012);
  ring(0.3, 1.1, -1.03, 0.02, 1, 0, [M.rubber], 0, 0.002);
  ring(0.38, 1.1, -0.86, 0.07, 9, 0.004, [M.dark, M.rubber], 0.2, 0.012);
  for (let i = 0; i < 44; i++) bolt(i / 44 + 0.004, 0.052, -1.159, 0.0042);
  for (let i = 0; i < 32; i++) bolt((i + 0.5) / 32, 0.112, -1.084, 0.006);
  for (let i = 0; i < 36; i++) bolt((i + 0.16) / 36, 0.205, -1.032, 0.0075);
  for (let i = 0; i < 24; i++) bolt((i + 0.3) / 24, 0.262, -0.942, 0.009);
  for (const [o, z, r, m] of [[0.138, -1.105, 0.0062, M.rubber], [0.147, -1.1, 0.0045, M.copper], [0.1395, -1.09, 0.0036, M.copper]]) cable(0, 1, o, z, r, m, 0.0025);
  for (let i = 0; i < 9; i++) { const a = rnd(); cable(a, a + 0.08 + rnd() * 0.12, 0.17 + rnd() * 0.05, -1.02 + rnd() * 0.02, 0.004 + rnd() * 0.005, [M.rubber, M.copper, M.gun][i % 3], 0.008); }
  // Small machine parts sitting on the plates.
  for (let i = 0; i < 230; i++) {
    const t = rnd(), o = 0.085 + rnd() ** 1.4 * 0.3, p = on(t, o), z = o < 0.13 ? -1.09 : o < 0.22 ? -1.04 : -0.95, w = 0.008 + rnd() * 0.022, h = 0.005 + rnd() * 0.014;
    if (i % 5) add(new RoundedBoxGeometry(w * (1 + rnd()), h, 0.006 + rnd() * 0.014, 2, 0.0015), [M.gun, M.dark, M.steel, M.gun][i % 4], p.x, p.y, z, 0, 0, angle(t) + PI / 2);
    else add(new THREE.CylinderGeometry(h * 0.7, h * 0.7, 0.016, 24), M.steel, p.x, p.y, z, PI / 2);
  }
  // Cooling slats.
  for (const t of tall ? [0.2, 0.3, 0.7, 0.8] : [0.09, 0.4, 0.6, 0.91]) for (let k = 0; k < 9; k++) { const p = on(t + k * 0.0042, 0.31); add(new RoundedBoxGeometry(0.085, 0.0042, 0.02, 2, 0.0015), M.steel, p.x, p.y, -0.94, 0.5, 0, angle(t)); }
  const piston = (t, o, z, len, r, turn) => {
    const p = on(t, o), a = angle(t) + PI / 2 + turn, part = (rr, l, d, m, seg = 40) => add(new THREE.CylinderGeometry(rr, rr, l, seg), m, p.x + cos(a) * d, p.y + sin(a) * d, z, 0, 0, a - PI / 2);
    part(r, len * 0.55, -len * 0.22, M.gun); part(r * 1.18, len * 0.05, len * 0.04, M.gold); part(r * 1.18, len * 0.04, -len * 0.48, M.steel); part(r * 0.5, len * 0.5, len * 0.28, { colour: [0.78, 0.8, 0.82], rough: 0.13, metal: true });
    part(r * 0.9, len * 0.07, len * 0.52, M.steel);
  };
  const gear = (t, o, z, r, teeth) => {
    const s = new THREE.Shape(); for (let i = 0; i < teeth * 4; i++) { const a = (i / (teeth * 4)) * 2 * PI, q = i % 4 < 2 ? r : r * 0.86; s[i ? 'lineTo' : 'moveTo'](cos(a) * q, sin(a) * q); }
    for (let i = 0; i < 6; i++) { const h = new THREE.Path(); h.absarc(cos(i * PI / 3) * r * 0.52, sin(i * PI / 3) * r * 0.52, r * 0.15, 0, 2 * PI); s.holes.push(h); }
    const p = on(t, o), g = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 2, curveSegments: 20 });
    add(g, M.steel, p.x, p.y, z); add(new THREE.CylinderGeometry(r * 0.24, r * 0.28, 0.03, 32), M.gold, p.x, p.y, z + 0.012, PI / 2); add(new THREE.CylinderGeometry(r * 0.1, r * 0.1, 0.04, 6), M.gun, p.x, p.y, z + 0.014, PI / 2);
  };
  const sides = tall ? [0.24, 0.76] : [0.27, 0.73];
  for (const [i, t] of sides.entries()) {
    const s = i ? -1 : 1;
    piston(t + s * 0.02, 0.17, -0.99, 0.26, 0.017, s * 0.1); piston(t - s * 0.075, 0.2, -0.985, 0.2, 0.013, -s * 0.16);
    gear(t + s * 0.085, 0.215, -0.985, 0.05, 18); gear(t + s * 0.112, 0.2, -1.0, 0.032, 12); gear(t - s * 0.135, 0.22, -0.985, 0.04, 15);
  }
  for (const s of [-1, 1]) piston(s * 0.075, 0.185, -0.985, 0.19, 0.013, 0);
  // Instrument lights: small, tucked under the plates.
  for (let i = 0; i < 16; i++) { const t = (i + 0.5) / 16, p = on(t, 0.142); add(new THREE.PlaneGeometry(0.05, 0.004), M.lamp, p.x, p.y, -1.072, 0, 0, angle(t) + PI / 2); }
  return out;
}
