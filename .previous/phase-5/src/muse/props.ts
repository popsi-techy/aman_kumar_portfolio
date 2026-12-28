import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { matte, mesh, satin } from './materials';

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

export function createLaptop() {
  const g = new THREE.Group();
  const shell = satin('#e4e7eb');
  const deck = mesh(new RoundedBoxGeometry(0.56, 0.026, 0.36, 4, 0.012), shell);
  const keys = mesh(new RoundedBoxGeometry(0.48, 0.008, 0.18, 2, 0.003), matte('#55606e'));
  keys.position.set(0, 0.014, 0.04);
  const lid = new THREE.Group();
  lid.position.set(0, 0.012, 0.175);
  const panel = mesh(new RoundedBoxGeometry(0.56, 0.37, 0.02, 4, 0.01), shell);
  panel.position.y = 0.185;
  const screen = mesh(new THREE.PlaneGeometry(0.5, 0.31), new THREE.MeshBasicMaterial({ color: '#dcebf7' }), false);
  screen.position.set(0, 0.19, -0.0105);
  screen.rotation.y = Math.PI;
  const mark = mesh(new THREE.CircleGeometry(0.032, 6), matte('#9aa5b1', 0.4), false);
  mark.position.set(0, 0.19, 0.0105);
  lid.add(panel, screen, mark);
  lid.rotation.x = 0.32;
  // The screen's spill on the character's face.
  const glow = new THREE.PointLight('#cfe6ff', 0, 1.6, 1.6);
  glow.position.set(0, 0.24, 0.05);
  g.add(deck, keys, lid, glow);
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
