import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { air } from './air';

const { PI, sin, cos, abs, sign, min, max } = Math, V = THREE.Vector3;
const chance = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const smooth = (a: number, b: number, x: number) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** One rigid piece of a machine: its shape about its own centre, where it starts, and which kind of surface it is. */
interface Piece { corners: InstanceType<typeof V>[]; normals: InstanceType<typeof V>[]; at: InstanceType<typeof V>; kind: number; faces: THREE.Quaternion }
export const PAINT = 0, GLASS = 1, TRIM = 2, LIGHT = 3, TAIL = 4, STEEL = 5;

/** Cuts a surface into plates with real thickness and a gap between each. */
function plates(surface: (u: number, v: number) => InstanceType<typeof V> | null, nu: number, nv: number, kind: (u: number, v: number) => number, thick = 0.035, sub = 3): Piece[] {
  const out: Piece[] = [], e = 1e-3;
  const normal = (u: number, v: number) => { const p = surface(min(1, u + e), v)!, q = surface(max(0, u - e), v)!, r = surface(u, min(1, v + e))!, s = surface(u, max(0, v - e))!; return p.clone().sub(q).cross(r.clone().sub(s)).normalize(); };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const k = kind((i + 0.5) / nu, (j + 0.5) / nv); if (k < 0) continue;
    const g = 0.028, at = (a: number, b: number) => [(i + g + (1 - 2 * g) * a) / nu, (j + g + (1 - 2 * g) * b) / nv] as const;
    const top: InstanceType<typeof V>[][] = [], n: InstanceType<typeof V>[][] = [], centre = new V();
    for (let a = 0; a <= sub; a++) { top.push([]); n.push([]); for (let b = 0; b <= sub; b++) { const [u, v] = at(a / sub, b / sub), p = surface(u, v)!; top[a].push(p); n[a].push(normal(u, v)); centre.add(p); } }
    centre.multiplyScalar(1 / (sub + 1) ** 2);
    const corners: InstanceType<typeof V>[] = [], normals: InstanceType<typeof V>[] = [];
    const quad = (p: InstanceType<typeof V>[], m: InstanceType<typeof V>[]) => { for (const x of [0, 1, 2, 0, 2, 3]) { corners.push(p[x].clone().sub(centre)); normals.push(m[x]); } };
    const under = (a: number, b: number) => top[a][b].clone().addScaledVector(n[a][b], -thick);
    // Only the face you see is curved; the back and the four edges are flat, which halves the work.
    for (let a = 0; a < sub; a++) for (let b = 0; b < sub; b++) quad([top[a][b], top[a + 1][b], top[a + 1][b + 1], top[a][b + 1]], [n[a][b], n[a + 1][b], n[a + 1][b + 1], n[a][b + 1]]);
    quad([under(0, 0), under(0, sub), under(sub, sub), under(sub, 0)], [n[0][0], n[0][sub], n[sub][sub], n[sub][0]].map((x) => x.clone().negate()));
    const rim = (list: [number, number][]) => { for (let q = 0; q + 1 < list.length; q++) { const [a, b] = list[q], [c, d] = list[q + 1], p = [top[a][b], under(a, b), under(c, d), top[c][d]], m = p[1].clone().sub(p[0]).cross(p[3].clone().sub(p[0])).normalize(); quad(p, [m, m, m, m]); } };
    rim([[0, 0], [sub, 0], [sub, sub], [0, sub], [0, 0]]);
    const out3 = normal((i + 0.5) / nu, (j + 0.5) / nv), along = surface((i + 0.5) / nu, (j + 1) / nv)!.sub(surface((i + 0.5) / nu, j / nv)!);
    out.push({ corners, normals, at: centre, kind: k, faces: facing(out3, along) });
  }
  return out;
}
const solid = (geometry: THREE.BufferGeometry, at: InstanceType<typeof V>, kind: number): Piece => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry, p = g.attributes.position, n = g.attributes.normal;
  return { corners: Array.from({ length: p.count }, (_, i) => new V().fromBufferAttribute(p, i)), normals: Array.from({ length: p.count }, (_, i) => new V().fromBufferAttribute(n, i)), at, kind, faces: new THREE.Quaternion() };
};

