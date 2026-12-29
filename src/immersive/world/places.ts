import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { air } from './air';
import { concrete } from './city';
import type { Room } from '../sides';

const { PI, sin, cos, min, max, abs } = Math;
const chance = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const smooth = (a: number, b: number, x: number) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Shapes gathered with a colour and a finish each, then joined, so a whole room is one drawing. */
function kit() {
  const list: THREE.BufferGeometry[] = [], tint = new THREE.Color(); let frame: THREE.Matrix4 | null = null;
  const put = (g: THREE.BufferGeometry, colour: string, rough = 0.8, metal = 0, glow = 0) => {
    const flat = g.index ? g.toNonIndexed() : g, n = flat.attributes.position.count, c = new Float32Array(n * 3), f = new Float32Array(n * 3); tint.set(colour);
    for (let i = 0; i < n; i++) { tint.toArray(c, i * 3); f.set([rough, metal, glow], i * 3); }
    for (const k of Object.keys(flat.attributes)) if (k !== 'position' && k !== 'normal') flat.deleteAttribute(k);
    flat.setAttribute('color', new THREE.BufferAttribute(c, 3)); flat.setAttribute('finish', new THREE.BufferAttribute(f, 3)); if (frame) flat.applyMatrix4(frame); list.push(flat); return flat;
  };
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, colour: string, rough = 0.8, metal = 0, glow = 0, ry = 0, r = 0) => put((r ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d)).rotateY(ry).translate(x, y, z), colour, rough, metal, glow);
  /** Everything put until the next call stands here, turned by `turn`. */
  const stand = (x: number, z: number, turn = 0) => { frame = x || z || turn ? new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z) : null; };
  return { put, box, stand, done: () => mergeGeometries(list)! };
}

/** One material for everything built here. With lamps it is a room: their light is worked out per point, since real lights would slow the whole street. */
function made(lamps?: { on: { value: number }; at: { value: THREE.Vector3[] }; colour: { value: THREE.Color } }) {
  return air(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, envMapIntensity: lamps ? 0.12 : 1 }), `made-${!!lamps}`, (s) => {
    if (lamps) Object.assign(s.uniforms, { uOn: lamps.on, uLamps: lamps.at, uLampColour: lamps.colour });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 finish; varying vec3 vFinish; varying vec3 vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish; vUp = mat3(modelMatrix) * normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vFinish; varying vec3 vUp; ${lamps ? 'uniform float uOn; uniform vec3 uLamps[3]; uniform vec3 uLampColour;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${lamps ? 'diffuseColor.rgb *= .88 + .24 * fbm(vAt.xz * 2.1 + vAt.y);' : `
        float side = 1. - abs(normalize(vUp).y), wear = fbm(vAt.xz * .55 + vAt.y * .4), run = smoothstep(.5, .82, n2(vec2((vAt.x + vAt.z) * 3.7, vAt.y * .12))) * side;
        diffuseColor.rgb *= (.58 + .82 * wear) * (.86 + .28 * n2(vAt.xz * 19. + vAt.y * 23.)) * (1. - .34 * run) * mix(1., .55, side * smoothstep(1.4, 0., vAt.y));`}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${lamps ? `vec3 N = normalize(vUp), L3 = vec3(.05); for (int i = 0; i < 3; i++) { vec3 l = uLamps[i] - vAt; float q = dot(l, l); l /= sqrt(q); L3 += (max(dot(N, l), 0.) * .82 + .18) * 5.2 / (q + 1.6); }
        totalEmissiveRadiance += (diffuseColor.rgb * L3 * uLampColour + vFinish.z * uLampColour * 3.) * uOn;` : 'totalEmissiveRadiance += vFinish.z * diffuseColor.rgb;'}`);
  });
}

const canvas = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
/** Raised lettering, lit from inside or cut into stone. */
function lettering(text: string, high: number, wide: number, font: string, glow: number, colour: string) {
  let ratio = 1; const size = 150;
  const map = canvas(2048, 256, (g) => { g.font = `${size}px ${font}`; const w = g.measureText(text).width, k = min(1, 1980 / w); g.font = `${size * k}px ${font}`; ratio = (w * k) / size / k; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 1024, 134); });
  const h = min(high, wide / ratio) * (256 / size), m = air(new THREE.MeshStandardMaterial({ color: colour, emissive: colour, emissiveIntensity: glow, alphaMap: map, transparent: true, depthWrite: false, roughness: 0.5 }), 'letters', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <alphamap_fragment>', 'diffuseColor.a *= texture2D(alphaMap, vAlphaMapUv).a;'); });
  return new THREE.Mesh(new THREE.PlaneGeometry(h * 8, h), m);
}
/** Paper sketches of screens: boxes, lines, arrows. */
const sketches = (seed: number) => canvas(1024, 512, (g) => {
  const r = chance(seed); g.fillStyle = '#b9ab92'; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 15; i++) { const x = 30 + (i % 5) * 196 + r() * 18, y = 22 + Math.floor(i / 5) * 160 + r() * 12, w = 150 + r() * 20, h = 126; if (r() < 0.1) continue; g.save(); g.translate(x + w / 2, y + h / 2); g.rotate((r() - 0.5) * 0.08); g.shadowColor = 'rgb(0 0 0 / .4)'; g.shadowBlur = 8; g.shadowOffsetY = 4; g.fillStyle = i % 7 === 3 ? '#f2cc4b' : i % 7 === 5 ? '#9fc3dd' : '#f4f0e6'; g.fillRect(-w / 2, -h / 2, w, h); g.shadowColor = 'transparent'; g.strokeStyle = '#3a4350'; g.lineWidth = 2.4; g.strokeRect(-w / 2 + 14, -h / 2 + 14, w * 0.34, h * 0.42); for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(-w / 2 + 14 + w * 0.42, -h / 2 + 20 + k * 13); g.lineTo(-w / 2 + 14 + w * (0.6 + r() * 0.24), -h / 2 + 20 + k * 13); g.stroke(); } g.strokeRect(-w / 2 + 14, h * 0.1, w * 0.76, h * 0.26); g.restore(); }
});

const WIDE = 11, DEEP = 7.4, TALL = 4.3, FACE = 17, FLOORS = [0.5, 6.4];
/** Middle of a floor's window, measured up from the pavement. */
export const floorAt = (n: number) => FLOORS[min(n, 1)] + TALL / 2;
export interface Office { group: THREE.Group; build(room: number, t: number): void; tower: [number, number, number, number, number, number] }

