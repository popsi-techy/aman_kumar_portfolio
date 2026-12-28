import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { matte, mesh, satin } from './materials';
import { contact, oak, plaster, weave } from './surfaces';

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
  const back = mesh(new RoundedBoxGeometry(0.56, 0.028, 0.4, 4, 0.012), matte(cover, 0.8));
  const pages = mesh(new RoundedBoxGeometry(0.52, 0.02, 0.365, 3, 0.006), matte('#fbf8f2', 0.95));
  pages.position.y = 0.02;
  g.add(back, pages);
  // A few drawn lines: a hexagon, seen when the character is turned.
  const line = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(Array.from({ length: 6 }, (_, i) => new THREE.Vector3(Math.cos((i * Math.PI) / 3) * 0.09, 0.032, Math.sin((i * Math.PI) / 3) * 0.09))),
    new THREE.LineBasicMaterial({ color: '#39465a' }),
  );
  g.add(line);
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
  const aluminium = new THREE.MeshPhysicalMaterial({ color: '#d3d6da', metalness: 0.8, roughness: 0.36, envMapIntensity: 1.15 });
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
  // Brighter towards the window, warmer near the table it reflects.
  const shell = aluminium.clone();
  const sheen = document.createElement('canvas');
  sheen.width = sheen.height = 128;
  const ctx = sheen.getContext('2d')!;
  const fall = ctx.createLinearGradient(10, 0, 96, 128);
  fall.addColorStop(0, '#ffffff');
  fall.addColorStop(0.45, '#d9dce1');
  fall.addColorStop(0.8, '#a9adb4');
  fall.addColorStop(1, '#b3a08e');
  ctx.fillStyle = fall;
  ctx.fillRect(0, 0, 128, 128);
  shell.map = new THREE.CanvasTexture(sheen);
  shell.map.colorSpace = THREE.SRGBColorSpace;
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
  const mark = mesh(new THREE.CircleGeometry(0.03, 6), new THREE.MeshPhysicalMaterial({ color: '#8f969f', metalness: 1, roughness: 0.1, envMapIntensity: 0.9 }), false);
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

/** Wide enough to run out of the frame on every side. A mug stands on it. */
export function createDesk(top: number) {
  const g = new THREE.Group();
  const board = mesh(new RoundedBoxGeometry(4.4, 0.09, 1.5, 3, 0.012), oak(4.4, 1.5));
  board.position.set(0, top - 0.045, 1.41);
  g.add(board, ...createMug(0.9, top, 1.06, 1.36));
  // Under the laptop, the sketchbook and the mug.
  ([[0.2, 0.9, 0.9, 0.62, 0.2, 0.62], [-0.58, 0.86, 0.68, 0.51, -0.42, 0.5], [0.905, 1.055, 0.235, 0.235, 0, 0.62]] as const).forEach(([x, z, w, d, turn, strength], i) => {
    const c = contact(w, d, strength, i === 2);
    c.position.set(x, top + 0.001 + i * 0.0003, z);
    c.rotation.z = turn;
    g.add(c);
  });
  return g;
}

