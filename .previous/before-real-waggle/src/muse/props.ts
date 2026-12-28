import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { matte, mesh, satin } from './materials';
import { baked, lay, newRow, resetAtlas } from './baked';
import { drawn, oak, plaster, weave } from './surfaces';

/** Seat turns with the character; the foot stays put. Seat top is y = 0. */
export function createStool() {
  const profile = (pts: [number, number][]) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 64);
  const seat = new THREE.Group();
  const cushion = mesh(profile([[0, 0], [0.4, 0], [0.47, -0.012], [0.505, -0.05], [0.505, -0.075], [0.47, -0.11], [0.4, -0.12], [0, -0.12]].reverse() as [number, number][]), matte('#f1ede6', 0.9));
  const ring = mesh(profile([[0, -0.16], [0.42, -0.16], [0.44, -0.145], [0.44, -0.125], [0.42, -0.115], [0, -0.115]]), matte('#b98f68', 0.6));
  seat.add(cushion, ring);

  const foot = new THREE.Group();
  const metal = satin('#dfe3e8');
  const column = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.66, 32), metal);
  column.position.y = -0.48;
  const base = mesh(profile([[0, -0.86], [0.42, -0.86], [0.44, -0.848], [0.42, -0.83], [0.12, -0.79], [0.06, -0.76], [0, -0.76]]), metal);
  foot.add(column, base);
  return { seat, foot };
}

export function createSketchbook(cover: string) {
  const g = new THREE.Group();
  g.add(mesh(new RoundedBoxGeometry(0.56, 0.012, 0.4, 4, 0.006), matte(cover, 0.7)));
  // Leaves never line up perfectly.
  ([[0.522, 0, 0], [0.519, 0.002, 0.004], [0.522, -0.0015, -0.003]] as const).forEach(([w, x, turn], i) => {
    const leaves = mesh(new RoundedBoxGeometry(w, 0.0075, 0.366, 3, 0.002), matte(i % 2 ? '#e9e2d4' : '#f3ede1', 0.95));
    leaves.position.set(x, 0.0095 + i * 0.0075, 0);
    leaves.rotation.y = turn;
    g.add(leaves);
  });
  // The open page: a cell worked out in pencil, construction lines left in.
  const page = mesh(new THREE.PlaneGeometry(0.518, 0.362, 16, 1), new THREE.MeshStandardMaterial({
    roughness: 0.95, map: drawn(0.518, 0.362, '#f6f1e6', (pen) => {
      const hex = (x: number, y: number, r: number, weight: number) => pen.line(Array.from({ length: 7 }, (_, i) => [x + Math.cos((i * Math.PI) / 3) * r, y + Math.sin((i * Math.PI) / 3) * r] as [number, number]), weight);
      pen.line([[-0.2, 0], [0.2, 0]], 0.25);
      pen.line([[0, -0.14], [0, 0.14]], 0.25);
      hex(0, 0, 0.1, 1);
      hex(0.004, 0.002, 0.1, 0.45);
      hex(0, 0, 0.062, 0.4);
      pen.scribble(-0.225, 0.14, 0.1, 2);
      pen.scribble(0.135, -0.115, 0.09, 2);
    }),
  }), false);
  page.receiveShadow = true;
  const at = page.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < at.count; i++) at.setZ(i, 0.012 * Math.max(0, at.getX(i) / 0.26 - 0.35) ** 2);
  page.geometry.computeVertexNormals();
  page.rotation.x = -Math.PI / 2;
  page.position.y = 0.0295;
  g.add(page);
  return g;
}

/** A thin plate with rounded corners and a softened edge, centred, facing z. */
function plate(w: number, h: number, thick: number, radius: number, edge = 0.003) {
  const x = w / 2 - edge, y = h / 2 - edge, r = radius - edge, outline = new THREE.Shape();
  outline.moveTo(-x + r, -y).lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0, false)
    .lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2, false)
    .lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false)
    .lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return new THREE.ExtrudeGeometry(outline, { depth: thick - edge * 2, bevelSize: edge, bevelThickness: edge, bevelSegments: 4, curveSegments: 12 }).translate(0, 0, edge - thick / 2);
}