function furnish(shelf: Room['shelf'], pictures: (THREE.Texture | null)[], seed: number) {
  const k = kit(), r = chance(seed), screens: { at: [number, number, number]; size: [number, number]; turn: number; picture: number }[] = [], half = WIDE / 2, back = -DEEP;
  // Shell: boards, plaster, a ceiling with ducts and lamps.
  k.box(0, -0.04, back / 2, WIDE, 0.08, DEEP, '#7a5535', 0.45); for (let i = 1; i < 16; i++) k.box(-half + (i * WIDE) / 16, 0.003, back / 2, 0.018, 0.004, DEEP, '#2e1d11');
  k.box(0, TALL / 2, back - 0.05, WIDE, TALL, 0.1, shelf === 'now' ? '#3f5a72' : '#b9a78b'); k.box(0, TALL + 0.05, back / 2, WIDE, 0.1, DEEP, '#8c857a');
  for (const s of [-1, 1]) k.box(s * (half + 0.05), TALL / 2, back / 2, 0.1, TALL, DEEP, '#a89a82');
  k.put(new THREE.CylinderGeometry(0.2, 0.2, WIDE, 16).rotateZ(PI / 2).translate(0, TALL - 0.42, -5.2), '#8f9499', 0.35, 0.8);
  k.box(0, 0.09, back + 0.03, WIDE, 0.18, 0.04, '#d8cfbf');
  for (let i = 0; i < 3; i++) { const x = (i - 1) * 3.5; k.box(x, TALL - 0.75, -2.9, 2.5, 0.07, 0.2, '#22252a', 0.4, 0.6); k.box(x, TALL - 0.795, -2.9, 2.4, 0.02, 0.15, '#ffffff', 0.8, 0, 1); for (const s of [-1, 1]) k.box(x + s * 1.1, TALL - 0.36, -2.9, 0.012, 0.75, 0.012, '#15171a'); }
  const chair = (x: number, z: number, turn: number) => { const g = new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z), add = (q: THREE.BufferGeometry, c: string, a = 0.8, m = 0) => k.put(q.applyMatrix4(g), c, a, m); add(new RoundedBoxGeometry(0.5, 0.09, 0.5, 2, 0.04).translate(0, 0.5, 0), '#23303d'); add(new RoundedBoxGeometry(0.48, 0.58, 0.07, 2, 0.03).rotateX(-0.12).translate(0, 0.92, -0.25), '#23303d'); add(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 10).translate(0, 0.28, 0), '#9aa0a5', 0.3, 0.9); for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.28, 0.03, 0.05).translate(0.14, 0.07, 0).rotateY((i / 5) * 2 * PI), '#24272b', 0.4, 0.5); };
  /** `look` 1 when the person sits with their back to the window, so you see the screen. */
  const desk = (x: number, z: number, kind: 'laptop' | 'monitor' | 'wide', picture: number, w = 1.8) => {
    k.box(x, 0.74, z, w, 0.05, 0.85, '#9b6d42', 0.4, 0, 0, 0, 0.015); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(x + a * (w / 2 - 0.08), 0.36, z + b * 0.34, 0.045, 0.72, 0.045, '#1c1e21', 0.4, 0.6);
    const sw = kind === 'wide' ? 1.15 : kind === 'monitor' ? 0.78 : 0.42, sh = kind === 'laptop' ? 0.27 : 0.46, y = kind === 'laptop' ? 0.93 : 1.16, zz = z - (kind === 'laptop' ? 0.05 : 0.2);
    k.box(x, y, zz - 0.02, sw + 0.035, sh + 0.035, 0.025, '#0e1013', 0.35, 0.5, 0, 0, 0.008); screens.push({ at: [x, y, zz], size: [sw, sh], turn: 0, picture });
    if (kind === 'laptop') k.box(x, 0.775, z + 0.13, 0.44, 0.016, 0.3, '#8d9196', 0.35, 0.8); else { k.box(x, 0.86, zz - 0.04, 0.05, 0.22, 0.04, '#2a2d31', 0.35, 0.8); k.box(x, 0.77, zz - 0.02, 0.26, 0.014, 0.2, '#2a2d31', 0.35, 0.8); k.box(x, 0.775, z + 0.16, 0.42, 0.018, 0.13, '#c9ccce', 0.6); k.box(x + 0.32, 0.78, z + 0.17, 0.06, 0.026, 0.1, '#c9ccce', 0.5, 0, 0, 0, 0.012); }
    k.put(new THREE.CylinderGeometry(0.042, 0.038, 0.1, 18).translate(x - w * 0.36, 0.815, z + 0.1), r() < 0.5 ? '#e8e2d6' : '#2f5f8f', 0.35); if (r() < 0.8) k.box(x + w * 0.35, 0.775, z + 0.05, 0.2, 0.02, 0.28, '#f1ede2', 0.9, 0, 0, 0.2); if (r() < 0.6) k.box(x + w * 0.35, 0.79, z + 0.05, 0.075, 0.004, 0.075, '#f2cc4b', 0.9, 0, 0, 0.1);
    chair(x + (r() - 0.5) * 0.2, z + 0.78, PI + (r() - 0.5) * 0.6);
  };
  const plant = (x: number, z: number, s = 1) => { k.put(new THREE.CylinderGeometry(0.2 * s, 0.15 * s, 0.36 * s, 20).translate(x, 0.18 * s, z), '#d9d0bf', 0.7); for (let i = 0; i < 26; i++) { const a = i * 2.4, up = 0.45 + r() * 0.8; k.put(new THREE.SphereGeometry(0.5, 8, 5).scale(0.09 * s, 0.42 * s, 0.018 * s).translate(0, 0.32 * s, 0).rotateX(0.25 + r() * 0.7).rotateY(a).translate(x, (0.25 + up * 0.55) * s, z), i % 3 ? '#3f6b35' : '#5d8a45', 0.55); } };
  const shelves = (x: number, z: number) => { for (let i = 0; i < 5; i++) { k.box(x, 0.4 + i * 0.52, z, 1.9, 0.035, 0.32, '#8a5f39', 0.5); let q = x - 0.86; while (q < x + 0.7) { const w = 0.03 + r() * 0.05, h = 0.2 + r() * 0.16; if (r() < 0.78) k.box(q + w / 2, 0.42 + i * 0.52 + h / 2, z, w * 0.92, h, 0.2, ['#7d2f24', '#23466b', '#d6cbb5', '#c8921f', '#2f4a3c', '#383b40'][Math.floor(r() * 6)], 0.85); q += w + (r() < 0.12 ? 0.18 : 0); } } for (const s of [-1, 1]) k.box(x + s * 0.95, 1.4, z, 0.035, 2.8, 0.32, '#8a5f39', 0.5); };
  const wall = (x: number, w: number) => { k.box(x, 2.1, back + 0.07, w + 0.14, w / 2 + 0.14, 0.05, '#6b4a2c', 0.5); return { x, w }; };
  let board: { x: number; w: number };
  if (shelf === 'intern') { desk(-1.3, -2.6, 'laptop', 0, 2.1); desk(2.4, -4.6, 'monitor', 1); board = wall(0.2, 4.6); shelves(4.3, back + 0.25); plant(-4.6, -1.5, 1.25); plant(4.7, -1.2, 0.8); k.box(-4.1, 1.5, -6.9, 1.5, 1.7, 0.05, '#e9ecec', 0.3); }
  else if (shelf === 'fulltime') { for (const [i, x] of [-3.6, -0.9, 1.8].entries()) { desk(x, -2.1, i === 1 ? 'wide' : 'monitor', i, 2.3); desk(x + 0.6, -5, 'monitor', (i + 1) % 3, 2.3); } board = wall(-1.6, 4.4); shelves(3.9, back + 0.25); plant(4.8, -1.4, 1.35); }
  else { desk(-3.4, -2, 'wide', 0, 2.6); desk(0.2, -2, 'wide', 2, 2.6); desk(3.6, -4.8, 'wide', 1, 2.4); board = wall(-3.4, 3.4); k.box(1.7, 2.25, back + 0.09, 3.8, 2.1, 0.08, '#0d0f12', 0.3, 0.4, 0, 0, 0.02); screens.push({ at: [1.7, 2.25, back + 0.14], size: [3.66, 1.98], turn: 0, picture: 1 }); plant(4.9, -1.5, 1.4); plant(-5, -6.6, 1.2);
    k.box(-1.6, 0.74, -5.2, 3, 0.06, 1.2, '#d8cfbf', 0.35, 0, 0, 0, 0.02); for (const a of [-1, 1]) { k.box(-1.6 + a * 1.1, 0.36, -5.2, 0.08, 0.72, 0.7, '#1c1e21', 0.4, 0.6); chair(-1.6 + a * 0.7, -6.15, 0); } }
  const group = new THREE.Group(), on = { value: 0 }, at = { value: [-1, 0, 1].map((i) => new THREE.Vector3(i * 3.5, TALL - 0.85, -2.9)) }, local = at.value.map((v) => v.clone());
  const mesh = new THREE.Mesh(k.done(), made({ on, at, colour: { value: new THREE.Color(shelf === 'now' ? '#ffd9a8' : '#ffc27d') } })); group.add(mesh);
  const pin = new THREE.Mesh(new THREE.PlaneGeometry(board.w, board.w / 2), air(new THREE.MeshBasicMaterial({ map: sketches(seed + 5) }))); pin.position.set(board.x, 2.1, back + 0.1); group.add(pin);
  const faces = screens.map((s) => { const m = air(new THREE.MeshBasicMaterial({ map: pictures[s.picture % max(1, pictures.length)] ?? null })); const q = new THREE.Mesh(new THREE.PlaneGeometry(...s.size), m); q.position.set(...s.at); group.add(q); return m; });
  return { group, place() { group.updateWorldMatrix(true, false); at.value.forEach((v, i) => v.copy(local[i]).applyMatrix4(group.matrixWorld)); }, light(t: number) {
    // Tubes catch, drop out, then hold.
    const x = smooth(0.42, 0.5, t) * (t < 0.72 && t > 0.5 ? 0.35 + 0.65 * +(sin(t * 190) > -0.2) : 1); on.value = x; (pin.material as THREE.MeshBasicMaterial).color.setScalar(0.03 + 0.5 * x); faces.forEach((m, i) => m.color.setScalar(0.02 + 1.05 * smooth(0.62 + i * 0.03, 0.7 + i * 0.03, t)));
  } };
}