/** A low fastback of no particular make, 4.8 m long, facing +x. */
export function car(): Piece[] {
  const L = 2.4, belt = 0.86;
  const wide = (x: number) => 0.97 - 0.13 * abs(x / L) ** 5 - 0.05 * smooth(0.2, -0.6, abs(abs(x) - 1.5)) * 0;
  const top = (x: number) => belt + 0.03 - 0.17 * smooth(1.2, 2.4, x) + 0.045 * smooth(-0.9, -2.0, x) - 0.12 * smooth(-2.2, -2.4, x);
  const low = (x: number) => 0.24 + 0.14 * smooth(1.9, 2.4, abs(x));
  const wheel = [1.48, -1.45], body = (u: number, v: number) => {
    const x = (u * 2 - 1) * L, a = PI * (1 - v), h = top(x), b = low(x), mid = b + (h - b) * 0.42, c = cos(a), s = sin(a);
    // Hips swell over the wheels.
    const hip = 1 + 0.055 * (Math.exp(-(((x - 1.48) / 0.5) ** 2)) + 1.3 * Math.exp(-(((x + 1.45) / 0.6) ** 2)));
    const z = sign(c) * abs(c) ** 0.36 * wide(x) * hip, up = s ** 0.62;
    return new V(x, v < 0.1 || v > 0.9 ? b + (mid - b) * (min(v, 1 - v) / 0.1) : mid + (h - mid) * ((up - sin(0.1 * PI) ** 0.62) / (1 - sin(0.1 * PI) ** 0.62)), z);
  };
  const cabin = (u: number, v: number) => {
    const x = -1.75 + u * 2.75, a = PI * (1 - v), rise = smooth(-1.75, -0.45, x) * smooth(1.0, 0.12, x) * 0.47, c = cos(a);
    return new V(x, top(x) - 0.03 + rise * sin(a) ** 0.5, sign(c) * abs(c) ** 0.5 * (0.8 - 0.2 * rise / 0.47 * sin(a) ** 0.7));
  };
  const out = [
    ...plates(body, 26, 13, (u, v) => { const x = (u * 2 - 1) * L, side = v < 0.31 || v > 0.69; if (side && wheel.some((w) => abs(x - w) < 0.44) && (v < 0.24 || v > 0.76)) return -1; if (v < 0.1 || v > 0.9) return TRIM; if (abs(v - 0.5) > 0.03 && abs(v - 0.5) < 0.12 && !side) return TRIM; return PAINT; }),
    ...plates(cabin, 13, 11, (u, v) => (abs(v - 0.5) > 0.4 ? PAINT : u > 0.28 && u < 0.66 && abs(v - 0.5) < 0.29 ? PAINT : (abs(u - 0.47) < 0.05 && abs(v - 0.5) > 0.29) || u < 0.08 ? PAINT : GLASS)),
  ];
  const box = (w: number, h: number, d: number, r = 0.02) => new RoundedBoxGeometry(w, h, d, 1, r);
  for (const s of [-1, 1]) {
    out.push(solid(box(0.05, 0.1, 0.36, 0.02), new V(2.33, 0.62, s * 0.62), LIGHT), solid(box(0.05, 0.09, 0.5, 0.02), new V(-2.345, 0.72, s * 0.52), TAIL), solid(box(0.16, 0.1, 0.12), new V(0.75, 0.98, s * 0.98), PAINT));
    for (const w of wheel) {
      const tyre = new THREE.LatheGeometry([[0.2, -0.12], [0.33, -0.13], [0.36, -0.09], [0.365, 0], [0.36, 0.09], [0.33, 0.13], [0.2, 0.12]].map(([a, b]) => new THREE.Vector2(a, b)), 36).rotateX(PI / 2);
      out.push(solid(tyre, new V(w, 0.365, s * 0.88), TRIM));
      for (let k = 0; k < 7; k++) out.push(solid(box(0.05, 0.21, 0.05, 0.012).translate(0, 0.12, 0).rotateZ((k / 7) * 2 * PI), new V(w, 0.365, s * 0.96), STEEL));
      out.push(solid(new THREE.CylinderGeometry(0.06, 0.07, 0.08, 16).rotateX(PI / 2), new V(w, 0.365, s * 0.97), STEEL));
    }
  }
  out.push(solid(box(4.2, 0.2, 1.5, 0.04), new V(0, 0.36, 0), TRIM), solid(box(0.05, 0.14, 0.86, 0.02), new V(2.36, 0.5, 0), TRIM), solid(box(0.05, 0.1, 1.5, 0.02), new V(-2.33, 0.42, 0), TRIM));
  return out;
}

/** Where a piece goes: position, which way it faces, and how far along the build it sets off. */
export type Spot = { at: InstanceType<typeof V>; turn: THREE.Quaternion; /** Length and height to fit, or 0 to keep its own. */ fit: [number, number]; size: number };

export interface Look { paint: string; stripe?: string }