/** The user's side is -z; the lid hinges at +z. */
export function createLaptop() {
  const g = new THREE.Group();
  const aluminium = new THREE.MeshPhysicalMaterial({ color: '#d3d6da', metalness: 0.88, roughness: 0.3, envMapIntensity: 1.15 });
  const black = matte('#15181d', 0.5), rubber = matte('#23272d', 0.9);
  const flat = (geometry: THREE.BufferGeometry) => geometry.rotateX(-Math.PI / 2);

  const deck = mesh(flat(plate(0.56, 0.37, 0.018, 0.026)), aluminium);
  // Inset underneath, so the body floats on a thin line of shadow.
  const foot = mesh(flat(plate(0.52, 0.33, 0.008, 0.02, 0.001)), rubber);
  foot.position.y = -0.0115;
  const well = mesh(flat(plate(0.49, 0.176, 0.002, 0.008, 0.0005)), matte('#8b9097', 0.6));
  well.position.set(0, 0.0092, 0.055);
  const pad = mesh(flat(plate(0.2, 0.12, 0.002, 0.008, 0.0005)), new THREE.MeshPhysicalMaterial({ color: '#b4b8be', metalness: 0.7, roughness: 0.25, envMapIntensity: 1 }));
  pad.position.set(0, 0.0092, -0.105);
  const keys = new THREE.InstancedMesh(new RoundedBoxGeometry(0.029, 0.005, 0.027, 2, 0.002), black, 70);
  const spot = new THREE.Matrix4();
  for (let i = 0; i < 70; i++) keys.setMatrixAt(i, spot.makeTranslation(((i % 14) - 6.5) * 0.0342, 0.0125, 0.055 + (Math.floor(i / 14) - 2) * 0.0335));
  keys.receiveShadow = true;
  g.add(deck, foot, well, pad, keys);
  for (const side of [-1, 1]) for (const z of [0.05, 0.09]) {
    const port = mesh(new RoundedBoxGeometry(0.002, 0.006, 0.022, 2, 0.001), black, false);
    port.position.set(side * 0.2798, 0, z);
    g.add(port);
  }
  const hinge = mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.44, 20).rotateZ(Math.PI / 2), rubber);
  hinge.position.set(0, 0.011, 0.176);
  g.add(hinge);

  const lid = new THREE.Group();
  lid.position.set(0, 0.012, 0.176);
  // A flat lid reflects its near surroundings: bright towards the window, the desk's warmth climbing from below.
  const shell = aluminium.clone();
  shell.map = sheet(128, 128, (ctx) => {
    const across = ctx.createLinearGradient(0, 0, 128, 0), up = ctx.createLinearGradient(20, 0, 0, 128);
    for (const [at, c] of [[0, '#ffffff'], [0.35, '#e6e8ec'], [1, '#b3b7be']] as const) across.addColorStop(at, c);
    for (const [at, c] of [[0, '#ffffff'], [0.4, '#e4e4e6'], [0.8, '#b4aba2'], [0.97, '#8a7a6a']] as const) up.addColorStop(at, c);
    ctx.fillStyle = across;
    ctx.fillRect(0, 0, 128, 128);
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = up;
    ctx.fillRect(0, 0, 128, 128);
  });
  shell.map.repeat.set(1 / 0.56, 1 / 0.37);
  shell.map.offset.set(0.5, 0.5);
  const panel = mesh(plate(0.56, 0.37, 0.012, 0.026), shell);
  panel.position.y = 0.187;
  const glass = mesh(plate(0.55, 0.36, 0.002, 0.022, 0.0005), new THREE.MeshPhysicalMaterial({ color: '#0b0d11', roughness: 0.12 }), false);
  glass.position.set(0, 0.187, -0.0068);
  const screen = mesh(new THREE.PlaneGeometry(0.52, 0.325), new THREE.MeshBasicMaterial({ color: '#dcebf7' }), false);
  screen.position.set(0, 0.19, -0.0082);
  screen.rotation.y = Math.PI;
  // Polished, set flush into the brushed lid.
  const mark = mesh(new THREE.CircleGeometry(0.03, 6), new THREE.MeshPhysicalMaterial({ color: '#666c74', metalness: 1, roughness: 0.1, envMapIntensity: 0.9 }), false);
  mark.position.set(0, 0.192, 0.0064);
  mark.rotation.z = Math.PI / 6;
  lid.add(panel, glass, screen, mark);
  lid.rotation.x = 0.32;
  // The screen's spill on the character's face.
  const glow = new THREE.PointLight('#e4ebfb', 0, 1.6, 1.6);
  glow.position.set(0, 0.24, 0.05);
  g.add(lid, glow);
  return { group: g, lid, glow };
}

