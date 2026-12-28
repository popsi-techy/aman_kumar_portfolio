import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const { lerp } = THREE.MathUtils;
let film: THREE.CanvasTexture | undefined;
/** The membrane between the veins: clear in the middle of each cell, denser towards its edges. Drawn once, for every wing. */
function membrane() {
  if (film) return film;
  const N = 512, c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = N;
  g.fillStyle = 'rgb(255 249 236 / .42)'; g.fillRect(0, 0, N, N);
  // The small veins make cells, as they do in a real wing, and smaller ones near the tip.
  const R = 41, W = R * Math.sqrt(3);
  for (const [w, a, blur] of [[11, 0.13, 5], [2.2, 0.42, 0.5]] as const) {
    g.filter = `blur(${blur}px)`; g.strokeStyle = `rgb(142 92 48 / ${a})`; g.lineWidth = w; g.beginPath();
    for (let row = -1; row < 10; row++) for (let col = -1; col < 9; col++) for (let k = 0; k < 3; k++) {
      const at = (n: number) => { const x = (col + (row % 2 ? 0.5 : 0)) * W + Math.sin((n * Math.PI) / 3) * R, y = row * R * 1.5 + Math.cos((n * Math.PI) / 3) * R; return [x + 9 * Math.sin(y * 0.031 + x * 0.013), y + 9 * Math.sin(x * 0.027 + 1)] as const; };
      g.moveTo(...at(k)); g.lineTo(...at(k + 1));
    }
    g.stroke();
  }
  film = new THREE.CanvasTexture(c); film.colorSpace = THREE.SRGBColorSpace; film.anisotropy = 8; return film;
}

/** A bee's wing: a thin film, stiffened by veins, that lets light through and shows a little colour at a slant. */
export function createWing(w: number, h: number, side: number) {
  const group = new THREE.Group(), edge = (a: number) => [Math.cos(a) * w * (0.85 + 0.25 * Math.sin(a)), h + Math.sin(a) * h] as const;
  const depth = (x: number, y: number) => 0.05 * Math.sin((y / (2 * h)) * Math.PI) - 0.5 * x * x / w + 0.006 * Math.sin(x * 60 / w * 0.2 + y * 9);
  const rings = 14, spokes = 56, at: number[] = [], uv: number[] = [], index: number[] = [];
  for (let i = 0; i <= rings; i++) for (let s = 0; s <= spokes; s++) {
    const [ex, ey] = edge((s / spokes) * Math.PI * 2), k = i / rings, x = ex * k, y = h + (ey - h) * k; at.push(x, y, depth(x, y)); uv.push(0.5 + x / (2.2 * w), y / (2 * h));
    if (i < rings && s < spokes) { const o = i * (spokes + 1) + s, m = o + spokes + 1; index.push(o, m, o + 1, o + 1, m, m + 1); }
  }
  const sheet = new THREE.BufferGeometry(); sheet.setIndex(index); sheet.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); sheet.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); sheet.computeVertexNormals();
  const skin = new THREE.Mesh(sheet, new THREE.MeshPhysicalMaterial({ map: membrane(), transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.2, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.12, iridescence: 0.85, iridescenceIOR: 1.5, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 420, emissive: '#fff1d2', emissiveIntensity: 0.05 }));
  skin.renderOrder = 3;
  const tube = (points: THREE.Vector3[], r: number, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed), closed ? 80 : 28, r, 7, closed), p = (x: number, y: number) => new THREE.Vector3(x, y, depth(x, y) + 0.001);
  const veins = [tube(Array.from({ length: 36 }, (_, i) => p(...edge((i / 36) * Math.PI * 2))), 0.0062, true)];
  for (let i = 0; i < 5; i++) { const [ex, ey] = edge(Math.PI * lerp(0.1, 0.9, i / 4)); veins.push(tube([p(0, 0.02), p(ex * 0.32, ey * 0.36), p(ex * 0.72, ey * 0.72), p(ex * 0.985, h + (ey - h) * 0.985)], 0.0046)); }
  const frame = new THREE.Mesh(mergeGeometries(veins), new THREE.MeshPhysicalMaterial({ color: '#8a5a2c', roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.3 })); frame.castShadow = frame.receiveShadow = true;
  group.add(frame, skin); group.userData.side = side;
  return group;
}