/** Pieces as one mesh. The graphics card moves each piece, so a hundred of them cost no more than one. */
export function machine(pieces: Piece[], spots: Spot[] | null, look: Look, seed = 3) {
  const r = chance(seed), total = pieces.reduce((n, p) => n + p.corners.length, 0), f = (n: number) => new Float32Array(total * n);
  const position = f(3), fitted = f(3), normal = f(3), from = f(3), to = f(3), turn = f(4), info = f(4), colour = f(4);
  const paint = new THREE.Color(look.paint), stripe = new THREE.Color(look.stripe ?? '#0b0c0e');
  let o = 0;
  pieces.forEach((p, i) => {
    const s = spots?.[i], turned = s ? s.turn.clone().multiply(p.faces.clone().invert()) : new THREE.Quaternion(), c = [paint, new THREE.Color('#05070a'), stripe, new THREE.Color('#ffffff'), new THREE.Color('#ff1a08'), new THREE.Color('#8b9097')][p.kind], late = r(), spin = r();
    const undo = p.faces.clone().invert(), own = p.corners.map((q) => q.clone().applyQuaternion(undo)), span = (a: 'x' | 'y') => Math.max(...own.map((q) => Math.abs(q[a]))) * 2;
    const grow = new V(s ? s.fit[0] / span('x') : 1, s ? s.fit[1] / span('y') : 1, s?.size ?? 1);
    p.corners.forEach((q, k) => {
      const j = o + k; own[k].multiply(grow).applyQuaternion(p.faces).toArray(fitted, j * 3); q.toArray(position, j * 3); p.normals[k].toArray(normal, j * 3); p.at.toArray(from, j * 3); (s?.at ?? p.at).toArray(to, j * 3);
      turned.toArray(turn, j * 4); info.set([late, spin, s?.size ?? 1, p.kind], j * 4); colour.set([c.r, c.g, c.b, 1], j * 4);
    });
    o += p.corners.length;
  });
  const g = new THREE.BufferGeometry(), put = (n: string, a: Float32Array, k: number) => g.setAttribute(n, new THREE.BufferAttribute(a, k));
  put('position', position, 3); put('normal', normal, 3); put('aFrom', from, 3); put('aFit', fitted, 3); put('aTo', to, 3); put('aTurn', turn, 4); put('aInfo', info, 4); put('color', colour, 4);
  const uniforms = { uBuild: { value: 0 } };
  const move = /* glsl */ `
    attribute vec3 aFrom, aTo, aFit; attribute vec4 aTurn, aInfo; uniform float uBuild; varying float vKind; varying float vMoving;
    vec3 rot(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
    vec4 mul(vec4 a, vec4 b) { return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
    float part; vec4 facing;
    /** Unhinge, travel, lock: each piece starts late or early, overshoots a little, and settles. */
    void solve() { float t = clamp(uBuild * 1.9 - aInfo.x * .9, 0., 1.); part = t < .5 ? 4. * t * t * t : 1. - pow(-2. * t + 2., 3.) / 2.;
      vec4 end = aTurn * (aTurn.w < 0. ? -1. : 1.); facing = normalize(mix(vec4(0., 0., 0., 1.), end, part));
      float a = sin(part * 3.14159) * (1.2 + 3. * aInfo.y); vec3 ax = normalize(vec3(aInfo.y - .5, .6, fract(aInfo.x * 7.) - .5)); facing = mul(vec4(ax * sin(a * .5), cos(a * .5)), facing); }`;
  const place = `vKind = aInfo.w; float arc = sin(part * 3.14159); vMoving = arc; vec3 out3 = normalize(vec3(aFrom.x * .25, .55 + aInfo.y, aFrom.z + (aInfo.x - .5) * 1.5 + .01));
    transformed = rot(facing, mix(position, aFit, part)) + mix(aFrom, aTo, part) + out3 * arc * (.5 + 1.5 * aInfo.y);`;
  const vary = (shader: THREE.WebGLProgramParametersWithUniforms) => { shader.uniforms.uBuild = uniforms.uBuild; shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${move}`); };
  const material = air(new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.0, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.06, side: THREE.DoubleSide }), 'machine', (shader) => {
    vary(shader);
    shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', 'solve(); vec3 objectNormal = rot(facing, normal);').replace('#include <begin_vertex>', `vec3 transformed;\n${place}`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vKind; varying float vMoving;\nbool is(float k) { return abs(vKind - k) < .5; }')
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness; float mud = smoothstep(.45, .8, fbm(vAt.xz * 2.3 + vAt.y * 3.)); float road = smoothstep(.9, .1, vAt.y) * .5;
        if (is(0.)) { roughnessFactor = .34 + .3 * mud; diffuseColor.rgb *= 1. - .35 * mud; } if (is(1.)) roughnessFactor = .05; if (is(2.)) roughnessFactor = .38; if (is(5.)) roughnessFactor = .24;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13, .115, .1), (mud * .35 + road) * (is(1.) ? .3 : .7));`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = is(5.) ? 1. : is(0.) ? .35 : is(2.) ? .55 : 0.;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (is(3.)) totalEmissiveRadiance += vec3(7., 6., 4.8); if (is(4.)) totalEmissiveRadiance += vec3(3.4, .12, .04);')
      .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat = is(0.) ? 1. - .7 * mud : is(1.) ? 1. : .25; material.clearcoatRoughness = max(material.clearcoatRoughness, mud * .4);\n#endif');
  });
  const mesh = new THREE.Mesh(g, material); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.onBeforeCompile = (shader) => { vary(shader); shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `solve(); vec3 transformed;\n${place}`); };
  mesh.customDepthMaterial = depth;
  return { mesh, uniforms };
}