export function createPencil(body: string) {
  const g = new THREE.Group();
  const shaft = mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.3, 6), matte(body, 0.55));
  const wood = mesh(new THREE.ConeGeometry(0.017, 0.05, 6), matte('#e6c79f'));
  wood.position.y = -0.175;
  wood.rotation.x = Math.PI;
  const lead = mesh(new THREE.ConeGeometry(0.007, 0.02, 6), matte('#2b2f36'));
  lead.position.y = -0.192;
  lead.rotation.x = Math.PI;
  const cap = mesh(new THREE.CylinderGeometry(0.0175, 0.0175, 0.03, 12), matte('#f1ede6'));
  cap.position.y = 0.16;
  g.add(shaft, wood, lead, cap);
  return g;
}

/** Felt pocket hung from the seat. The book and laptop live in a pair of these. */
export function createPocket() {
  const g = new THREE.Group();
  const felt = matte('#dcd3c4', 0.95);
  g.add(mesh(new RoundedBoxGeometry(0.085, 0.25, 0.5, 5, 0.03), felt));
  return g;
}

/** Lay wood on a board with its grain along the longest side. `plank` picks which of the five drawn boards to cut from. */
function grain(geometry: THREE.BufferGeometry, plank: number, along: number) {
  const { position: at, normal, uv } = geometry.attributes;
  for (let i = 0; i < at.count; i++) {
    const across = Math.abs(normal.getY(i)) > 0.7 ? at.getZ(i) : Math.abs(normal.getZ(i)) > 0.7 ? at.getY(i) : at.getZ(i);
    uv.setXY(i, along + at.getX(i) / 2.6, (plank + 0.5) / 5 + across / 2.2);
  }
  return geometry;
}

/** Wide enough to run out of the frame on every side. A mug stands on it. */
export function createDesk(top: number) {
  const g = new THREE.Group();
  resetAtlas();
  const slab = lay(new RoundedBoxGeometry(4.4, 0.09, 1.5, 3, 0.008), [[1.5, 0.09], [1.5, 0.09], [4.4, 1.5], [0.1, 0.1], [4.4, 0.09], [4.4, 0.09]], 148);
  const { position: at, uv } = slab.attributes;
  for (let i = 0; i < at.count; i++) uv.setXY(i, 0.5 + at.getX(i) / 4.4, 0.5 - (at.getZ(i) - at.getY(i)) / 1.5);
  const board = mesh(slab, baked(oak()));
  board.position.set(0, top - 0.045, 1.41);
  board.userData.bake = [0.45, 0.27, 0.13];
  g.add(board, createMug(0.9, top, 1.04, 1.36));
  return g;
}

