/**
 * Works out the light in Waggle's room. Rays leave every point of the wall, desk
 * and shelf, bounce up to three times and bring back what they find: the window,
 * the shelf lamps, or another surface with its colour.
 *
 *   node tools/bake.mjs scene.json out-folder [rays]
 *
 * scene.json comes from the running page (see README). Writes raw floats; tools/bake.py turns them into pictures.
 */
import fs from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';

const [scenePath, out, rays = '192'] = isMainThread ? process.argv.slice(2) : workerData.args;
const S = JSON.parse(fs.readFileSync(scenePath, 'utf8'));
const { ambience, GLASS, SHADE, shadeAt } = await import(new URL('../src/muse/ambience.ts', import.meta.url).href);
const T = Float64Array.from(S.triangles), N = T.length / 9, W = S.atlas.width, H = S.atlas.height;

if (isMainThread) {
  const threads = Math.max(2, Math.floor(availableParallelism() / 2)), band = 8, t0 = Date.now();
  const result = { day: new Float32Array(W * H * 4), night: new Float32Array(W * H * 4) };
  let next = 0, busy = threads;
  for (let i = 0; i < threads; i++) {
    const w = new Worker(new URL(import.meta.url), { workerData: { args: [scenePath, out, rays] } });
    const feed = () => (next < H ? w.postMessage(next) : (w.terminate(), --busy || finish()));
    w.on('message', (m) => { if (m.y >= 0) { result.day.set(m.day, m.y * W * 4); result.night.set(m.night, m.y * W * 4); } feedNext(); });
    const feedNext = () => { feed(); next += band; };
    w.on('error', (e) => { throw e; });
  }
  const finish = () => {
    for (const k of ['day', 'night']) fs.writeFileSync(`${out}/light-${k}.raw`, Buffer.from(result[k].buffer));
    console.log(`${N} triangles, ${rays} rays, ${threads} threads, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  };
} else {
  // Bounding volume tree over the triangles.
  const order = Uint32Array.from({ length: N }, (_, i) => i), mid = new Float64Array(N * 3);
  for (let i = 0; i < N; i++) for (let a = 0; a < 3; a++) mid[i * 3 + a] = (T[i * 9 + a] + T[i * 9 + 3 + a] + T[i * 9 + 6 + a]) / 3;
  const box = [], node = [];
  const build = (from, to) => {
    const id = node.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    node.push(0, from, to);
    for (let i = from; i < to; i++) for (let v = 0; v < 9; v++) { const a = v % 3, x = T[order[i] * 9 + v]; if (x < lo[a]) lo[a] = x; if (x > hi[a]) hi[a] = x; }
    box.push(...lo, ...hi);
    if (to - from > 4) {
      const size = hi.map((h, a) => h - lo[a]), a = size.indexOf(Math.max(...size));
      order.subarray(from, to).sort((p, q) => mid[p * 3 + a] - mid[q * 3 + a]);
      const half = (from + to) >> 1;
      build(from, half);
      node[id * 3] = build(half, to);
    }
    return id;
  };
  build(0, N);
  const B = Float64Array.from(box), K = Int32Array.from(node), stack = new Int32Array(64);
  const hit = { t: 0, i: 0 };
  /** Nearest triangle along a ray, or with `any`, whether there is one. */
  const cast = (ox, oy, oz, dx, dy, dz, far, any) => {
    const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
    let top = 0, best = far, which = -1;
    stack[top++] = 0;
    while (top) {
      const n = stack[--top], b = n * 6;
      let t0 = (B[b] - ox) * ix, t1 = (B[b + 3] - ox) * ix, lo = Math.min(t0, t1), hi = Math.max(t0, t1);
      t0 = (B[b + 1] - oy) * iy; t1 = (B[b + 4] - oy) * iy; lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1));
      t0 = (B[b + 2] - oz) * iz; t1 = (B[b + 5] - oz) * iz; lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1));
      if (hi < Math.max(lo, 0) || lo > best) continue;
      const right = K[n * 3];
      if (right) { stack[top++] = right; stack[top++] = n + 1; continue; }
      for (let i = K[n * 3 + 1]; i < K[n * 3 + 2]; i++) {
        const o = order[i] * 9, ax = T[o], ay = T[o + 1], az = T[o + 2], ex = T[o + 3] - ax, ey = T[o + 4] - ay, ez = T[o + 5] - az, fx = T[o + 6] - ax, fy = T[o + 7] - ay, fz = T[o + 8] - az;
        const px = dy * fz - dz * fy, py = dz * fx - dx * fz, pz = dx * fy - dy * fx, det = ex * px + ey * py + ez * pz;
        if (Math.abs(det) < 1e-14) continue;
        const inv = 1 / det, sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * px + sy * py + sz * pz) * inv;
        if (u < 0 || u > 1) continue;
        const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, v = (dx * qx + dy * qy + dz * qz) * inv;
        if (v < 0 || u + v > 1) continue;
        const t = (fx * qx + fy * qy + fz * qz) * inv;
        if (t > 1e-5 && t < best) { best = t; which = order[i]; if (any) return true; }
      }
    }
    if (any) return false;
    hit.t = best;
    hit.i = which;
    return which >= 0;
  };

  // The sun's window, as in shadows.ts.
  const { from, to, half } = S.sun, norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const sz = norm(from.map((x, i) => x - to[i])), sx = norm([sz[2], 0, -sz[0]]), sy = [sz[1] * sx[2] - sz[2] * sx[1], sz[2] * sx[0] - sz[0] * sx[2], sz[0] * sx[1] - sz[1] * sx[0]];
  const pane = (x, y, z) => {
    const q = [x - from[0], y - from[1], z - from[2]], u = q[0] * sx[0] + q[1] * sx[1] + q[2] * sx[2], v = q[0] * sy[0] + q[1] * sy[1] + q[2] * sy[2];
    if (Math.abs(u) > half || Math.abs(v) > half) return false;
    return S.sun.across.some(([a, b]) => u > a && u < b) && S.sun.down.some(([a, b]) => v > a && v < b);
  };
  const { random } = Math, E = 1e-4, colour = [0, 0, 0];
  const lampAim = [];
  let lampTotal = 0;
  for (let i = 0, tries = 0; lampAim.length < 24000; tries++) {
    const y = random() * 2 - 1, a = random() * 6.2831853, s = Math.sqrt(1 - y * y), x = Math.cos(a) * s, z = Math.sin(a) * s, v = shadeAt(x, y, z);
    if (random() < v) { lampAim.push(x, y, z); lampTotal = (++i / (tries + 1)) * 4 * Math.PI; }
  }
  /** Light landing straight from the sun or a lamp at a point, as irradiance, added to `colour` times k. */
  const lit = (x, y, z, nx, ny, nz, night, r, g, b, sunToo) => {
    if (sunToo) {
      const c = nx * sz[0] + ny * sz[1] + nz * sz[2];
      if (c > 0 && pane(x, y, z) && !cast(x + nx * E, y + ny * E, z + nz * E, sz[0], sz[1], sz[2], 20, true)) {
        const s = night ? S.sun.night : S.sun.day;
        colour[0] += r * s[0] * c; colour[1] += g * s[1] * c; colour[2] += b * s[2] * c;
      }
    }
    // The window's sky: aim at a random spot on each pane.
    const sky = night ? GLASS.night : GLASS.day;
    for (const [a0, a1] of GLASS.along) for (const [b0, b1] of GLASS.up) {
      if (!sunToo ? false : random() > .25) continue;
      const u = a0 + (a1 - a0) * random(), v = b0 + (b1 - b0) * random(), d = Math.sqrt(1 + u * u + v * v), dx = -1 / d, dy = v / d, dz = u / d, c = nx * dx + ny * dy + nz * dz;
      if (c <= 0 || cast(x + nx * E, y + ny * E, z + nz * E, dx, dy, dz, 1e6, true)) continue;
      const k = (c * (a1 - a0) * (b1 - b0) * (sunToo ? 4 : 1)) / d ** 3;
      colour[0] += r * sky[0] * k; colour[1] += g * sky[1] * k; colour[2] += b * sky[2] * k;
    }
    if (night && (!sunToo || random() < .5)) {
      // The shaded lamp: aim at one of the spots drawn below, brighter parts more often.
      const n = Math.floor(random() * lampAim.length / 3) * 3, dx = lampAim[n], dy = lampAim[n + 1], dz = lampAim[n + 2], c = nx * dx + ny * dy + nz * dz;
      if (c > 0 && !cast(x + nx * E, y + ny * E, z + nz * E, dx, dy, dz, 1e6, true)) {
        const k = c * lampTotal * (sunToo ? 2 : 1);
        colour[0] += r * SHADE.colour[0] * k; colour[1] += g * SHADE.colour[1] * k; colour[2] += b * SHADE.colour[2] * k;
      }
    }
    if (night) for (const l of S.lamps) {
      const dx = l.at[0] + (random() - .5) * l.w - x, dy = l.at[1] - y, dz = l.at[2] + (random() - .5) * l.d - z, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2);
      const c = (nx * dx + ny * dy + nz * dz) / d, e = -(dx * l.n[0] + dy * l.n[1] + dz * l.n[2]) / d;
      if (c <= 0 || e <= 0 || cast(x + nx * E, y + ny * E, z + nz * E, dx / d, dy / d, dz / d, d * .97, true)) continue;
      const k = (c * e * l.w * l.d) / Math.max(d2, sunToo ? 8e-3 : 6e-4);
      colour[0] += r * l.radiance[0] * k; colour[1] += g * l.radiance[1] * k; colour[2] += b * l.radiance[2] * k;
    }
  };
  const gather = (x, y, z, nx, ny, nz, night, u1, u2) => {
    // Outgoing light is irradiance; the first surface's own colour is applied when drawing.
    lit(x, y, z, nx, ny, nz, night, 1, 1, 1, false);
    let r = Math.PI, g = Math.PI, b = Math.PI;
    for (let bounce = 0; bounce < 3; bounce++) {
      const a = 2 * Math.PI * u1, s = Math.sqrt(u2), up = Math.sqrt(1 - u2);
      let tx = Math.abs(nx) > .8 ? 0 : 1, ty = tx ? 0 : 1, d = tx * nx + ty * ny;
      tx -= d * nx; ty -= d * ny; let tz = -d * nz; const l = Math.hypot(tx, ty, tz); tx /= l; ty /= l; tz /= l;
      const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx, ca = Math.cos(a) * s, sa = Math.sin(a) * s;
      const dx = tx * ca + bx * sa + nx * up, dy = ty * ca + by * sa + ny * up, dz = tz * ca + bz * sa + nz * up;
      if (!cast(x + nx * E, y + ny * E, z + nz * E, dx, dy, dz, 1e6, false)) {
        const e = ambience(dx, dy, dz, night, false);
        colour[0] += r * e[0]; colour[1] += g * e[1]; colour[2] += b * e[2];
        return;
      }
      const { t, i } = hit, o = i * 9, c = S.colours[S.owner[i]];
      x += dx * t; y += dy * t; z += dz * t;
      const ex = T[o + 3] - T[o], ey = T[o + 4] - T[o + 1], ez = T[o + 5] - T[o + 2], fx = T[o + 6] - T[o], fy = T[o + 7] - T[o + 1], fz = T[o + 8] - T[o + 2];
      nx = ey * fz - ez * fy; ny = ez * fx - ex * fz; nz = ex * fy - ey * fx;
      let m = Math.hypot(nx, ny, nz); if (nx * dx + ny * dy + nz * dz > 0) m = -m;
      nx /= m; ny /= m; nz /= m;
      r *= c[0]; g *= c[1]; b *= c[2];
      lit(x, y, z, nx, ny, nz, night, r / Math.PI, g / Math.PI, b / Math.PI, true);
      u1 = random(); u2 = random();
    }
  };

  // Which point of the scene each pixel of the picture shows.
  const place = new Float64Array(W * H * 6), full = new Uint8Array(W * H), C = S.charts;
  for (let t = 0; t < C.length; t += 24) {
    // Three corners of position, normal, uv.
    const p = (c, k) => C[t + c * 8 + k], X = [0, 1, 2].map((c) => p(c, 6) * W - .5), Y = [0, 1, 2].map((c) => p(c, 7) * H - .5);
    const area = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]);
    if (Math.abs(area) < 1e-9) continue;
    for (let y = Math.max(0, Math.ceil(Math.min(...Y) - .01)); y <= Math.min(H - 1, Math.max(...Y) + .01); y++) for (let x = Math.max(0, Math.ceil(Math.min(...X) - .01)); x <= Math.min(W - 1, Math.max(...X) + .01); x++) {
      const w1 = ((x - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (y - Y[0])) / area, w2 = ((X[1] - X[0]) * (y - Y[0]) - (x - X[0]) * (Y[1] - Y[0])) / area, w0 = 1 - w1 - w2;
      if (w0 < -.01 || w1 < -.01 || w2 < -.01) continue;
      for (let k = 0; k < 6; k++) place[(y * W + x) * 6 + k] = w0 * p(0, k) + w1 * p(1, k) + w2 * p(2, k);
      full[y * W + x] = 1;
    }
  }
  const count = Number(rays), side = Math.ceil(Math.sqrt(count));
  parentPort.on('message', (y0) => {
    const rows = Math.min(8, H - y0), sum = { day: new Float32Array(rows * W * 4), night: new Float32Array(rows * W * 4) };
    for (let y = 0; y < rows; y++) for (let x = 0; x < W; x++) {
      const at = (y0 + y) * W + x;
      if (!full[at]) continue;
      let [px, py, pz, nx, ny, nz] = place.subarray(at * 6, at * 6 + 6);
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      for (const k of ['day', 'night']) {
        colour.fill(0);
        for (let i = 0; i < side * side; i++) gather(px, py, pz, nx, ny, nz, k === 'night', ((i % side) + random()) / side, (Math.floor(i / side) + random()) / side);
        sum[k].set([colour[0] / side ** 2, colour[1] / side ** 2, colour[2] / side ** 2, 1], (y * W + x) * 4);
      }
    }
    parentPort.postMessage({ y: y0, ...sum });
  });
  parentPort.postMessage({ y: -1 });
}
