import * as THREE from 'three';

/** Painted plaster, oak and soft contact shadows, drawn once in code so no image files are needed. */

const hash = (x: number, y: number) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
/** Value noise. Repeats after px, py lattice cells. */
function noise(x: number, y: number, px = 4096, py = 4096) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx *= fx * (3 - 2 * fx);
  fy *= fy * (3 - 2 * fy);
  const at = (i: number, j: number) => hash((((ix + i) % px) + px) % px, (((iy + j) % py) + py) % py);
  return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
}

function paint(w: number, h: number, pixel: (x: number, y: number) => [number, number, number]) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!, image = ctx.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const [r, g, b] = pixel(x, y);
    image.data[i] = r;
    image.data[i + 1] = g;
    image.data[i + 2] = b;
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
}

/** Rolled paint: fine stipple over slow unevenness. One tile covers one unit of wall. */
export function plaster(tint: string, width: number, height: number) {
  const bump = paint(384, 384, (x, y) => {
    const u = x / 384, v = y / 384;
    const k = 255 * (0.24 * noise(u * 150, v * 150, 150, 150) + 0.26 * noise(u * 56, v * 56, 56, 56) + 0.5 * noise(u * 7, v * 5, 7, 5));
    return [k, k, k];
  });
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(width, height);
  return new THREE.MeshStandardMaterial({ color: tint, roughness: 0.92, bumpMap: bump, bumpScale: 0.8 });
}

let threads: THREE.Texture | undefined;
/** Wool felt with a plain weave just showing. */
export function weave(tint: string) {
  threads ??= paint(256, 256, (x, y) => {
    const u = (x / 256) * 32, v = (y / 256) * 32, over = (Math.floor(u) + Math.floor(v)) % 2;
    const bow = Math.sin((over ? u % 1 : v % 1) * Math.PI) * 0.6 + Math.sin((over ? v % 1 : u % 1) * Math.PI) * 0.4;
    const k = 255 * (0.25 + 0.5 * bow + 0.25 * hash(x, y));
    return [k, k, k];
  });
  threads.wrapS = threads.wrapT = THREE.RepeatWrapping;
  threads.repeat.set(9, 9);
  return new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0.95, bumpMap: threads, bumpScale: 0.7, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new THREE.Color('#d8c3ae') });
}

let boardsMap: THREE.Texture | undefined;
/** Oak boards. The grain runs along x. Drawn for the desk and reused by the shelf. */
export function oak(width: number, depth: number) {
  const map = boardsMap ??= drawOak(width, depth);
  return new THREE.MeshPhysicalMaterial({ map, bumpMap: map, bumpScale: 0.5, roughness: 0.52, clearcoat: 0.18, clearcoatRoughness: 0.45 });
}

function drawOak(width: number, depth: number) {
  const W = 1024, H = Math.round((W * depth) / width), boards = 3;
  const map = paint(W, H, (x, y) => {
    const u = (x / W) * width, v = (y / H) * depth, board = Math.floor((y / H) * boards), at = (y / H) * boards - board;
    const shift = board * 17.3;
    // Growth rings, bent slowly along the board.
    const bend = noise(u * 0.9 + shift, v * 2.2 + shift) * 1.5;
    const ring = 0.5 + 0.5 * Math.sin((v * 5 + bend) * 11);
    const fibre = noise(u * 7 + shift, v * 190), pore = Math.max(0, noise(u * 16 + shift, v * 330) - 0.72) * 3;
    const seam = Math.min(at, 1 - at) * (H / boards) < 0.8 ? 0.55 : 1;
    const k = (0.9 + 0.09 * ring + 0.13 * (fibre - 0.5) - 0.13 * pore + (hash(board, 3) - 0.5) * 0.1) * seam;
    return [203 * k, 160 * k * (0.985 + 0.015 * ring), 117 * k * (0.95 + 0.05 * ring)];
  });
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

const soft: Partial<Record<'round' | 'square', THREE.Texture>> = {};
/** The dark line where a thing meets the table, which the shadow map is too coarse to draw. */
export function contact(width: number, depth: number, strength: number, round = false) {
  const map = soft[round ? 'round' : 'square'] ??= (() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d')!, image = ctx.createImageData(128, 128);
    const side = (t: number) => THREE.MathUtils.smoothstep(Math.min(t, 1 - t), 0, 0.17);
    for (let i = 0; i < 128 * 128; i++) image.data[i * 4 + 3] = 255 * (round
      ? 1 - THREE.MathUtils.smoothstep(Math.hypot((i % 128) - 63.5, Math.floor(i / 128) - 63.5) / 63.5, 0.55, 1)
      : side((i % 128) / 127) * side(Math.floor(i / 128) / 127));
    ctx.putImageData(image, 0, 0);
    return new THREE.CanvasTexture(canvas);
  })();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), new THREE.MeshBasicMaterial({ map, color: '#2a160a', transparent: true, opacity: strength, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  return m;
}