const facing = (normal: InstanceType<typeof V>, up = new V(0, 1, 0)) => { const z = normal.clone().normalize(), x = up.clone().cross(z); if (x.lengthSq() < 1e-4) x.set(1, 0, 0); x.normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z)); };
/**
 * Places along a closed outline (clockwise), in four courses: flat on the front, bevelled at the shoulder,
 * wrapped over the edge, and closing the back. Painted plates take the front; dark parts go behind.
 */
export function armour(outline: [number, number][], pieces: Piece[], centre: InstanceType<typeof V>, mast: { from: number; to: number } | null, scale = 1): Spot[] {
  const L = outline.map(([x, y], i) => { const n = outline[(i + 1) % outline.length]; return Math.hypot(n[0] - x, n[1] - y); }), all = L.reduce((a, b) => a + b);
  const bright = pieces.flatMap((p, i) => (p.kind === PAINT ? [i] : [])), dull = pieces.flatMap((p, i) => (p.kind === PAINT ? [] : [i])), out: Spot[] = [];
  const run = (list: number[], course: number) => list.forEach((piece, n) => {
    let d = ((n + 0.5) / list.length) * all, k = 0; while (d > L[k]) d -= L[k++];
    const [ax, ay] = outline[k], [bx, by] = outline[(k + 1) % outline.length], t = d / L[k], ex = (bx - ax) / L[k], ey = (by - ay) / L[k], nx = -ey, ny = ex, odd = n % 2;
    const [push, deep, front] = [[0.16 + odd * 0.02, 0.19 + odd * 0.035, 1], [0.37, 0.09 + odd * 0.03, 0.75], [0.44 + odd * 0.03, -0.14, 0.02], [0.22, -0.36, -1]][course];
    const face = new V(nx * (1 - Math.abs(front)) + nx * 0.08, ny * (1 - Math.abs(front)) + ny * 0.08, front).add(new V(ex, ey, 0).multiplyScalar(0.07));
    out[piece] = { at: new V(ax + (bx - ax) * t + nx * push * scale, ay + (by - ay) * t + ny * push * scale, deep * scale).add(centre), turn: facing(face, course === 2 ? new V(0, 0, 1) : new V(nx, ny, 0)), fit: [(all / list.length) * 1.16, [0.3, 0.27, 0.36, 0.34][course] * scale], size: scale * 1.3 };
  });
  const a = Math.round(bright.length * 0.42), b = a + Math.round(bright.length * 0.26), c = mast ? Math.round(dull.length * 0.45) : dull.length;
  run(bright.slice(0, a), 0); run(bright.slice(a, b), 1); run(bright.slice(b), 2); run(dull.slice(0, c), 3);
  dull.slice(c).forEach((piece, i, list) => {
    const t = i / list.length, foot = i % 3 === 0, q = i * 2.4;
    out[piece] = foot ? { at: new V(cos(q) * (0.5 + t * 0.7), 0.12, sin(q) * 0.6 - 0.3), turn: facing(new V(cos(q) * 0.4, 1, sin(q) * 0.4), new V(cos(q), 0, sin(q))), fit: [0.42, 0.5], size: 1.3 } : { at: new V(cos(q) * 0.3, mast!.from + (mast!.to - mast!.from) * t, sin(q) * 0.3 - 0.3), turn: facing(new V(cos(q), 0, sin(q))), fit: [0.3, 0.36], size: 1.1 };
  });
  return out;
}