/** Thrown stoneware: a speckled glaze that breaks brown over the lip, faint finger marks, a bare clay foot. */
function createMug(x: number, base: number, z: number, size: number) {
  const mug = new THREE.Group();
  const profile = new THREE.SplineCurve(([[0.05, 0.01], [0.0565, 0.0135], [0.0625, 0.026], [0.0662, 0.055], [0.0672, 0.095], [0.0668, 0.13], [0.0664, 0.1395], [0.0647, 0.1425], [0.0627, 0.1405], [0.0618, 0.132], [0.0612, 0.1], [0.059, 0.05], [0.05, 0.02], [0.0005, 0.016]] as const).map(([r, y]) => new THREE.Vector2(r, y)));
  const points = profile.getPoints(150).map((p, i) => {
    // Finger marks, only up the outside wall.
    const wall = THREE.MathUtils.smoothstep(p.y, 0.02, 0.05) * (1 - THREE.MathUtils.smoothstep(p.y, 0.105, 0.13)) * (i < 75 ? 1 : 0);
    return new THREE.Vector2(p.x + Math.sin(p.y * 430) * 0.0003 * wall, p.y);
  });
  const glaze = new THREE.MeshPhysicalMaterial({ map: speckle(), roughness: 0.42, clearcoat: 0.85, clearcoatRoughness: 0.13, side: THREE.DoubleSide });
  const body = mesh(new THREE.LatheGeometry(points, 96), glaze);
  const clay = mesh(new THREE.CylinderGeometry(0.0525, 0.0505, 0.0125, 64), matte('#9c7350', 0.95));
  clay.position.y = 0.0062;
  const coffee = mesh(new THREE.CircleGeometry(0.0615, 64), new THREE.MeshPhysicalMaterial({ map: crema(), roughness: 0.16 }));
  coffee.castShadow = false;
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.y = 0.12;
  // A pulled strap: flat, thickest where it was pressed into the wall.
  const path = new THREE.CatmullRomCurve3([[0.06, 0.117], [0.083, 0.1235], [0.106, 0.113], [0.1155, 0.088], [0.108, 0.06], [0.087, 0.041], [0.06, 0.036]].map(([a, b]) => new THREE.Vector3(a, b, 0)));
  const strap = new THREE.TubeGeometry(path, 64, 0.0062, 18), sp = strap.attributes.position as THREE.BufferAttribute, uv = strap.attributes.uv;
  const c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < sp.count; i++) {
    const t = uv.getX(i), end = Math.exp(-((Math.min(t, 1 - t) / 0.09) ** 2));
    path.getPointAt(t, c);
    v.fromBufferAttribute(sp, i).sub(c);
    v.multiplyScalar(1 + end * 0.75);
    v.z *= 1.95 - 0.25 * end;
    v.add(c);
    sp.setXYZ(i, v.x, v.y, v.z);
    uv.setXY(i, t * 0.4, 0.1 + uv.getY(i) * 0.12);
  }
  strap.computeVertexNormals();
  // The light is worked out against a simpler mug (tools/bake.mjs).
  body.userData.simple = new THREE.LatheGeometry(profile.getPoints(18), 28);
  mug.add(body, clay, coffee, mesh(strap, glaze));
  mug.position.set(x, base, z);
  mug.rotation.y = -0.38;
  mug.scale.setScalar(size);
  for (const o of mug.children) o.userData.bake = o === body ? [0.6, 0.55, 0.45] : [0.2, 0.13, 0.08];
  return mug;
}

function sheet(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}
/** The same speckles on every visit. */
const chance = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** Unrolled glaze: round the mug along x, foot to lip to inside up y. */
function speckle() {
  return sheet(1024, 512, (ctx) => {
    const r = chance(11), run = ctx.createLinearGradient(0, 512, 0, 0);
    for (const [at, tint] of [[0, '#cdbfa8'], [0.05, '#e4dccc'], [0.38, '#e9e2d4'], [0.445, '#dfd2bd'], [0.475, '#a87f58'], [0.505, '#96694a'], [0.535, '#cdb597'], [0.6, '#e6decf'], [1, '#ddd4c3']] as const) run.addColorStop(at, tint);
    ctx.fillStyle = run;
    ctx.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 900; i++) {
      const big = r() ** 5;
      ctx.fillStyle = `rgba(${84 + r() * 40},${58 + r() * 24},${38 + r() * 16},${0.16 + r() * 0.42})`;
      ctx.beginPath();
      ctx.ellipse(r() * 1024, r() * 512, 0.8 + big * 2.6, 0.6 + big * 1.7, r() * 3, 0, 7);
      ctx.fill();
    }
  });
}

/** Black coffee: near black in the middle, amber where it thins against the wall, a few bubbles. */
function crema() {
  return sheet(256, 256, (ctx) => {
    const tone = ctx.createRadialGradient(128, 128, 0, 128, 128, 128), r = chance(5);
    for (const [at, c] of [[0, '#1c0d06'], [0.8, '#211008'], [0.92, '#432310'], [0.965, '#7a4a25'], [1, '#4b2a15']] as const) tone.addColorStop(at, c);
    ctx.fillStyle = tone;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(190,140,90,.55)';
    for (let i = 0; i < 26; i++) {
      const a = 2.2 + r() * 1.3, d = 112 + r() * 9;
      ctx.beginPath();
      ctx.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 1 + r() * 2.6, 0, 7);
      ctx.stroke();
    }
  });
}

