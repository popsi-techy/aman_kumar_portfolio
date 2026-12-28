import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { air } from './air';

const { PI, sin, cos, abs, sign, min, max } = Math, V = THREE.Vector3;
const smooth = (a: number, b: number, x: number) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (x: number, at: number, w: number) => Math.exp(-(((x - at) / w) ** 2));

/** A low fastback of no particular make, 4.8 m long, facing +x. Its plates and its whole body are cut from the same two surfaces. */
export const L = 2.4, WHEELS = [1.48, -1.45], AXLE = 0.365;
export const topAt = (x: number) => 0.89 - 0.17 * smooth(1.1, 2.4, x) + 0.045 * smooth(-0.9, -2.0, x) - 0.1 * smooth(-2.2, -2.4, x);
export function bodyAt(u: number, v: number) {
  const x = (u * 2 - 1) * L, a = PI * (1 - v), h = topAt(x), b = 0.24 + 0.12 * smooth(1.9, 2.4, abs(x)), mid = b + (h - b) * 0.42, c = cos(a), s = sin(a);
  const hip = 1 + 0.05 * (bump(x, WHEELS[0], 0.5) + 1.35 * bump(x, WHEELS[1], 0.6)), wide = 0.97 - 0.15 * abs(x / L) ** 5;
  let y = v < 0.1 || v > 0.9 ? b + (mid - b) * (min(v, 1 - v) / 0.1) : mid + (h - mid) * ((s ** 0.62 - sin(0.1 * PI) ** 0.62) / (1 - sin(0.1 * PI) ** 0.62));
  let z = sign(c) * abs(c) ** 0.36 * wide * hip;
  // A crease along the shoulder, a tuck under it, and raised wings either side of the bonnet.
  z += sign(z) * (0.014 * bump(y, 0.665, 0.035) - 0.026 * bump(y, 0.49, 0.1) * smooth(2.2, 1.6, abs(x)));
  if (y > h - 0.12) y += 0.02 * bump(abs(z), 0.76, 0.09) * smooth(0.7, 1.4, x) + 0.012 * bump(z, 0, 0.3) * smooth(0.9, 1.4, x);
  return new V(x, y, z);
}
export function cabinAt(u: number, v: number) {
  const x = -1.75 + u * 2.75, a = PI * (1 - v), rise = smooth(-1.75, -0.45, x) * smooth(1.0, 0.12, x) * 0.47, c = cos(a), s = sin(a);
  return new V(x, topAt(x) - 0.03 + rise * s ** 0.5, sign(c) * abs(c) ** 0.5 * (0.8 - (0.2 * rise) / 0.47 * s ** 0.7));
}

function sheet(surface: (u: number, v: number) => InstanceType<typeof V>, nu: number, nv: number) {
  const at: number[] = [], uv: number[] = [], index: number[] = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = surface(i / nu, j / nv); at.push(p.x, p.y, p.z); uv.push(i / nu, j / nv); if (i < nu && j < nv) { const o = i * (nv + 1) + j, m = o + nv + 1; index.push(o, m, o + 1, o + 1, m, m + 1); } }
  const g = new THREE.BufferGeometry(); g.setIndex(index); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, r = 0.02, rz = 0, ry = 0) => new RoundedBoxGeometry(w, h, d, 2, r).rotateZ(rz).rotateY(ry).translate(x, y, z);
const plain = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map((g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); n.morphAttributes = {}; return n; }))!;