/** The mechanism under the armour: beams along the outline, pistons, gears and cables, growing out as it builds. */
export function skeleton(outline: [number, number][], centre: InstanceType<typeof V>, mast: { to: number } | null, scale = 1) {
  const group = new THREE.Group(), steel = air(new THREE.MeshStandardMaterial({ color: '#5a5e64', metalness: 0.95, roughness: 0.32 })), black = air(new THREE.MeshStandardMaterial({ color: '#17191c', metalness: 0.6, roughness: 0.45 }));
  const add = (geometry: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rz = 0) => { const mesh = new THREE.Mesh(geometry, m); mesh.position.set(x + centre.x, y + centre.y, z + centre.z); mesh.rotation.z = rz; mesh.castShadow = true; group.add(mesh); return mesh; };
  const parts: THREE.Mesh[] = [];
  outline.forEach(([x, y], i) => {
    const [bx, by] = outline[(i + 1) % outline.length], l = Math.hypot(bx - x, by - y), a = Math.atan2(by - y, bx - x), nx = -(by - y) / l, ny = (bx - x) / l;
    parts.push(add(new RoundedBoxGeometry(l + 0.16 * scale, 0.26 * scale, 0.4 * scale, 2, 0.04), black, (x + bx) / 2 + nx * 0.1 * scale, (y + by) / 2 + ny * 0.1 * scale, -0.12 * scale, a));
    const ux = (bx - x) / l, uy = (by - y) / l, [px, py] = outline[(i + outline.length - 1) % outline.length], pl = Math.hypot(x - px, y - py), qx = nx - (y - py) / pl, qy = ny + (x - px) / pl, ql = Math.hypot(qx, qy), turn = Math.atan2(qy, qx) - PI / 2;
    // A cast bracket over each corner, bolted down, where two edges lock together.
    const cx = x + (qx / ql) * 0.3 * scale, cy = y + (qy / ql) * 0.3 * scale;
    parts.push(add(new RoundedBoxGeometry(0.95 * scale, 0.5 * scale, 0.62 * scale, 3, 0.06 * scale), black, cx, cy, -0.03 * scale, turn), add(new RoundedBoxGeometry(0.56 * scale, 0.3 * scale, 0.72 * scale, 3, 0.05 * scale), steel, cx, cy, -0.02 * scale, turn));
    for (const s of [-1, 1]) parts.push(add(new THREE.CylinderGeometry(0.065 * scale, 0.07 * scale, 0.72 * scale, 6).rotateX(PI / 2), steel, cx + Math.cos(turn) * s * 0.37 * scale, cy + Math.sin(turn) * s * 0.37 * scale, 0.01 * scale, turn));
    // Two rams and a gear along the outside of each edge.
    const at = (t: number, out: number) => [x + ux * l * t + nx * out * scale, y + uy * l * t + ny * out * scale] as const, rod = (r0: number, len: number, t: number, m: THREE.Material) => parts.push(add(new THREE.CylinderGeometry(r0 * scale, r0 * scale, len, 18), m, ...at(t, 0.6), 0.02 * scale, a - PI / 2));
    rod(0.085, l * 0.2, 0.3, black); rod(0.05, l * 0.42, 0.33, steel); rod(0.11, 0.09 * scale, 0.41, steel); rod(0.085, l * 0.2, 0.7, black); rod(0.05, l * 0.42, 0.67, steel); rod(0.11, 0.09 * scale, 0.59, steel);
    const teeth = new THREE.Shape(Array.from({ length: 64 }, (_, k) => new THREE.Vector2(cos((k / 64) * 2 * PI), sin((k / 64) * 2 * PI)).multiplyScalar((k % 4 < 2 ? 0.27 : 0.225) * scale)));
    parts.push(add(new THREE.ExtrudeGeometry(teeth, { depth: 0.12 * scale, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 }), steel, ...at(0.5, 0.52), 0.02 * scale), add(new THREE.CylinderGeometry(0.1 * scale, 0.12 * scale, 0.26 * scale, 24).rotateX(PI / 2), black, ...at(0.5, 0.52), 0.12 * scale));
  });
  if (mast) { const m = new THREE.Mesh(new RoundedBoxGeometry(0.34, mast.to, 0.34, 2, 0.04), black); m.position.set(0, mast.to / 2, -0.3); m.castShadow = true; group.add(m); parts.push(m); for (const s of [-1, 1]) { const q = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, mast.to, 14), steel); q.position.set(s * 0.32, mast.to / 2, -0.24); q.rotation.z = s * -0.12; group.add(q); parts.push(q); } }
  return { group, build(t: number) { group.visible = t > 0.02; parts.forEach((p, i) => { const k = smooth(0.12 + (i % 7) * 0.05, 0.6 + (i % 7) * 0.05, t); p.scale.setScalar(max(0.001, k)); }); } };
}