/** A band that wraps round the back of a sitter, open at the front, with every edge rolled over. */
function wrap(inner: number, outer: number, bottom: number, top: (round: number) => number, reach: number) {
  const N = 72, M = 28, at: number[] = [], uv: number[] = [], index: number[] = [];
  for (let i = 0; i <= N; i++) {
    const k = (i / N) * 2 - 1, a = k * reach, h = top(Math.abs(k));
    // The last few steps close the end into a round nose.
    const nose = Math.sqrt(Math.max(0, 1 - Math.max(0, (Math.abs(k) - 0.95) / 0.05) ** 2));
    for (let j = 0; j <= M; j++) {
      const b = (j / M) * Math.PI * 2, c = Math.cos(b), d = Math.sin(b), mid = (inner + outer) / 2, half = (outer - inner) / 2;
      const r = mid + Math.sign(c) * Math.abs(c) ** 0.7 * half * nose, y = (h + bottom) / 2 + Math.sign(d) * Math.abs(d) ** 0.28 * ((h - bottom) / 2 - (1 - nose) * half * 1.4);
      at.push(Math.sin(a) * r, y, -Math.cos(a) * r);
      uv.push(a * mid, y);
      if (i < N && j < M) { const p = i * (M + 1) + j, q = p + M + 1; index.push(p, p + 1, q, q, p + 1, q + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * The chair Waggle turns on: a low tub, felt inside a bent oak shell. It stops
 * below the wings, and is narrow enough to turn without touching the desk.
 */
export function createChair() {
  const g = new THREE.Group();
  const rail = (k: number) => 0.43 - 0.075 * THREE.MathUtils.smoothstep(k, 0.35, 1);
  const felt = mesh(wrap(0.55, 0.632, -0.08, rail, 1.72), weave('#5d6f86'));
  const bent = wrap(0.63, 0.655, -0.12, (k) => rail(k) + 0.012, 1.76), uv = bent.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.3 + uv.getX(i) / 2.6, 0.246 + uv.getY(i) / 3.4);
  const seat = mesh(new RoundedBoxGeometry(1.0, 0.12, 0.96, 6, 0.055), felt.material as THREE.Material);
  seat.position.set(0, -0.06, 0);
  g.add(felt, mesh(bent, oak()), seat);
  return g;
}

/** The wall behind the desk: pinned sketches and a honeycomb shelf with a lamp in each cell. */
export function createStudy() {
  const g = new THREE.Group();
  g.position.z = -0.22; // room for the chair to turn
  const add = (m: THREE.Mesh, colour: [number, number, number]) => { m.userData.bake = colour; g.add(m); return m; };
  newRow();
  const wall = add(mesh(lay(new THREE.PlaneGeometry(4.6, 3.4), [[4.6, 3.4]], 110, true), baked(plaster('#a9bccb', 4.6, 3.4))), [0.4, 0.5, 0.6]);
  wall.castShadow = false;
  wall.position.set(0, 0.95, -1.05);

  /** Pinned at the top, a sheet of paper leans away from the wall towards its foot. */
  const leaf = (w: number, h: number, lift: number) => {
    const sheet = lay(new THREE.PlaneGeometry(w, h, 14, 18), [[w, h]], 170), at = sheet.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i) / w, down = 0.5 - at.getY(i) / h;
      // A slow bow across, and one lower corner that has started to curl.
      at.setZ(i, 0.007 + lift * (0.05 * down ** 2 + 0.02 * Math.sin(down * 3) * x + 0.13 * Math.max(0, down + x - 0.95) ** 2) + 0.004 * Math.cos(x * 5) * down);
    }
    sheet.computeVertexNormals();
    return sheet;
  };
  const paper = (x: number, y: number, w: number, h: number, tilt: number, tint: string, lift: number, draw: Parameters<typeof drawn>[3], pinned = true) => {
    const map = drawn(w, h, tint, draw), page = add(mesh(leaf(w, h, lift), baked(new THREE.MeshStandardMaterial({ map, roughness: 0.92, side: THREE.DoubleSide }))), tint === '#efc970' ? [0.8, 0.55, 0.18] : [0.8, 0.77, 0.7]);
    page.position.set(x, y, -1.049);
    page.rotation.z = tilt;
    if (!pinned) return;
    const pin = mesh(new THREE.LatheGeometry([[0, 0], [0.013, 0], [0.0135, 0.003], [0.0075, 0.006], [0.0062, 0.017], [0.0105, 0.021], [0.011, 0.025], [0.009, 0.0275], [0, 0.028]].map(([r, y]) => new THREE.Vector2(r, y)), 28), new THREE.MeshPhysicalMaterial({ color: '#2f5f96', roughness: 0.3, clearcoat: 0.6 }));
    pin.position.set(x - Math.sin(tilt) * (h / 2 - 0.03), y + Math.cos(tilt) * (h / 2 - 0.03), -1.046);
    pin.rotation.set(Math.PI / 2 - 0.22, 0, -0.18);
    g.add(pin);
  };
  paper(-1.12, 1.5, 0.42, 0.48, 0.04, '#f1ebdf', 1, (pen) => {
    const hex = (x: number, y: number, r: number, weight: number) => pen.line(Array.from({ length: 7 }, (_, i) => [x + Math.sin((i * Math.PI) / 3) * r, y + Math.cos((i * Math.PI) / 3) * r] as [number, number]), weight);
    for (const [x, y] of [[-0.062, 0.045], [0.062, 0.045], [0, -0.062]]) { hex(x, y, 0.069, 1); hex(x + 0.002, y - 0.001, 0.067, 0.4); }
    pen.line([[-0.15, -0.17], [0.15, -0.17]], 0.3);
    pen.scribble(-0.06, -0.185, 0.12, 1);
  });
  // A page layout, sketched as boxes.
  paper(-0.93, 0.98, 0.46, 0.34, -0.05, '#f1ebdf', 0.8, (pen) => {
    const box = (x: number, y: number, w: number, h: number, weight = 0.9) => pen.line([[x, y], [x + w, y], [x + w, y - h], [x, y - h], [x, y]], weight);
    box(-0.19, 0.1, 0.38, 0.235);
    pen.line([[-0.19, 0.07], [0.19, 0.07]], 0.6);
    box(-0.175, 0.055, 0.1, 0.17, 0.7);
    pen.hatch(-0.055, 0.055, 0.105, 0.075);
    box(-0.055, 0.055, 0.105, 0.075, 0.7);
    pen.hatch(0.065, 0.055, 0.105, 0.075);
    box(0.065, 0.055, 0.105, 0.075, 0.7);
    pen.scribble(-0.05, -0.045, 0.21, 3);
  });
  paper(-1.36, 1.02, 0.25, 0.25, 0.07, '#efc970', 1.5, (pen) => { pen.scribble(-0.085, 0.055, 0.16, 4); }, false);

  // Two cells of a honeycomb, each made of six mitred boards.
  const R = 0.27, T = 0.026, D = 0.2, apothem = (R * Math.sqrt(3)) / 2, wood = baked(oak());
  const oakTint: [number, number, number] = [0.45, 0.27, 0.13];
  const cells = [[1.0, 1.5], [1.234, 1.095]];
  cells.forEach(([x, y], n) => {
    for (let i = 0; i < 6; i++) {
      const board = lay(new RoundedBoxGeometry(R, T, D, 2, 0.0028), [[0.02, 0.1], [0.02, 0.1], [R, D], [R, D], [R, T], [R, T]], 165), at = board.attributes.position as THREE.BufferAttribute;
      grain(board, (i * 2 + n) % 5, i * 0.17 + n * 0.41);
      for (let v = 0; v < at.count; v++) at.setX(v, (at.getX(v) / (R / 2)) * (apothem - T / 2 + at.getY(v)) * Math.tan(Math.PI / 6));
      const m = add(mesh(board, wood), oakTint), a = (i * Math.PI) / 3 + Math.PI / 6;
      m.position.set(x + Math.sin(a) * (apothem - T / 2), y + Math.cos(a) * (apothem - T / 2), -1.05 + D / 2);
      m.rotation.z = -a;
    }
  });
  // A small flat floor in each cell.
  const plank = (x: number, y: number, n: number) => {
    const m = add(mesh(grain(lay(new RoundedBoxGeometry(0.42, 0.018, 0.17, 2, 0.0025), [[0.02, 0.1], [0.02, 0.1], [0.42, 0.17], [0.42, 0.17], [0.42, 0.018], [0.42, 0.018]], 165), n, n * 0.3), wood), oakTint);
    m.position.set(x, y - 0.13, -0.96);
    return y - 0.121;
  };
  const shelf = plank(1.0, 1.5, 1);
  // Cloth covers with a little foil on the spine.
  ([[0.905, 0.2, 0.05, '#2b5688', 0], [0.965, 0.245, 0.058, '#e6dfd0', 0], [1.045, 0.212, 0.05, '#4a3026', -0.16]] as const).forEach(([x, h, w, tint, lean]) => {
    const c = new THREE.Color(tint), book = lay(new RoundedBoxGeometry(w, h, 0.135, 3, 0.006), [[0.135, h], [0.135, h], [w, 0.135], [0.02, 0.02], [w, h], [0.02, 0.02]], 165);
    const b = add(mesh(book, baked(matte(tint, 0.82))), [c.r, c.g, c.b]);
    b.position.set(x, shelf + h / 2, -0.955);
    b.rotation.z = -lean;
    for (const [y, t] of [[0.3, 0.004], [0.26, 0.002], [-0.34, 0.004]] as const) {
      const foil = mesh(new THREE.BoxGeometry(w * 0.86, t, 0.001), new THREE.MeshStandardMaterial({ color: '#c9a35a', metalness: 0.8, roughness: 0.4 }), false);
      foil.position.set(0, y * h, 0.0677);
      b.add(foil);
    }
  });
  const sill = plank(1.234, 1.095, 3);
  const pot = mesh(new THREE.LatheGeometry([[0, 0], [0.043, 0], [0.047, 0.004], [0.059, 0.082], [0.0585, 0.088], [0.054, 0.088], [0.052, 0.076], [0, 0.074]].map(([r, y]) => new THREE.Vector2(r, y)), 48), new THREE.MeshStandardMaterial({ color: '#d9d2c5', roughness: 0.85, side: THREE.DoubleSide }));
  pot.position.set(1.234, sill, -0.95);
  pot.userData.bake = [0.6, 0.55, 0.48];
  g.add(pot, plant(1.234, sill + 0.07, -0.95));

  // A strip of light under the peak of each cell, washing down the wall.
  const strip = new THREE.MeshBasicMaterial({ color: '#cfc6b4' }), off = new THREE.Color('#8f8a80'), lit = new THREE.Color(5, 3.1, 1.25);
  const lamps = cells.map(([x, y]) => {
    const bar = mesh(new RoundedBoxGeometry(0.15, 0.012, 0.02, 2, 0.005), strip, false);
    bar.position.set(x, y + 0.178, -0.885);
    const lamp = new THREE.PointLight('#ffb055', 0, 2.4, 1.7);
    lamp.position.set(x, y + 0.12, -0.85);
    g.add(bar, lamp);
    return lamp;
  });
  g.userData.evening = (k: number) => {
    strip.color.copy(off).lerp(lit, k);
    for (const lamp of lamps) lamp.intensity = k * 0.4;
  };
  return g;
}

/** Sansevieria: stiff blades, dark in the middle with pale edges. */
function plant(x: number, y: number, z: number) {
  const g = new THREE.Group(), r = chance(3);
  const deep = new THREE.Color('#2f5238'), mid = new THREE.Color('#5f8558'), pale = new THREE.Color('#c3c987');
  const green = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide });
  for (let i = 0; i < 9; i++) {
    const h = 0.12 + r() * 0.085, w = 0.017 + r() * 0.006, geometry = new THREE.PlaneGeometry(1, 1, 6, 16), at = geometry.attributes.position as THREE.BufferAttribute, tint: number[] = [];
    const lean = 0.18 + r() * 0.35, twist = r() * 1.2;
    for (let v = 0; v < at.count; v++) {
      const s = at.getX(v) * 2, t = at.getY(v) + 0.5, wide = w * Math.sin(Math.min(1, 0.32 + t * 0.7) * Math.PI) ** 0.75 * (1 - t ** 5), a = twist * t;
      const X = s * wide, Z = 0.35 * wide * s * s + lean * h * 0.55 * t * t;
      at.setXYZ(v, X * Math.cos(a) + Z * Math.sin(a), t * h, Z * Math.cos(a) - X * Math.sin(a));
      const c = deep.clone().lerp(mid, 0.5 + 0.5 * Math.sin(t * 34 + Math.sin(s * 3 + i) * 1.6)).lerp(pale, THREE.MathUtils.smoothstep(Math.abs(s), 0.55, 0.8));
      tint.push(c.r, c.g, c.b);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
    geometry.computeVertexNormals();
    const blade = mesh(geometry, green), a = (i / 9) * Math.PI * 2 + r() * 0.4;
    blade.position.set(x + Math.sin(a) * 0.02, y, z + Math.cos(a) * 0.02);
    blade.rotation.y = a;
    g.add(blade);
  }
  return g;
}

/** What hangs on the wall of the header box. */
export function createRoom() {
  const g = new THREE.Group();
  const wall = mesh(new THREE.PlaneGeometry(12, 7), matte('#a9c1d8', 1));
  wall.castShadow = false;
  wall.position.set(0, 0.6, -1.05);
  g.add(wall);
  const note = (x: number, y: number, w: number, h: number, tilt: number, tint: string, draw?: 'hex' | 'lines') => {
    const n = new THREE.Group();
    n.add(mesh(new RoundedBoxGeometry(w, h, 0.012, 2, 0.004), matte(tint, 0.95)));
    const ink = new THREE.LineBasicMaterial({ color: '#5a6f88' });
    if (draw === 'hex') {
      for (const [cx, cy] of [[-0.062, 0.04], [0.062, 0.04], [0, -0.067]]) n.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(
        Array.from({ length: 6 }, (_, i) => new THREE.Vector3(cx + Math.sin((i * Math.PI) / 3) * 0.068, cy + Math.cos((i * Math.PI) / 3) * 0.068, 0.01))), ink));
    } else if (draw === 'lines') {
      for (let i = 0; i < 3; i++) n.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-w * 0.32, 0.05 - i * 0.05, 0.01), new THREE.Vector3(w * (i === 2 ? 0.05 : 0.32), 0.05 - i * 0.05, 0.01)]), ink));
    }
    n.position.set(x, y, -1.03);
    n.rotation.z = tilt;
    g.add(n);
  };
  note(-1.42, 1.12, 0.4, 0.46, 0.04, '#fbf8f2', 'hex');
  note(-1.02, 0.72, 0.28, 0.24, -0.06, '#f3d48c', 'lines');
  // Shelf with two books and a mug.
  const shelf = mesh(new RoundedBoxGeometry(0.95, 0.045, 0.26, 3, 0.012), matte('#b98f68', 0.7));
  shelf.position.set(1.42, 0.86, -0.92);
  g.add(shelf);
  ([[1.2, 0.38, '#2f5f96', 0], [1.3, 0.33, '#fbf8f2', 0], [1.405, 0.36, '#4a3026', -0.13]] as const).forEach(([x, h, tint, lean]) => {
    const b = mesh(new RoundedBoxGeometry(0.075, h, 0.2, 2, 0.008), matte(tint, 0.85));
    b.position.set(x, 0.885 + h / 2, -0.92);
    b.rotation.z = -lean;
    g.add(b);
  });
  const mug = mesh(new THREE.CylinderGeometry(0.07, 0.062, 0.14, 28), satin('#f1ede6'));
  mug.position.set(1.7, 0.955, -0.9);
  const handle = mesh(new THREE.TorusGeometry(0.042, 0.012, 10, 24), satin('#f1ede6'));
  handle.position.set(1.78, 0.955, -0.9);
  g.add(mug, handle);
  return g;
}

/** Over-ear headphones, centred between the ears. */
export function createHeadphones(tint: string) {
  const cans = new THREE.Group();
  const band = mesh(new THREE.TorusGeometry(0.63, 0.034, 16, 72, Math.PI), satin(tint));
  band.scale.set(1, 0.95, 1.7);
  cans.add(band);
  for (const s of [-1, 1]) {
    const cup = new THREE.Group();
    const pad = mesh(new THREE.TorusGeometry(0.115, 0.05, 18, 40), matte('#f3e8da', 0.95));
    const shell = mesh(new THREE.SphereGeometry(0.15, 36, 24, 0, Math.PI * 2, 0, Math.PI / 2), satin(tint));
    shell.rotation.x = Math.PI / 2;
    shell.scale.set(1, 0.6, 1);
    shell.position.z = 0.02;
    const dot = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 32), matte('#f3e8da'));
    dot.rotation.x = Math.PI / 2;
    dot.position.z = 0.108;
    cup.add(pad, shell, dot);
    cup.position.set(s * 0.6, -0.02, 0);
    cup.rotation.y = (s * Math.PI) / 2;
    cans.add(cup);
  }
  return cans;
}