/** Thrown stoneware: a glazed wall with real thickness, a bare clay foot, and coffee below the rim. */
function createMug(x: number, base: number, z: number, size: number) {
  const mug = new THREE.Group();
  const turned = (points: [number, number][]) => new THREE.LatheGeometry(new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(90), 72);
  const glaze = new THREE.MeshPhysicalMaterial({ color: '#f3ede1', roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.16, side: THREE.DoubleSide });
  // Up the outside, over the lip and down the inside.
  mug.add(mesh(turned([[0.052, 0.009], [0.0585, 0.014], [0.0635, 0.028], [0.0665, 0.06], [0.0675, 0.1], [0.068, 0.134], [0.0672, 0.1405], [0.0648, 0.1425], [0.0624, 0.1405], [0.0615, 0.132], [0.061, 0.1], [0.059, 0.05], [0.05, 0.02], [0.0005, 0.016]]), glaze));
  const clay = mesh(new THREE.CylinderGeometry(0.0535, 0.0515, 0.011, 64), matte('#b48a66', 0.95));
  clay.position.y = 0.0055;
  // Dark in the middle, a thin gold ring of crema where it meets the wall.
  const coffee = mesh(new THREE.CircleGeometry(0.0612, 64), new THREE.MeshPhysicalMaterial({ map: crema(), roughness: 0.3 }));
  coffee.castShadow = false;
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.y = 0.121;
  // A strap handle: wider than it is thick, thumb-rest at the top.
  const path = new THREE.CatmullRomCurve3([[0.062, 0.115], [0.088, 0.121], [0.111, 0.108], [0.117, 0.08], [0.106, 0.052], [0.084, 0.037], [0.062, 0.038]].map(([a, b]) => new THREE.Vector3(a, b, 0)));
  const strap = mesh(new THREE.TubeGeometry(path, 48, 0.0078, 14), glaze);
  strap.scale.z = 1.45;
  mug.add(clay, coffee, strap);
  mug.position.set(x, base, z);
  mug.rotation.y = -0.38;
  mug.scale.setScalar(size);
  return [mug];
}

function crema() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!, tone = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [at, c] of [[0, '#2c160b'], [0.72, '#321a0d'], [0.88, '#54301a'], [0.95, '#8d5c34'], [1, '#5f3a20']] as const) tone.addColorStop(at, c);
  ctx.fillStyle = tone;
  ctx.fillRect(0, 0, 256, 256);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** Soft slab: a box with every edge rounded over, dished to hold a back. */
function pad(w: number, h: number, d: number, dish: number, square = 0.32) {
  const uv: number[] = [];
  const g = new THREE.SphereGeometry(1, 72, 48), at = g.attributes.position as THREE.BufferAttribute;
  const round = (v: number, k: number) => Math.sign(v) * Math.abs(v) ** k;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i), z = at.getZ(i), flat = Math.hypot(x, y) || 1;
    const reach = round(Math.sqrt(Math.max(0, 1 - z * z)), 0.42), a = x / flat, b = y / flat;
    const X = w * round(a, square * 1.6) * reach, Y = h * round(b, square * 1.6) * reach;
    // Narrow at the waist, so it clears the laptop when it swings past.
    const waist = THREE.MathUtils.lerp(0.62, 1, THREE.MathUtils.smoothstep(Y / h, -1, 0.15));
    uv.push(0.2 + X * 0.5, 0.166 + Y * 0.25);
    at.setXYZ(i, X * waist, Y, d * round(z, 0.8) + dish * (X / w) ** 2 - 0.05 * (Y / h) ** 2);
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** The chair Waggle turns on: a felt back on an oak shell, held by one steel spine. Its front faces +z. */
export function createChair() {
  const g = new THREE.Group();
  const felt = mesh(pad(0.8, 0.42, 0.06, 0.12), weave('#7a6050'));
  felt.position.set(0, 0.8, -0.62);
  const shell = mesh(pad(0.83, 0.445, 0.026, 0.12), oak(4.4, 1.5));
  shell.position.set(0, 0.8, -0.675);
  const spine = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.8, -0.685], [0, 0.66, -0.75], [0, 0.4, -0.795], [0, 0, -0.72], [0, -0.13, -0.42], [0, -0.14, 0]].map((p) => new THREE.Vector3(...(p as [number, number, number])))), 48, 0.03, 16), new THREE.MeshPhysicalMaterial({ color: '#9aa2ab', metalness: 0.6, roughness: 0.38 }));
  spine.scale.x = 1.9;
  const seat = mesh(new RoundedBoxGeometry(1.02, 0.12, 0.96, 6, 0.055), weave('#7a6050'));
  seat.position.set(0, -0.06, -0.02);
  const plate = mesh(new RoundedBoxGeometry(0.2, 0.15, 0.016, 4, 0.007), spine.material as THREE.Material);
  plate.position.set(0, 0.76, -0.708);
  g.add(felt, shell, spine, plate, seat);
  return g;
}