let shapes: Record<'body' | 'cabin' | 'trim' | 'metal' | 'tyre' | 'cloth' | 'well' | 'lens' | 'head' | 'tail', THREE.BufferGeometry> | undefined;
function build() {
  if (shapes) return shapes;
  const well: THREE.BufferGeometry[] = [], trim: THREE.BufferGeometry[] = [], metal: THREE.BufferGeometry[] = [], tyre: THREE.BufferGeometry[] = [], lens: THREE.BufferGeometry[] = [], head: THREE.BufferGeometry[] = [], tail: THREE.BufferGeometry[] = [];
  // Nose and tail: the last section, closed off with a softened panel.
  const end = (k: number) => { const n = 48, at: number[] = [], index: number[] = [], ring = (s: number, out: number) => { for (let j = 0; j <= n; j++) { const p = bodyAt(k, j / n), cy = 0.55; at.push(p.x + out, cy + (p.y - cy) * s, p.z * (0.35 + 0.65 * s)); } }; const d = k ? 1 : -1; ring(1, 0); ring(0.93, d * 0.035); ring(0.8, d * 0.052); ring(0.02, d * 0.058); for (let r = 0; r < 3; r++) for (let j = 0; j < n; j++) { const o = r * (n + 1) + j, m = o + n + 1; if (k) index.push(o, m, o + 1, o + 1, m, m + 1); else index.push(o, o + 1, m, o + 1, m + 1, m); } const g = new THREE.BufferGeometry(); g.setIndex(index); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((at.length / 3) * 2), 2)); g.computeVertexNormals(); return g; };
  // Bumpers, grille, sills, mirrors.
  trim.push(box(0.05, 0.13, 1.0, 2.44, 0.47, 0, 0.02), box(0.1, 0.05, 1.62, 2.4, 0.3, 0, 0.02), box(0.06, 0.12, 1.3, -2.44, 0.4, 0, 0.02), box(3.6, 0.16, 1.5, 0, 0.27, 0, 0.03), box(0.05, 0.06, 1.24, 2.445, 0.62, 0, 0.02));
  for (let i = 0; i < 5; i++) trim.push(box(0.02, 0.008, 0.94, 2.468, 0.425 + i * 0.024, 0, 0.003));
  metal.push(box(0.012, 0.012, 1.02, 2.466, 0.542, 0, 0.004), box(0.012, 0.012, 1.02, 2.466, 0.402, 0, 0.004), box(0.02, 0.1, 0.5, -2.468, 0.52, 0, 0.006));
  for (const s of [-1, 1]) {
    trim.push(box(2.3, 0.075, 0.05, 0, 0.27, s * 0.9, 0.02), box(0.1, 0.03, 0.16, 0.72, 0.93, s * 0.86, 0.012));
    // Lamps: a dark well, two lenses in bright rings, a clear cover.
    trim.push(box(0.05, 0.095, 0.38, 2.425, 0.635, s * 0.6, 0.03, 0, s * -0.2)); lens.push(box(0.03, 0.1, 0.4, 2.45, 0.635, s * 0.598, 0.03, 0, s * -0.2));
    for (const k of [0, 1]) { metal.push(new THREE.TorusGeometry(0.036, 0.006, 8, 24).rotateY(PI / 2).translate(2.458 - k * 0.026, 0.635, s * (0.53 + k * 0.12))); head.push(new THREE.SphereGeometry(0.032, 16, 12).scale(0.5, 1, 1).translate(2.452 - k * 0.026, 0.635, s * (0.53 + k * 0.12))); }
    trim.push(box(0.04, 0.1, 0.56, -2.44, 0.7, s * 0.47, 0.025)); for (let k = 0; k < 3; k++) tail.push(box(0.02, 0.06, 0.13, -2.462, 0.7, s * (0.3 + k * 0.165), 0.012));
    metal.push(new THREE.CylinderGeometry(0.045, 0.045, 0.12, 24, 1, true).rotateZ(PI / 2).translate(-2.44, 0.3, s * 0.55), new THREE.TorusGeometry(0.045, 0.006, 8, 24).rotateY(PI / 2).translate(-2.5, 0.3, s * 0.55));
    metal.push(box(0.17, 0.022, 0.02, -0.36, 0.715, s * 0.985, 0.008));
    for (const x of WHEELS) {
      // Turned round for the far side, not mirrored, so its faces still point outwards.
      const lathe = (p: [number, number][], n = 48) => new THREE.LatheGeometry(p.map(([a, b]) => new THREE.Vector2(a, b)), n).rotateX(PI / 2).scale(1, 1, 0.92).rotateY(s < 0 ? PI : 0).translate(x, AXLE, s * 0.845);
      tyre.push(lathe([[0.245, -0.1], [0.3, -0.125], [0.345, -0.118], [0.362, -0.095], [0.365, -0.03], [0.358, -0.028], [0.358, -0.02], [0.365, -0.018], [0.365, 0.028], [0.358, 0.03], [0.358, 0.038], [0.365, 0.04], [0.362, 0.095], [0.345, 0.118], [0.318, 0.124], [0.314, 0.119], [0.29, 0.12], [0.25, 0.1]]));
      // The dark arch the wheel sits in.
      well.push(new THREE.CylinderGeometry(0.44, 0.44, 0.42, 28, 1, true, PI * 0.44, PI * 1.12).rotateX(PI / 2).translate(x, AXLE + 0.02, s * 0.66), new THREE.CircleGeometry(0.44, 28, 0, PI).rotateY(s < 0 ? PI : 0).translate(x, AXLE + 0.02, s * 0.47));
      metal.push(lathe([[0.252, 0.1], [0.247, 0.108], [0.236, 0.1], [0.226, 0.06], [0.224, -0.08]]), lathe([[0.155, 0.012], [0.155, 0.02], [0.05, 0.02]], 32));
      for (let k = 0; k < 5; k++) for (const d of [-0.13, 0.13]) metal.push(new RoundedBoxGeometry(0.027, 0.2, 0.034, 1, 0.008).translate(0, 0.135, 0).rotateX(-0.12 * s).rotateZ((k / 5) * 2 * PI + d).translate(x, AXLE, s * 0.914));
      metal.push(new THREE.CylinderGeometry(0.045, 0.055, 0.05, 20).rotateX(PI / 2).translate(x, AXLE, s * 0.915));
    }
  }
  metal.push(box(0.012, 0.012, 0.55, 0.9, 0.885, 0.25, 0.004, 0, 0.12), box(0.012, 0.012, 0.55, 0.92, 0.885, -0.3, 0.004, 0, 0.12));
  // Inside: seats, dash and wheel, seen against the light through the glass.
  const cloth = [box(1.9, 0.1, 1.3, -0.2, 0.62, 0, 0.03), box(0.34, 0.16, 1.32, 0.66, 0.86, 0, 0.05), new THREE.TorusGeometry(0.16, 0.013, 8, 28).rotateY(PI / 2).rotateZ(-0.4).translate(0.4, 0.98, 0.36)];
  for (const s of [-1, 1]) cloth.push(box(0.14, 0.5, 0.46, -0.2, 0.92, s * 0.36, 0.06, 0.2), box(0.1, 0.13, 0.24, -0.27, 1.2, s * 0.36, 0.045, 0.2), box(0.13, 0.34, 0.5, -0.95, 0.86, s * 0.34, 0.05, 0.3));
  const mirrors = [-1, 1].map((s) => new RoundedBoxGeometry(0.12, 0.115, 0.2, 5, 0.05).rotateY(s * 0.12).translate(0.71, 0.985, s * 0.985));
  return shapes = { body: plain([sheet(bodyAt, 132, 56), end(1), end(0), ...mirrors]), cabin: sheet(cabinAt, 52, 44), trim: plain(trim), metal: plain(metal), tyre: plain(tyre), cloth: plain(cloth), well: plain(well), lens: plain(lens), head: plain(head), tail: plain(tail) };
}