/** An office block whose lowest floors can be looked into. Each role is a floor: the second one with the same company is one storey up. */
export function createOffice(name: string, rooms: Room[], side: number, z: number, pictures: (THREE.Texture | null)[], seed: number): Office {
  const group = new THREE.Group(), k = kit(), half = 13, top = 12.4, high = 34 + seed * 9; group.position.set(side * FACE, 0, z); group.rotation.y = (-side * PI) / 2;
  const stone = '#a3937a', dark = '#24272b', steel = '#3d4146', inside = rooms.map((q) => q.floor);
  // Plinth, piers, and a deep band at each floor. The piers stand forward, so they shade the glass.
  k.box(0, 0.25, -0.9, half * 2, 0.5, 2.2, '#6f675b'); for (const y of [5.6, 11.65]) { k.box(0, y, -0.3, half * 2 + 0.5, 1.5, 1.2, stone); k.box(0, y + 0.8, -0.1, half * 2 + 1, 0.16, 1.8, '#8c7d66'); k.box(0, y - 0.79, -0.15, half * 2 + 0.7, 0.1, 1.6, '#5d5344'); }
  for (const x of [-half + 0.5, -half + 4.1, -WIDE / 2 - 0.55, WIDE / 2 + 0.55, half - 4.1, half - 0.5]) { k.box(x, top / 2, 0.05, 1, top, 1.3, stone); k.box(x, 0.75, 0.1, 1.2, 0.6, 1.5, '#7c705c'); k.box(x, top / 2, 0.72, 0.5, top - 1.6, 0.06, '#8f806a'); }
  k.box(0, top / 2, -DEEP - 1.95, half * 2, top, 2.4, dark); for (const s of [-1, 1]) k.box(s * (half - 3.6), top / 2, -4.2, 7.2, top, 6.4, '#101214', 0.9);
  // Shopfront bays either side: dark glass, transoms, and one pair of doors with a lit canopy.
  const pane = (x: number, y: number, w: number, h: number) => { k.box(x, y, -0.62, w, h, 0.05, '#0b1013', 0.06, 0.25); for (const q of [-1, 0, 1]) k.box(x + (q * w) / 2, y, -0.55, 0.09, h, 0.12, steel, 0.4, 0.7); for (const q of [-0.5, 0.18, 0.5]) k.box(x, y + q * h, -0.55, w, 0.09, 0.12, steel, 0.4, 0.7); };
  for (const f of [0, 1]) { for (const s of [-1, 1]) { pane(s * 10.7, FLOORS[f] + TALL / 2, 2.8, TALL); pane(s * 7.5, FLOORS[f] + TALL / 2, 1.9, TALL); } if (!inside.includes(f)) pane(0, FLOORS[f] + TALL / 2, WIDE, TALL); }
  k.box(-10.7, 3.45, 0.7, 3.6, 0.14, 2.6, dark, 0.4, 0.6); k.box(-10.7, 3.37, 0.7, 3.2, 0.02, 2.2, '#ffd6a0', 0.8, 0, 2.6); for (const s of [-1, 1]) k.box(-10.7 + s * 0.08, 1.5, -0.42, 0.04, 1.1, 0.05, '#c8a063', 0.25, 1);
  const frame = (y: number) => { for (const s of [-1, 1]) k.box((s * WIDE) / 2, y, -0.35, 0.16, TALL, 0.22, steel, 0.35, 0.8); for (const s of [-1, 1]) k.box(0, y + (s * TALL) / 2, -0.35, WIDE, 0.16, 0.22, steel, 0.35, 0.8); for (let i = 1; i < 4; i++) k.box(-WIDE / 2 + (i * WIDE) / 4, y, -0.35, 0.075, TALL, 0.16, steel, 0.35, 0.8); k.box(0, y + TALL * 0.3, -0.35, WIDE, 0.075, 0.16, steel, 0.35, 0.8); };
  inside.forEach((f) => frame(FLOORS[f] + TALL / 2));
  // Planters by the door, thrown soil and a lean: people left, plants did not.
  for (const x of [-7.6, 7.6]) { k.box(x, 0.75, 1.6, 1.9, 0.55, 0.7, '#5b554b'); const r = chance(seed + 40 + x); for (let i = 0; i < 44; i++) k.put(new THREE.SphereGeometry(0.5, 6, 4).scale(0.07, 0.5, 0.03).translate(0, 0.25, 0).rotateX(r() * 0.9).rotateY(i * 2.4).translate(x + (r() - 0.5) * 1.6, 1, 1.6 + (r() - 0.5) * 0.4), i % 4 ? '#46603a' : '#8a7a3a', 0.8); }
  const shell = new THREE.Mesh(k.done(), made()); shell.castShadow = shell.receiveShadow = true; group.add(shell);
  const sign = lettering(name, 0.62, WIDE - 1, '"Michroma", sans-serif', 2.2, '#ffcf8a'); sign.position.set(0, 5.62, 0.33); group.add(sign);
  const glass = air(new THREE.MeshStandardMaterial({ color: '#0a0f11', roughness: 0.04, transparent: true, depthWrite: false }), 'shopglass', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float slant = 1. - abs(dot(normalize(cameraPosition - vAt), normalize(cross(dFdx(vAt), dFdy(vAt))))), film2 = smoothstep(.45, .85, fbm(vAt.zy * .8)) * .16; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.3, .24, .17), film2 * 2.); diffuseColor.a = .07 + .5 * pow(slant, 4.) + film2;`); });
  const slat = concrete('#8b7a66', 0.45); slat.metalness = 0.5;
  const slats = rooms.map((q, i) => {
    const room = furnish(q.shelf, pictures, seed * 7 + i * 3 + 2); room.group.position.set(0, FLOORS[q.floor], -0.5); group.add(room.group);
    const y0 = FLOORS[q.floor], face = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, TALL), glass); face.position.set(0, y0 + TALL / 2, -0.38); face.renderOrder = 2; group.add(face);
    // Storm shutters: every slat turns flat, then the stack runs up into the lintel.
    const n = 18, mesh = new THREE.InstancedMesh(new RoundedBoxGeometry(WIDE - 0.1, TALL / n - 0.012, 0.045, 1, 0.012), slat, n), o = new THREE.Object3D();
    mesh.castShadow = true; mesh.frustumCulled = false; group.add(mesh);
    return { room, set(t: number) { mesh.visible = t < 0.99; for (let j = 0; j < n; j++) { const open = smooth(0.02 + j * 0.008, 0.2 + j * 0.008, t), up = smooth(0.2, 0.86, t + (j / n) * 0.1), rest = y0 + ((j + 0.5) * TALL) / n; o.position.set(0, rest + (y0 + TALL + 0.02 + (j / n) * 0.3 - rest) * up, -0.18); o.rotation.x = open * 1.35; o.updateMatrix(); mesh.setMatrixAt(j, o.matrix); } mesh.instanceMatrix.needsUpdate = true; room.light(t); } };
  });
  group.updateMatrixWorld(true); slats.forEach((s) => s.room.place());
  const last = rooms.map(() => NaN);
  return { group, build(i, t) { if (last[i] !== t) { last[i] = t; slats[i].set(t); } }, tower: [side * (FACE + 14.3), top + high / 2, z, 28, high, half * 2] };
}

/**
 * The university, in its own grounds beside the street: a six-column porch on a flight of steps, a dome on a drum behind it, and a long wing either side.
 * Columns are nine times as tall as they are thick and stand two and a quarter widths apart, as the old pattern books ask.
 */
export const CAMPUS = { x: -78, turn: PI / 2, from: 62, to: -62, gate: 0 };
/** A point on the campus, `out` metres in front of the porch and `along` metres to its right, as seen in the street's own coordinates. */
export const onCampus = (along: number, y: number, out: number, z: number) => new THREE.Vector3(CAMPUS.x + along * cos(CAMPUS.turn) + out * sin(CAMPUS.turn), y, z - along * sin(CAMPUS.turn) + out * cos(CAMPUS.turn));

/** A street tree in late autumn: a trunk that keeps dividing, and leaves lit as one soft crown. */
function tree(seed: number, tall: number) {
  const r = chance(seed), wood: THREE.BufferGeometry[] = [], tips: THREE.Vector3[] = [], up = new THREE.Vector3(0, 1, 0);
  const grow = (from: THREE.Vector3, way: THREE.Vector3, long: number, thick: number, level: number) => {
    const to = from.clone().addScaledVector(way, long), g = new THREE.CylinderGeometry(thick * 0.66, thick, long, level ? 5 : 9, 1, true).translate(0, long / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, way)).translate(from.x, from.y, from.z); wood.push(g.toNonIndexed());
    if (level >= 2) tips.push(to, from.clone().lerp(to, 0.5)); if (level === 4) return;
    const n = level ? 2 + +(r() < 0.45) : 4, spin = r() * 6; for (let i = 0; i < n; i++) { const a = spin + (i / n) * 2 * PI + r() * 0.7, t = 0.42 + r() * 0.4; grow(to, way.clone().multiplyScalar(cos(t)).add(new THREE.Vector3(cos(a), 0.12, sin(a)).multiplyScalar(sin(t))).normalize(), long * (level ? 0.74 : 0.52) * (0.85 + r() * 0.3), thick * 0.62, level + 1); }
  };
  grow(new THREE.Vector3(), new THREE.Vector3((r() - 0.5) * 0.08, 1, (r() - 0.5) * 0.08).normalize(), tall * 0.34, tall * 0.021, 0);
  const middle = tips.reduce((a, b) => a.add(b), new THREE.Vector3()).divideScalar(tips.length), n = 620, at = new Float32Array(n * 36), to = new Float32Array(n * 36), v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), out = new THREE.Vector3();
  for (let i = 0; i < n; i++) { v.copy(tips[Math.floor(r() * tips.length)]).add(out.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.5)); a.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); b.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(a).normalize(); const w = 0.13 + r() * 0.13; a.multiplyScalar(w); b.multiplyScalar(w * 0.72); out.copy(v).sub(middle).normalize();
    [[1, 0], [0, 1], [-1, 0], [1, 0], [-1, 0], [0, -1], [1, 0], [-1, 0], [0, 1], [1, 0], [0, -1], [-1, 0]].forEach(([p, q], j) => { at.set([v.x + a.x * p + b.x * q, v.y + a.y * p + b.y * q, v.z + a.z * p + b.z * q], i * 36 + j * 3); to.set([out.x, out.y, out.z], i * 36 + j * 3); }); }
  const leaves = new THREE.BufferGeometry(); leaves.setAttribute('position', new THREE.BufferAttribute(at, 3)); leaves.setAttribute('normal', new THREE.BufferAttribute(to, 3)); return { wood: mergeGeometries(wood)!, leaves };
}

/** A long stone hall: buttresses between tall arched windows, a steep slate roof with dormers, gables at the ends. */
function hall(k: ReturnType<typeof kit>, w: number, d: number, h: number, seed: number) {
  const r = chance(seed), stone = '#a08d70', trim = '#c2b193', slate = '#39424a', rise = d * 0.62, n = Math.round(w / 4.4), bay = w / n;
  k.box(0, h / 2, 0, w, h, d, stone); k.box(0, 0.7, 0, w + 0.7, 1.4, d + 0.7, '#7d6f59'); k.box(0, h, 0, w + 0.9, 0.55, d + 0.9, trim); k.box(0, h * 0.53, 0, w + 0.35, 0.3, d + 0.35, trim);
  const arch = (x: number, y: number, z: number, wide: number, tall: number, turn: number, lit: number) => {
    const at = new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z), add = (g: THREE.BufferGeometry, c: string, glow = 0) => k.put(g.applyMatrix4(at), c, 0.75, 0, glow), q = wide / 2;
    add(new THREE.BoxGeometry(wide + 0.5, tall, 0.16).translate(0, tall / 2, 0), trim); add(new THREE.CylinderGeometry(q + 0.25, q + 0.25, 0.16, 18, 1, false, 0, PI).rotateX(PI / 2).rotateZ(PI / 2).translate(0, tall, 0), trim);
    add(new THREE.BoxGeometry(wide, tall, 0.06).translate(0, tall / 2, 0.09), '#ffb964', lit); add(new THREE.CylinderGeometry(q, q, 0.06, 18, 1, false, 0, PI).rotateX(PI / 2).rotateZ(PI / 2).translate(0, tall, 0.09), '#ffb964', lit);
    for (const m of [-0.17, 0.17]) add(new THREE.BoxGeometry(0.1, tall + q * 0.8, 0.08).translate(m * wide, (tall + q * 0.8) / 2, 0.13), '#2b241d'); for (const m of [0.33, 0.66, 1]) add(new THREE.BoxGeometry(wide, 0.09, 0.08).translate(0, tall * m, 0.13), '#2b241d'); add(new THREE.BoxGeometry(wide + 0.8, 0.22, 0.4).translate(0, -0.1, 0.1), trim);
  };
  for (const s of [-1, 1]) {
    for (let i = 0; i <= n; i++) { const x = -w / 2 + i * bay; k.box(x, h * 0.4, s * (d / 2 + 0.45), 0.8, h * 0.8, 0.95, '#ab997c'); k.box(x, h * 0.81, s * (d / 2 + 0.35), 0.95, 0.35, 1, trim); k.box(x, h + 1, s * (d / 2 + 0.2), 0.5, 1.6, 0.5, trim); k.put(new THREE.ConeGeometry(0.42, 1.1, 4).rotateY(PI / 4).translate(x, h + 2.3, s * (d / 2 + 0.2)), trim); }
    for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * bay; arch(x, 2, s * (d / 2 + 0.05), 1.9, h * 0.27, s > 0 ? 0 : PI, r() < 0.7 ? 1.1 : 0.1); arch(x, h * 0.6, s * (d / 2 + 0.05), 1.6, h * 0.2, s > 0 ? 0 : PI, r() < 0.5 ? 0.9 : 0.1); if (i % 2) { k.box(x, h + 1.7, s * (d / 2 - 1.5), 1.7, 2.2, 2, stone); k.box(x, h + 1.8, s * (d / 2 - 0.48), 1, 1.3, 0.06, '#ffb964', 0.7, 0, r() < 0.5 ? 0.9 : 0.1); k.put(new THREE.ConeGeometry(1.5, 1.3, 4).rotateY(PI / 4).translate(x, h + 3.4, s * (d / 2 - 1.5)), slate, 0.6); } }
    arch(s * (w / 2 + 0.05), 2.4, 0, d * 0.34, h * 0.62, (s * PI) / 2, 1.2); for (const e of [-1, 1]) { k.box(s * (w / 2), h * 0.55, e * (d / 2), 1.7, h * 1.1, 1.7, '#ab997c'); k.put(new THREE.ConeGeometry(1.25, 3.4, 4).rotateY(PI / 4).translate(s * (w / 2), h * 1.1 + 1.7, e * (d / 2)), slate, 0.6); }
  }
  const side = new THREE.Shape([new THREE.Vector2(-d / 2 - 0.2, 0), new THREE.Vector2(d / 2 + 0.2, 0), new THREE.Vector2(0, rise)]); k.put(new THREE.ExtrudeGeometry(side, { depth: w - 0.9, bevelEnabled: false }).translate(0, h + 0.2, -w / 2 + 0.45).rotateY(PI / 2), slate, 0.6);
  for (const s of [-1, 1]) { k.put(new THREE.ExtrudeGeometry(side, { depth: 0.8, bevelEnabled: false }).scale(1.04, 1.07, 1).translate(0, h + 0.2, s * (w / 2) - 0.4).rotateY(PI / 2), stone); k.put(new THREE.TorusGeometry(d * 0.09, 0.2, 6, 24).rotateY(PI / 2).translate(s * (w / 2 + 0.42), h + rise * 0.36, 0), trim); }
  for (const q of [-0.28, 0.22]) { k.box(q * w, h + rise + 0.4, d * 0.1, 1.1, 4.2, 2, '#8a5f45'); k.box(q * w, h + rise + 2.6, d * 0.1, 1.4, 0.3, 2.3, trim); }
}

/** The clock tower: what tells you from the street that this is a university. */
function clockTower(k: ReturnType<typeof kit>) {
  const stone = '#ad9a7c', trim = '#c9b99c', w = 8.2, top = 38; k.box(0, top / 2, 0, w, top, w, stone); k.box(0, 1, 0, w + 1.6, 2, w + 1.6, '#7d6f59');
  for (const y of [11, 21, 30.5, top]) k.box(0, y, 0, w + 0.9, 0.5, w + 0.9, trim); for (const a of [-1, 1]) for (const b of [-1, 1]) { k.box((a * w) / 2, top / 2 + 0.8, (b * w) / 2, 1.8, top + 1.6, 1.8, '#b5a385'); k.put(new THREE.ConeGeometry(1.15, 4.4, 8).translate((a * w) / 2, top + 3.8, (b * w) / 2), trim); }
  for (let f = 0; f < 4; f++) { const face = new THREE.Matrix4().makeRotationY((f * PI) / 2), add = (g: THREE.BufferGeometry, c: string, glow = 0) => k.put(g.applyMatrix4(face), c, 0.7, 0, glow), z = w / 2;
    // The clock, ten past ten, lit from behind.
    add(new THREE.CylinderGeometry(2.35, 2.35, 0.35, 40).rotateX(PI / 2).translate(0, 25.8, z + 0.1), trim); add(new THREE.CylinderGeometry(2, 2, 0.1, 40).rotateX(PI / 2).translate(0, 25.8, z + 0.28), '#ffdca6', 1.5); for (let i = 0; i < 12; i++) add(new THREE.BoxGeometry(0.13, i % 3 ? 0.3 : 0.52, 0.06).translate(0, 1.62, 0).rotateZ((i / 12) * 2 * PI).translate(0, 25.8, z + 0.36), '#1f1a15'); for (const [long, a] of [[1.05, 0.96], [1.55, -1.05]]) add(new THREE.BoxGeometry(0.15, long, 0.06).translate(0, long / 2 - 0.15, 0).rotateZ(a).translate(0, 25.8, z + 0.4), '#1f1a15');
    // Bell openings with louvres, and slit windows below.
    for (const x of [-1.55, 1.55]) { add(new THREE.BoxGeometry(1.9, 4.6, 0.2).translate(x, 34.2, z + 0.04), '#14110e'); for (let i = 0; i < 9; i++) add(new THREE.BoxGeometry(1.8, 0.09, 0.4).rotateX(0.6).translate(x, 32.2 + i * 0.5, z + 0.12), '#6b5a43'); }
    for (const y of [5.5, 15.5]) add(new THREE.BoxGeometry(1, 4, 0.1).translate(0, y, z + 0.03), '#ffb964', 1); for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.9, 1.2, 0.5).translate(-3 + i * 1.5, top + 0.8, z + 0.1), trim); }
  k.put(new THREE.ConeGeometry(4.5, 13, 8).rotateY(PI / 8).translate(0, top + 6.7, 0), '#4f7a68', 0.55, 0.3); k.put(new THREE.CylinderGeometry(0.06, 0.1, 3, 6).translate(0, top + 14.4, 0), '#c8a063', 0.3, 0.9); k.put(new THREE.SphereGeometry(0.3, 12, 8).translate(0, top + 13.4, 0), '#c8a063', 0.3, 0.9);
}

export function createCampus(name: string, z: number) {
  const group = new THREE.Group(), k = kit(), stone = '#b7a68a', pale = '#c9b99c', shade = '#8d7e67', D = 1.32, H = 11.9, step = D * 3.25, base = 2.7, wide = step * 5 + D * 1.7; group.position.set(CAMPUS.x, 0, z); group.rotation.y = CAMPUS.turn;
  const lathe = (p: [number, number][], n: number, px: number, py: number, pz: number, c = stone, rough = 0.85, metal = 0) => k.put(new THREE.LatheGeometry(p.map(([a, b]) => new THREE.Vector2(a, b)), n).translate(px, py, pz), c, rough, metal);
  // Steps and the platform they climb to.
  for (let i = 0; i < 15; i++) k.box(0, (i + 0.5) * (base / 15), 7.4 - i * 0.42, wide + 1.6, base / 15, 0.9, i % 2 ? '#a99a80' : '#b0a187', 0.8, 0, 0, 0, 0.02);
  k.box(0, base / 2, -5, wide + 1.6, base, 14, stone); for (const s of [-1, 1]) { k.box(s * (wide / 2 + 1.7), base / 2 + 0.2, 3.6, 1.9, base + 0.4, 9.4, stone); k.box(s * (wide / 2 + 1.7), base + 0.5, 3.6, 2.2, 0.3, 9.7, pale); }
  // Columns: a moulded foot, 24 flutes, a slight swelling, and a scrolled head.
  for (let c = 0; c < 6; c++) { const cx = (c - 2.5) * step, r0 = D / 2;
    k.box(cx, base + 0.14, 0, D * 1.42, 0.28, D * 1.42, pale); lathe([[r0 * 1.36, 0], [r0 * 1.42, 0.1], [r0 * 1.36, 0.22], [r0 * 1.16, 0.28], [r0 * 1.22, 0.4], [r0 * 1.04, 0.5]], 32, cx, base + 0.28, 0, pale);
    const g = new THREE.CylinderGeometry(1, 1, H - 1.75, 96, 8, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), t = p.getY(i) / (H - 1.75) + 0.5, r = r0 * (1 - 0.15 * t ** 1.7) * (1 - 0.055 * abs(sin(a * 12)) ** 0.6); p.setX(i, cos(a) * r); p.setZ(i, sin(a) * r); } g.computeVertexNormals(); k.put(g.translate(cx, base + 0.75 + (H - 1.75) / 2, 0), stone);
    const hy = base + H - 0.98; lathe([[r0 * 0.88, 0], [r0 * 1.0, 0.1], [r0 * 0.92, 0.2], [r0 * 1.25, 0.5]], 32, cx, hy, 0, pale); for (const s of [-1, 1]) k.put(new THREE.CylinderGeometry(0.34, 0.34, D * 1.12, 22).rotateX(PI / 2).translate(cx + s * r0 * 1.06, hy + 0.34, 0), pale), k.put(new THREE.TorusGeometry(0.2, 0.055, 6, 18).translate(cx + s * r0 * 1.06, hy + 0.34, D * 0.565), shade); k.box(cx, hy + 0.74, 0, D * 1.5, 0.34, D * 1.24, pale); }
  // Entablature with dentils, and the pediment.
  const ey = base + H; k.box(0, ey + 0.4, -4.6, wide, 0.8, 10.6, stone); k.box(0, ey + 1.35, -4.6, wide - 0.15, 1.1, 10.4, '#aa9a7f'); k.box(0, ey + 2.28, -4.6, wide + 1.1, 0.34, 11.7, pale); for (let i = 0; i < 46; i++) k.box(-wide / 2 + 0.3 + (i * (wide - 0.6)) / 45, ey + 2, 0.98, 0.3, 0.26, 0.4, pale);
  const rise = wide * 0.185, tri = new THREE.Shape([new THREE.Vector2(-wide / 2 - 0.5, 0), new THREE.Vector2(wide / 2 + 0.5, 0), new THREE.Vector2(0, rise)]); k.put(new THREE.ExtrudeGeometry(tri, { depth: 10, bevelEnabled: false }).translate(0, ey + 2.45, -9.9), '#a08f74');
  const slope = Math.atan2(rise, wide / 2 + 0.5), len = Math.hypot(rise, wide / 2 + 0.5); for (const s of [-1, 1]) k.put(new THREE.BoxGeometry(len + 0.5, 0.5, 11.4).rotateZ(-s * slope).translate((s * (wide / 2 + 0.5)) / 2, ey + 2.6 + rise / 2, -4.5), pale);
  k.put(new THREE.TorusGeometry(1.15, 0.14, 8, 36).translate(0, ey + 2.45 + rise * 0.4, 0.14), pale); k.put(new THREE.CylinderGeometry(1.05, 1.05, 0.12, 6).rotateX(PI / 2).translate(0, ey + 2.45 + rise * 0.4, 0.14), pale);
  // Behind the porch: a wall, tall doors, and lamplight.
  k.box(0, base + H / 2, -8.6, wide, H, 0.6, '#9c8c71'); for (const q of [-2, -1, 0, 1, 2]) { const w = q ? 1.9 : 3, h = q ? 5.4 : 7.4; k.box(q * step, base + h / 2, -8.25, w + 0.7, h + 0.7, 0.24, pale); k.box(q * step, base + h / 2, -8.18, w, h, 0.2, q ? '#ffb866' : '#4a2c18', 0.6, 0, q ? 1.5 : 0.05); if (q) { k.box(q * step, base + h / 2, -8.05, 0.09, h, 0.1, '#2a2119'); for (let i = 1; i < 5; i++) k.box(q * step, base + (i * h) / 5, -8.05, w, 0.09, 0.1, '#2a2119'); } else for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.box(s * 0.74, base + 0.95 + i * 1.8, -8.04, 1.1, 1.4, 0.1, '#5d3920', 0.5); }
  for (const q of [-2, -1, 0, 1, 2]) { k.box(q * step, base + H - 2.6, -3.6, 0.05, 5, 0.05, '#2b2621', 0.4, 0.8); k.put(new THREE.CylinderGeometry(0.26, 0.2, 0.75, 6).translate(q * step, base + H - 5.3, -3.6), '#ffc27a', 0.6, 0, 5); k.put(new THREE.ConeGeometry(0.36, 0.34, 6).translate(q * step, base + H - 4.76, -3.6), '#2b2621', 0.4, 0.8); }
  // Wings: arched windows below, square ones above, cut right through a thick wall.
  const wing = 15, wy = base + H - 0.6; for (const s of [-1, 1]) { const cx = s * (wide / 2 + wing / 2 + 0.2), wall = new THREE.Shape([new THREE.Vector2(-wing / 2, 0), new THREE.Vector2(wing / 2, 0), new THREE.Vector2(wing / 2, wy), new THREE.Vector2(-wing / 2, wy)]);
    for (let i = 0; i < 4; i++) { const wx = (i - 1.5) * 3.6, a = new THREE.Path(); a.moveTo(wx - 1.05, 2.2); a.lineTo(wx + 1.05, 2.2); a.lineTo(wx + 1.05, 6); a.absarc(wx, 6, 1.05, 0, PI, false); a.lineTo(wx - 1.05, 2.2); wall.holes.push(a); const b = new THREE.Path(); b.moveTo(wx - 0.85, 9.1); b.lineTo(wx + 0.85, 9.1); b.lineTo(wx + 0.85, 12); b.lineTo(wx - 0.85, 12); b.closePath(); wall.holes.push(b);
      const lit = (i * 7 + (s > 0 ? 2 : 0)) % 5; k.box(cx + wx, 4.7, -4.9, 2.3, 5.2, 0.05, '#ffb35c', 0.7, 0, lit === 1 ? 0.12 : 1.25); k.box(cx + wx, 10.55, -4.9, 1.9, 3, 0.05, '#ffbe72', 0.7, 0, lit > 2 ? 0.1 : 0.9);
      for (const q of [-0.35, 0.35]) { k.box(cx + wx + q, 4.7, -4.75, 0.07, 5, 0.08, '#2a2119'); k.box(cx + wx + q * 0.8, 10.55, -4.75, 0.07, 3, 0.08, '#2a2119'); } for (const q of [3.4, 4.7, 6, 10.5]) k.box(cx + wx, q, -4.75, 2.1, 0.07, 0.08, '#2a2119');
      k.box(cx + wx, 2.08, -3.75, 2.6, 0.24, 0.7, pale); k.box(cx + wx, 8.98, -3.75, 2.2, 0.22, 0.6, pale); k.box(cx + wx, 12.2, -3.75, 2.3, 0.3, 0.6, pale); k.box(cx + wx, 7.25, -3.8, 0.42, 0.66, 0.6, pale); k.put(new THREE.TorusGeometry(1.18, 0.12, 6, 20, PI).translate(cx + wx, 6, -3.9), pale);
      // Books and shelves, dark against the light inside.
      const r = chance(31 + i * 5 + s); for (let q = 0; q < 9; q++) k.box(cx + wx - 0.9 + q * 0.22, 2.7 + r() * 0.1, -4.82, 0.15, 0.5 + r() * 0.5, 0.05, '#3a2415'); }
    k.put(new THREE.ExtrudeGeometry(wall, { depth: 0.9, bevelEnabled: false, curveSegments: 12 }).translate(cx, 0, -4.8), stone); k.box(cx, wy / 2, -11, wing, wy, 11.8, '#1a1613'); k.box(cx, 0.8, -4, wing + 0.3, 1.6, 0.6, shade); k.box(cx, 8.2, -3.75, wing + 0.2, 0.4, 0.5, pale); k.box(cx, wy + 0.3, -9.6, wing + 0.9, 0.6, 13, pale);
    for (let i = 0; i < 25; i++) lathe([[0.1, 0], [0.16, 0.25], [0.08, 0.5], [0.12, 0.8]], 8, cx - wing / 2 + 0.3 + i * 0.6, wy + 0.6, -3.6, pale); k.box(cx, wy + 1.5, -3.6, wing + 0.3, 0.2, 0.45, pale); for (const q of [-0.5, 0, 0.5]) { k.box(cx + q * wing, wy / 2, -3.75, 0.9, wy, 0.4, '#b0a084'); k.box(cx + q * wing, wy + 1.1, -3.6, 0.7, 1.1, 0.7, pale); } }
  // Drum with its own ring of columns, ribbed dome, lantern.
  const dz = -15, R = 8.6, dy = ey + 2.4; k.put(new THREE.CylinderGeometry(R + 1.6, R + 1.9, 2.4, 56).translate(0, dy + 1, dz), stone); k.put(new THREE.CylinderGeometry(R - 0.5, R - 0.5, 6, 56).translate(0, dy + 5, dz), '#8c7c63'); k.put(new THREE.CylinderGeometry(R + 1, R + 0.7, 0.9, 56).translate(0, dy + 8.3, dz), pale);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * 2 * PI + 0.13, px = sin(a) * (R + 0.35), pz = cos(a) * (R + 0.35) + dz; lathe([[0.42, 0], [0.34, 0.2], [0.29, 5.1], [0.42, 5.5]], 14, px, dy + 2.3, pz); const b = a + PI / 24, g = new THREE.BoxGeometry(1.05, 3.2, 0.2).rotateY(b).translate(sin(b) * (R - 0.45), dy + 5, cos(b) * (R - 0.45) + dz); k.put(g, '#ffb35c', 0.7, 0, i % 5 === 2 ? 0.1 : 1.3); }
  const arc: [number, number][] = Array.from({ length: 22 }, (_, i) => { const a = (i / 21) * PI * 0.47; return [cos(a) * (R + 0.15), sin(a) * (R + 1)]; }); lathe(arc, 72, 0, dy + 8.7, dz, '#4f7a68', 0.55, 0.35);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 2 * PI, curve = new THREE.CatmullRomCurve3(arc.filter((_, j) => j % 3 === 0).map(([q, y]) => new THREE.Vector3(sin(a) * (q + 0.05), y + 0.03, cos(a) * (q + 0.05)))); k.put(new THREE.TubeGeometry(curve, 18, 0.13, 6).translate(0, dy + 8.7, dz), '#3e6455', 0.5, 0.4); }
  const ly = dy + 8.7 + R + 0.7; lathe([[1.5, 0], [1.5, 0.4], [1.2, 0.5]], 24, 0, ly, dz, pale); for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * PI; k.put(new THREE.CylinderGeometry(0.13, 0.15, 2.2, 10).translate(sin(a) * 1.05, ly + 1.6, cos(a) * 1.05 + dz), pale); } k.put(new THREE.CylinderGeometry(0.6, 0.6, 1.9, 12).translate(0, ly + 1.5, dz), '#ffc06e', 0.6, 0, 4); lathe([[1.4, 0], [1.3, 0.25], [0.9, 0.9], [0.12, 1.4], [0.07, 3.4], [0.01, 3.5]], 24, 0, ly + 2.7, dz, '#4f7a68', 0.5, 0.4);
  // The path from the gate: lamps, clipped hedges and benches either side.
  for (const s of [-1, 1]) {
    for (let i = 0; i < (s < 0 ? 3 : 2); i++) { const px = s * 6.6, pz = 15 + i * 11.5; lathe([[0.36, 0], [0.34, 0.5], [0.14, 0.8], [0.09, 1.2], [0.08, 4.4], [0.16, 4.6]], 14, px, 0, pz, '#24272b', 0.45, 0.7); k.put(new THREE.SphereGeometry(0.3, 16, 12).translate(px, 4.9, pz), '#ffcd8f', 0.6, 0, 4); }
    for (let i = 0; i < 3; i++) { const pz = 21 + i * 7.4; k.box(s * 7.4, 0.5, pz, 1.2, 1, 5.6, '#36452a', 0.95, 0, 0, 0, 0.12); }
    k.box(s * 6.3, 0.46, 11.4, 0.6, 0.1, 2.2, '#6c4a2d', 0.6); for (const q of [-0.8, 0.8]) k.box(s * 6.3, 0.2, 11.4 + q, 0.5, 0.4, 0.14, shade);
  }
  // The rest of the college: a hall either side running back from the street, the clock tower, and the library across the far end.
  k.stand(-47, -29, PI / 2); hall(k, 52, 15, 15, 5); k.stand(47, -29, PI / 2); hall(k, 52, 15, 15, 9); k.stand(6, -76); hall(k, 104, 18, 24, 13); k.stand(-27, -36); clockTower(k); k.stand(0, 0);
  const mesh = new THREE.Mesh(k.done(), made()); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
  const cut = lettering(name.toUpperCase(), 0.72, wide - 3, '"Michroma", serif', 0.35, '#e8c88f'); cut.position.set(0, ey + 1.34, 0.64); group.add(cut);
  // The edge of the grounds, square to the street: a low wall with railings, stone piers, and the gate standing open.
  const e = kit(), line = -17.7, gate = CAMPUS.gate, iron = '#1d2023', all = new THREE.Group(), half = 6.4; all.add(group);
  for (const [a, b] of [[CAMPUS.from - 1, gate + half], [gate - half, CAMPUS.to + 1]]) {
    const long = a - b, mid = (a + b) / 2, bays = Math.round(long / 6), n = Math.round(long / 0.24); e.box(line, 0.35, mid, 0.5, 0.7, long, '#94856c'); e.box(line, 0.75, mid, 0.62, 0.12, long, pale); for (const y of [1.02, 2.4]) e.box(line, y, mid, 0.05, 0.06, long, iron, 0.45, 0.6);
    for (let i = 0; i <= n; i++) e.box(line, 1.75, b + (i * long) / n, 0.026, 1.95, 0.026, iron, 0.45, 0.6);
    for (let i = 0; i <= bays; i++) { const q = b + (i * long) / bays; e.box(line, 1.4, q, 0.7, 2.8, 0.7, '#a39378'); e.box(line, 2.88, q, 0.86, 0.18, 0.86, pale); }
  }
  for (const s of [-1, 1]) { const q = gate + s * half; e.box(line, 0.3, q, 1.7, 0.6, 1.7, shade); e.box(line, 2.5, q, 1.3, 4.4, 1.3, stone); e.box(line, 4.75, q, 1.7, 0.3, 1.7, pale); e.box(line, 5, q, 1.3, 0.22, 1.3, pale); e.put(new THREE.SphereGeometry(0.46, 20, 14).translate(line, 5.5, q), pale);
    // Each leaf has swung inwards, clear of the path.
    const leaf = new THREE.Matrix4().makeRotationY(s * 0.3).setPosition(line - 0.7, 0, q - s * 0.5), bar = (px: number, py: number, w: number, h: number) => e.put(new THREE.BoxGeometry(w, h, 0.045).translate(-px, py, 0).applyMatrix4(leaf), iron, 0.45, 0.6); for (const y of [0.3, 1.5, 3.1]) bar(2.2, y, 4.4, 0.07); for (let i = 0; i <= 22; i++) bar(i * 0.2, 1.75 + sin((i / 22) * PI * 0.5) * 0.25, 0.03, 3.3 - sin((i / 22) * PI * 0.5) * 0.5); }
  // Trees: along the railings, and framing the front without standing before it.
  const kinds = [tree(11, 11), tree(29, 13), tree(53, 9.5)], place = new THREE.Object3D(), spots: [number, number][] = [[-23, 54], [-24, 41], [-22.6, 28], [-23.4, 15], [-23, -16], [-22.4, -30], [-23.6, -43], [-23, -55]]; for (const [a, o] of [[-19.5, 25], [-31, 34], [-34, 16], [20, 20], [30, 32], [36, 14]]) { const p = onCampus(a, 0, o, 0); spots.push([p.x, p.z]); }
  spots.forEach(([px, pz], i) => { const t = kinds[i % 3]; place.position.set(px, 0, pz); place.rotation.y = i * 2.1; place.scale.setScalar(0.9 + ((i * 7) % 5) * 0.07); place.updateMatrix(); e.put(t.wood.clone().applyMatrix4(place.matrix), '#3b2f26', 0.95); e.put(t.leaves.clone().applyMatrix4(place.matrix), ['#8a5a1c', '#9c6f22', '#6f5a22'][i % 3], 0.85, 0, 0.05); });
  const bounds = new THREE.Mesh(e.done(), mesh.material); bounds.position.z = z; bounds.castShadow = bounds.receiveShadow = true; all.add(bounds);
  return { group: all, porch: onCampus(0, base + 5.5, -3, z) };
}

/** Ducted fans at the corners of a flying screen: what holds it up, seen working. */
export function createRotors(w: number, h: number) {
  const group = new THREE.Group(), hull = air(new THREE.MeshStandardMaterial({ color: '#1b1e22', metalness: 0.65, roughness: 0.38 })), steel = air(new THREE.MeshStandardMaterial({ color: '#8f959b', metalness: 0.95, roughness: 0.28 })), hot = air(new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.6, 0.9) }));
  const blades = new THREE.InstancedMesh(new THREE.BoxGeometry(0.62, 0.015, 0.13).rotateX(0.5).translate(0.36, 0, 0), steel, 20), spots: [number, number, number][] = [], ring = new THREE.LatheGeometry([[0.74, -0.2], [0.8, -0.24], [0.92, -0.16], [0.95, 0.1], [0.87, 0.24], [0.78, 0.2], [0.74, 0.1], [0.74, -0.2]].map(([a, b]) => new THREE.Vector2(a, b)), 40);
  for (const x of [-1, 1]) for (const y of [-1, 1]) { const px = x * (w / 2 + 1.55), py = y * (h / 2 - 0.35), pz = -0.5; spots.push([px, py, pz]);
    const parts = [new THREE.Mesh(ring, hull), new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.4, 18), steel), new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.16, 0.24, 2, 0.05), hull), new THREE.Mesh(new THREE.TorusGeometry(0.77, 0.014, 6, 40).rotateX(PI / 2), hot)]; parts[2].position.x = -x * 1.05; parts[3].position.y = -0.21; const g = new THREE.Group(); g.add(...parts); for (const a of [0, 1, 2]) { const strut = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.04), hull); strut.position.y = -0.14; strut.rotation.y = (a * PI) / 3; g.add(strut); } g.position.set(px, py, pz); g.traverse((o) => { o.castShadow = true; }); group.add(g); }
  group.add(blades); blades.frustumCulled = false; const o = new THREE.Object3D();
  return { group, spin(t: number, time: number) { const k = smooth(0.35, 0.8, t); group.visible = k > 0.01; group.children.forEach((c, i) => { if (i < 4) c.scale.setScalar(max(0.001, k)); }); for (let i = 0; i < 20; i++) { const q = i >> 2 > 3 ? 3 : Math.floor(i / 5), [x, y, z] = spots[q]; o.position.set(x, y, z); o.scale.setScalar(max(0.001, k)); o.rotation.y = ((i % 5) / 5) * 2 * PI + time * (q % 3 ? 17 : -17); o.updateMatrix(); blades.setMatrixAt(i, o.matrix); } blades.instanceMatrix.needsUpdate = true; } };
}
