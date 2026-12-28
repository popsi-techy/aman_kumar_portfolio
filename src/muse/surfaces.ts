import * as THREE from 'three';
import { textures } from './baked';

/** What things are made of. The oak and plaster pictures come from tools/surfaces.py; felt and paper are drawn here. */

const hash = (x: number, y: number) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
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

/** Rolled paint over plaster. */
export function plaster(tint: string, width: number, height: number) {
  const map = textures.plaster;
  map.repeat.set(width / 1.1, height / 1.1);
  return new THREE.MeshStandardMaterial({ color: tint, roughness: 1, roughnessMap: map, bumpMap: map, bumpScale: 1.1 });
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
  threads.repeat.set(2.6, 2.6);
  return new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0.95, bumpMap: threads, bumpScale: 0.5, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new THREE.Color('#aebccc') });
}

/** Oiled oak: the pores are dull, the hard late wood shines a little. */
export function oak() {
  return new THREE.MeshPhysicalMaterial({ map: textures.oak, bumpMap: textures.oakSurface, bumpScale: 0.9, roughness: 1, roughnessMap: textures.oakSurface });
}

type Point = [number, number];
export interface Pen {
  line(points: Point[], weight?: number): void;
  /** Lines of handwriting too small to read. */
  scribble(x: number, y: number, width: number, lines: number): void;
  hatch(x: number, y: number, w: number, h: number): void;
}
/** A sheet of paper with something drawn on it by hand. Points are in scene units from the middle, y up. */
export function drawn(w: number, h: number, tint: string, draw: (pen: Pen) => void) {
  const scale = 1100, canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!;
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // Fibres in the stock.
  for (let i = 0; i < 1500; i++) {
    ctx.strokeStyle = r() > 0.5 ? 'rgba(255,255,255,.16)' : 'rgba(110,90,60,.07)';
    ctx.lineWidth = 0.8;
    const x = r() * canvas.width, y = r() * canvas.height, a = r() * 6.3, l = 3 + r() * 12;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * l, y + Math.sin(a) * l, x + Math.cos(a + 0.7) * l * 1.6, y + Math.sin(a + 0.7) * l * 1.6);
    ctx.stroke();
  }
  const X = (x: number) => (x / w + 0.5) * canvas.width, Y = (y: number) => (0.5 - y / h) * canvas.height;
  ctx.lineCap = 'round';
  // Graphite: pressure varies, corners overshoot, no line is quite straight.
  const stroke = (a: Point, b: Point, weight: number) => {
    const n = Math.max(3, Math.round(Math.hypot(X(b[0]) - X(a[0]), Y(b[1]) - Y(a[1])) / 9)), bow = (r() - 0.5) * 3.2, over = 0.012 + r() * 0.012;
    let px = 0, py = 0;
    for (let i = 0; i <= n; i++) {
      const t = -over + (i / n) * (1 + over * 2), x = X(a[0] + (b[0] - a[0]) * t) + (r() - 0.5) * 0.9, y = Y(a[1] + (b[1] - a[1]) * t) + Math.sin(t * Math.PI) * bow + (r() - 0.5) * 0.9;
      if (i) {
        ctx.strokeStyle = `rgba(52,58,70,${(0.55 + r() * 0.3) * Math.min(1, weight + 0.1)})`;
        ctx.lineWidth = (2.3 + r() * 1.1) * (0.55 + weight * 0.5);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
      px = x;
      py = y;
    }
  };
  const pen: Pen = {
    line(points, weight = 1) { for (let i = 1; i < points.length; i++) stroke(points[i - 1], points[i], weight); },
    scribble(x, y, width, lines) {
      ctx.strokeStyle = 'rgba(52,58,70,.72)';
      ctx.lineWidth = 2.1;
      for (let l = 0; l < lines; l++) {
        let at = x;
        const end = x + width * (l === lines - 1 && lines > 1 ? 0.6 : 0.9 + r() * 0.1), base = Y(y - l * 0.026);
        while (at < end) {
          const word = Math.min(end - at, 0.014 + r() * 0.032);
          ctx.beginPath();
          ctx.moveTo(X(at), base);
          for (let u = 0; u < word; u += 0.0038) ctx.quadraticCurveTo(X(at + u + 0.001), base - 4 - r() * (r() > 0.8 ? 13 : 5), X(at + u + 0.0038), base + (r() - 0.4) * 3);
          ctx.stroke();
          at += word + 0.009;
        }
      }
    },
    hatch(x, y, w2, h2) { for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9; stroke([x + w2 * t, y - 0.004], [x + w2 * Math.max(0.02, t - 0.2), y - h2 + 0.004], 0.22); } },
  };
  draw(pen);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}