/** The wall behind the desk: window light, pinned sketches and a honeycomb shelf. */
export function createStudy() {
  const g = new THREE.Group();
  g.position.z = -0.22; // room for the chair to turn
  const wall = mesh(new THREE.PlaneGeometry(12, 7), plaster('#aec4d8', 12, 7));
  wall.castShadow = false;
  wall.position.set(0, 0.6, -1.05);
  g.add(wall);

  // How the room's own light falls off: away from the window, into the corners and down behind the desk.
  // The sun itself is a real light (stage.ts), so its panes fall over the papers and Waggle too.
  const night = { value: 0 };
  const falloff = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), new THREE.ShaderMaterial({
    uniforms: { night },
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 p; uniform float night;
      float grain(vec2 q) { return fract(52.9829189 * fract(dot(q, vec2(.06711056, .00583715)))); }
      void main() {
        float dim = .20 * smoothstep(-1.2, 1.7, p.x) + .26 * smoothstep(-.1, -1.2, p.y) + .10 * smoothstep(.55, 1.5, p.y);
        dim = mix(dim, .40 + dim * .6, night);
        vec3 c = mix(vec3(.12, .17, .25), vec3(.03, .04, .065), night);
        gl_FragColor = vec4(c, dim + (grain(gl_FragCoord.xy) - .5) * .008);
      }`,
  }));
  falloff.position.set(-0.05, 1.05, -1.045);
  g.add(falloff);

  /** Pinned at the top, a sheet of paper leans away from the wall towards its foot. */
  const curl = (y: number) => 0.004 + 0.16 * Math.max(0, 0.16 - y) ** 2;
  const leaf = (w: number, h: number) => {
    const sheet = new THREE.PlaneGeometry(w, h, 12, 16), at = sheet.attributes.position as THREE.BufferAttribute;
    // Corners lift a little more than the middle.
    for (let i = 0; i < at.count; i++) at.setZ(i, curl(at.getY(i)) + 0.35 * Math.max(0, -at.getY(i)) * (at.getX(i) / w) ** 4);
    sheet.computeVertexNormals();
    return sheet;
  };
  const ink = new THREE.LineBasicMaterial({ color: '#5a6f88' });
  const stroke = (points: [number, number][], closed = false) => {
    const geometry = new THREE.BufferGeometry().setFromPoints(points.map(([x, y]) => new THREE.Vector3(x, y, curl(y) + 0.003)));
    return closed ? new THREE.LineLoop(geometry, ink) : new THREE.Line(geometry, ink);
  };
  const box = (x: number, y: number, w: number, h: number) => stroke([[x, y], [x + w, y], [x + w, y - h], [x, y - h]], true);
  const hex = (x: number, y: number, r: number) => stroke(Array.from({ length: 6 }, (_, i) => [x + Math.sin((i * Math.PI) / 3) * r, y + Math.cos((i * Math.PI) / 3) * r]), true);
  const paper = (x: number, y: number, w: number, h: number, tilt: number, tint: string, marks: THREE.Object3D[]) => {
    const sheet = new THREE.Group();
    const pin = mesh(new THREE.SphereGeometry(0.017, 16, 12), satin('#2f5f96'));
    pin.position.set(0, h / 2 - 0.035, 0.014);
    sheet.add(mesh(leaf(w, h), new THREE.MeshStandardMaterial({ color: tint, roughness: 0.95, side: THREE.DoubleSide })), pin, ...marks);
    sheet.position.set(x, y, -1.046);
    sheet.rotation.z = tilt;
    g.add(sheet);
  };
  paper(-1.12, 1.5, 0.42, 0.48, 0.04, '#fbf8f2', [hex(-0.062, 0.03, 0.068), hex(0.062, 0.03, 0.068), hex(0, -0.077, 0.068)]);
  // A page layout, sketched as boxes.
  paper(-0.93, 0.98, 0.46, 0.34, -0.05, '#fbf8f2', [box(-0.18, 0.09, 0.14, 0.2), box(0, 0.09, 0.18, 0.09), stroke([[0, -0.05], [0.18, -0.05]]), stroke([[0, -0.1], [0.12, -0.1]])]);
  paper(-1.36, 1.02, 0.25, 0.25, 0.07, '#f3d48c', [stroke([[-0.07, 0.03], [0.07, 0.03]]), stroke([[-0.07, -0.03], [0.02, -0.03]])]);

  // Two cells of a honeycomb, big enough to keep things in.
  const R = 0.27, wood = oak(4.4, 1.5);
  const corner = (i: number, r: number) => new THREE.Vector2(Math.sin((i * Math.PI) / 3) * r, Math.cos((i * Math.PI) / 3) * r);
  const outline = new THREE.Shape(Array.from({ length: 6 }, (_, i) => corner(i, R)));
  outline.holes.push(new THREE.Path(Array.from({ length: 6 }, (_, i) => corner(i, R - 0.032))));
  const cell = new THREE.ExtrudeGeometry(outline, { depth: 0.2, bevelEnabled: false });
  const cells = [[1.0, 1.5], [1.234, 1.095]];
  for (const [x, y] of cells) {
    const c = mesh(cell, wood);
    c.position.set(x, y, -1.04);
    g.add(c);
  }
  // A lamp in each cell, lit in the evening.
  const panel = new THREE.MeshBasicMaterial({ color: '#ffb638', transparent: true, opacity: 0, depthWrite: false });
  const lamps = cells.map(([x, y]) => {
    const back = new THREE.Mesh(new THREE.CircleGeometry(R - 0.03, 6), panel);
    back.rotation.z = Math.PI / 6;
    back.position.set(x, y, -1.036);
    const lamp = new THREE.PointLight('#ffb443', 0, 2.4, 1.7);
    lamp.position.set(x, y + 0.12, -0.8);
    g.add(back, lamp);
    return lamp;
  });
  g.userData.evening = (k: number) => {
    night.value = k;
    panel.opacity = k * 0.92;
    for (const lamp of lamps) lamp.intensity = k * 0.85;
  };
  // A small flat floor in each used cell.
  const plank = (x: number, y: number) => {
    const m = mesh(new THREE.BoxGeometry(0.4, 0.02, 0.18), wood);
    m.position.set(x, y - 0.13, -0.94);
    g.add(m);
    return y - 0.12;
  };
  const shelf = plank(1.0, 1.5);
  ([[0.9, 0.2, '#2f5f96', 0], [0.965, 0.24, '#fbf8f2', 0], [1.045, 0.21, '#4a3026', -0.16]] as const).forEach(([x, h, tint, lean]) => {
    const b = mesh(new RoundedBoxGeometry(0.052, h, 0.14, 2, 0.007), matte(tint, 0.85));
    b.position.set(x, shelf + h / 2, -0.93);
    b.rotation.z = -lean;
    g.add(b);
  });
  const sill = plank(1.234, 1.095);
  const pot = mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.09, 28), matte('#f1ede6', 0.8));
  pot.position.set(1.234, sill + 0.045, -0.93);
  g.add(pot);
  const blade = new THREE.SphereGeometry(1, 16, 12), green = matte('#5d8a63', 0.8);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2, l = mesh(blade, green), out = i % 2 ? 0.045 : 0.03;
    l.scale.set(0.021, 0.07 + (i % 3) * 0.012, 0.012);
    l.position.set(1.234 + Math.cos(a) * out, sill + 0.14 + (i % 2) * 0.02, -0.93 + Math.sin(a) * out);
    l.rotation.set(Math.sin(a) * 0.5, -a, -Math.cos(a) * 0.55);
    g.add(l);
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