const own = '#include <common>\nvarying vec3 vCar; varying vec2 vPart;';
const carry = (s: THREE.WebGLProgramParametersWithUniforms) => { s.vertexShader = s.vertexShader.replace('#include <common>', own).replace('#include <begin_vertex>', '#include <begin_vertex>\nvCar = position; vPart = uv;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', own); };
/** Dust settles on what faces up and is thrown up from the road; rain has run through it. */
const dirt = `
  float dusty(vec3 p, float up) { float run = n2(vec2(p.x * 26. + p.z * 11., p.y * 2.)); return clamp(smoothstep(.35, .75, fbm(p.xz * 2.1 + p.y * 1.4)) * (.3 + .55 * up) + smoothstep(.62, .22, p.y) * (.35 + .65 * fbm(p.xy * 3.1 + p.z)) - .3 * smoothstep(.55, .8, run) * (1. - up), 0., .92); }`;
/** Where the side glass, screens and roof divide. x: 1 on glass, y: 1 on its black surround. */
const glazing = `
  vec2 glazing(vec2 p) { float a = abs(p.y - .5), x = -1.75 + p.x * 2.75;
    float side = max(max(.31 - a, a - .43), max(abs(x + .32) - .98 + (a - .31) * -2.2, .02 - abs(x + .42)));
    float front = max(a - .275, max(.36 - x, x - .93)), back = max(a - .25, max(-1.55 - x, x + .74)), d = min(side * 2., min(front, back)), w = fwidth(d);
    return vec2(1. - smoothstep(-w, w, d), 1. - smoothstep(.022, .022 + w * 1.5, d)); }`;

