import * as THREE from 'three';

/**
 * The part of the room behind the camera: a window on the left and, by evening,
 * a shaded lamp on the right. Nothing here is ever in shot, but everything in
 * shot is lit by it and reflects it. tools/bake.mjs reads the same numbers.
 */
type RGB = [number, number, number];
const ramp = (x: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const inside = (x: number, a: number, b: number, s: number) => ramp(x, a - s, a + s) * (1 - ramp(x, b - s, b + s));

/** Brightness of the sky through the glass, and the panes' extent along and up the wall, a unit away. */
export const GLASS = { day: [4.6, 5.3, 6.1], night: [0.13, 0.18, 0.3], along: [[0.1, 0.92], [1.0, 1.85]], up: [[-0.05, 0.62], [0.69, 1.35]] };

/** The lamp's brightest. */
export const SHADE = { colour: [7.6, 4.5, 1.95] };
export const shadeAt = (x: number, y: number, z: number) => Math.exp(-(((x - 0.62) / 0.2) ** 2 + ((y - 0.45) / 0.16) ** 2 + ((z - 0.64) / 0.3) ** 2));

/** Light arriving from direction (x, y, z), a unit vector. */
export function ambience(x: number, y: number, z: number, night: boolean, withWindow = true): RGB {
  // Two panes across and two down, on the wall to the left.
  let glass = 0;
  if (withWindow && x < -0.05) {
    const u = z / -x, v = y / -x;
    glass = (inside(u, 0.1, 0.92, 0.02) + inside(u, 1.0, 1.85, 0.02)) * (inside(v, -0.05, 0.62, 0.02) + inside(v, 0.69, 1.35, 0.02));
  }
  // The lamp's shade: a soft warm drum, up and to the right.
  const shade = withWindow ? shadeAt(x, y, z) : 0;
  const up = ramp(y, -0.2, 0.75), down = ramp(-y, 0.05, 0.6), left = ramp(-x, -0.7, 0.8);
  // Daylight pools on the ceiling and far wall beside the window, and thins out across the room.
  const pool = Math.exp(-(((x + 0.62) / 0.5) ** 2 + ((y - 0.55) / 0.55) ** 2 + ((z - 0.6) / 0.6) ** 2));
  if (night) {
    const base = 0.018 + 0.022 * up + 0.012 * left;
    return [base * 0.95 + shade * SHADE.colour[0] + glass * GLASS.night[0] + down * 0.035, base * 1.0 + shade * SHADE.colour[1] + glass * GLASS.night[1] + down * 0.02, base * 1.35 + shade * SHADE.colour[2] + glass * GLASS.night[2]];
  }
  const base = 0.1 + 0.16 * up + 0.07 * left - 0.04 * down + 0.85 * pool;
  return [base * 0.98 + glass * GLASS.day[0] + down * 0.07, base + glass * GLASS.day[1] + down * 0.035, base * 1.07 + glass * GLASS.day[2]];
}

/** That room as something to reflect. */
export function ambienceMap(renderer: THREE.WebGLRenderer, night: boolean) {
  const W = 512, H = 256, data = new Float32Array(W * H * 4);
  for (let j = 0, i = 0; j < H; j++) for (let k = 0; k < W; k++, i += 4) {
    // Matches three's equirectUv.
    const a = ((k + 0.5) / W - 0.5) * Math.PI * 2, b = ((j + 0.5) / H - 0.5) * Math.PI, c = Math.cos(b);
    const x = Math.cos(a) * c, y = Math.sin(b), z = Math.sin(a) * c, light = ambience(x, y, z, night);
    // Looking down there is the desk, sunlit on the left and falling into shade.
    const desk = ramp(-y, 0.02, 0.1), near = 0.3 + 0.7 * ramp(-y, 0.05, 0.85) * (0.55 + 0.45 * ramp(-x, -0.6, 0.5));
    const wood = night ? [0.36, 0.29, 0.24] : [1.25, 1.12, 0.96];
    data.set([...light.map((l, n) => l * (1 - desk) + wood[n] * near * desk), 1], i);
  }
  const map = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType);
  map.mapping = THREE.EquirectangularReflectionMapping;
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const pmrem = new THREE.PMREMGenerator(renderer), { texture } = pmrem.fromEquirectangular(map);
  pmrem.dispose();
  map.dispose();
  return texture;
}