export interface Finish { paint: string; /** 0 parked yesterday, 1 left for months. */ age?: number; lit?: boolean; seed?: number }
export function automobile({ paint, age = 0.5, lit = true, seed = 1 }: Finish) {
  const g = build(), group = new THREE.Group(), uniforms = { uAge: { value: age }, uSeed: { value: seed } };
  const add = (geometry: THREE.BufferGeometry, m: THREE.Material, shadow = true) => { const mesh = new THREE.Mesh(geometry, m); mesh.castShadow = shadow; mesh.receiveShadow = true; group.add(mesh); return mesh; };
  const painted = (cabin: boolean) => air(new THREE.MeshPhysicalMaterial({ color: paint, metalness: 0.25, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.045, side: THREE.DoubleSide }), `paint-${cabin}`, (s) => {
    Object.assign(s.uniforms, uniforms); carry(s);
    s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform float uAge, uSeed; float dust, seamLine, rubber;\n${dirt}${glazing}
      float gap(float d, float w) { return 1. - smoothstep(.0028, .0028 + w * 1.4, abs(d)); }
void main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 q = vCar; float az = abs(q.z), w = fwidth(q.x) + fwidth(q.y) + fwidth(q.z), shown = clamp(.012 / w, 0., 1.); seamLine = 0.; rubber = 0.;
        ${cabin ? 'vec2 pane = glazing(vPart); if (pane.x > .5) discard; rubber = pane.y; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012), rubber);' : `
        // Open wheel arches, with a rolled lip.
        float arch = min(distance(q.xy, vec2(${WHEELS[0]}, ${AXLE + 0.02})), distance(q.xy, vec2(${WHEELS[1]}, ${AXLE + 0.02}))); if (arch < .43 && az > .5) discard;
        float side = step(.72, az) * step(q.y, .87), door = side * max(gap(q.x - .66 - .1 * (q.y - .6), w), gap(q.x + .56 + .16 * (q.y - .6), w)) * step(.35, q.y);
        door = max(door, side * gap(q.y - .35, w) * step(-.56, q.x) * step(q.x, .66));
        float deck = step(.66, q.y) * step(az, .8), bonnet = deck * step(1., q.x) * max(gap(az - .7 + .08 * smoothstep(1.4, 2.3, q.x), w) * step(q.x, 2.22), gap(q.x - 2.22, w) * step(az, .66)), boot = deck * step(q.x, -1.7) * gap(az - .64, w);
        float nose = max(gap(q.x - 2.04 - .1 * (q.y - .5), w), gap(q.x + 2.06, w)) * step(q.y, .66), cap = gap(distance(q.xy, vec2(-1.62, .73)) - .07, w) * step(.8, q.z);
        seamLine = max(max(door, max(bonnet, boot)), max(nose, cap)) * shown;
        diffuseColor.rgb *= 1. - .93 * seamLine; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .35, smoothstep(.462, .432, arch) * step(.5, az));`}
        vec3 upright = normalize(cross(dFdx(vAt), dFdy(vAt))); float up = smoothstep(.45, .95, abs(upright.y));
        dust = dusty(q + uSeed * 7.3, up) * uAge;
        // Old scrapes, down to the primer.
        float scrape = smoothstep(.66, .7, fbm(q.xy * vec2(1.1, 6.) + uSeed * 3.7 + step(0., q.z) * 9.)) * smoothstep(.35, 1., uAge) * step(.5, az); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .1, .09), scrape * .8);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.15, .128, .105), dust);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .92, max(dust, rubber * .5));')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= (1. - dust) * (1. - rubber);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float far = smoothstep(.02, .004, fwidth(vCar.x) + fwidth(vCar.z)); vec3 fleck = vec3(n2(vCar.xy * 900. + vCar.z * 500.), n2(vCar.zy * 900.), n2(vCar.xz * 900.)) - .5; normal = normalize(normal + fleck * .1 * far);
          // Pressed steel is never quite flat, and an old car has met a few things.
          vec3 dent = vec3(fbm(vCar.xy * 1.3 + uSeed) - .5, fbm(vCar.xz * 1.1 + uSeed * 2.) - .5, fbm(vCar.zy * 1.2 + 5.) - .5); normal = normalize(normal + (viewMatrix * vec4(dent, 0.)).xyz * .2 * uAge); }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= (1. - dust) * (1. - seamLine) * (1. - .7 * rubber); material.clearcoatRoughness = max(material.clearcoatRoughness, dust * .5);');
  });
  add(g.body, painted(false)); add(g.cabin, painted(true));
  const common = air(new THREE.MeshPhysicalMaterial({ color: '#101113', roughness: 0.62 }), 'car-trim'), rubber = air(new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.88, side: THREE.DoubleSide }), 'car-tyre', (s) => { carry(s); s.fragmentShader = s.fragmentShader.replace('void main() {', `${dirt}\nvoid main() {`).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13, .112, .092), .55 * fbm(vCar.xy * 5.) + .12);'); });
  add(g.trim, common); add(g.metal, air(new THREE.MeshStandardMaterial({ color: '#a9adb2', metalness: 1, roughness: 0.27, side: THREE.DoubleSide }), 'car-metal')); add(g.tyre, rubber); add(g.cloth, air(new THREE.MeshStandardMaterial({ color: '#1a1817', roughness: 0.95 }), 'car-cloth'));
  add(g.well, air(new THREE.MeshStandardMaterial({ color: '#030303', roughness: 1, side: THREE.DoubleSide }), 'car-well'), false);
  const lamp = (c: [number, number, number], on: boolean) => air(new THREE.MeshPhysicalMaterial({ color: on ? '#ffffff' : '#8c9196', roughness: 0.08, metalness: on ? 0 : 0.7, emissive: new THREE.Color(...c), emissiveIntensity: on ? 1 : 0 }), 'car-lamp');
  add(g.head, lamp([7, 6, 4.8], lit), false); const rear = add(g.tail, lamp([3.4, 0.12, 0.04], lit), false); if (!lit) (rear.material as THREE.MeshPhysicalMaterial).color.set('#4a0805');
  const glass = air(new THREE.MeshPhysicalMaterial({ color: '#0a0f11', roughness: 0.05, metalness: 0, clearcoat: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, specularIntensity: 1, ior: 1.7 }), 'car-glass', (s) => {
    Object.assign(s.uniforms, uniforms); carry(s);
    s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform float uAge, uSeed; float film2, crack; ${dirt}${glazing}\nvoid main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (glazing(vPart).x < .5) discard; float x = vCar.x, back = step(0., x);
        // Dust, with the clean sweep the wipers left on the screen.
        vec2 arm = vec2(vCar.z + .28, (1. - x) * 1.1); float swept = back * smoothstep(.62, .6, length(arm)) * smoothstep(.1, .12, length(arm)); film2 = clamp(uAge * (.12 + .75 * fbm(vCar.xz * 3. + vCar.y * 3. + uSeed)) * (1. - .85 * swept), 0., .8);
        // A star of cracks, on the older ones.
        vec2 hit = vec2(vCar.z - .3 + .4 * fract(uSeed * .37), x - .62); float r = length(hit), a = atan(hit.y, hit.x), ray = abs(fract(a * 1.9 + .13 * sin(r * 17.) + .3 * n2(vec2(a * 3., 1.))) - .5), ring = abs(fract(r * 6.5 + .3 * n2(vec2(a * 4., 3.))) - .5);
        crack = step(.62, uAge) * step(.3, x) * max(smoothstep(.03 / max(r * 5., .3), .0, ray) * smoothstep(.75, .2, r), smoothstep(.06, .01, ring) * smoothstep(.34, .05, r));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .17, .135), film2); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55), crack);
        float slant = 1. - abs(dot(normalize(cameraPosition - vAt), normalize(cross(dFdx(vAt), dFdy(vAt))))); diffuseColor.a = clamp(.4 + .55 * pow(slant, 3.) + film2 * .7 + crack * .6, 0., 1.);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .8, max(film2, crack));');
  });
  add(g.cabin, glass, false).renderOrder = 2;
  const cover = add(g.lens, air(new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, transparent: true, opacity: 0.16, depthWrite: false }), 'car-cover'), false); cover.renderOrder = 2;
  return group;
}
