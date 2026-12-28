/**
 * Photographs one shelf cell by following light. Each kind of light is kept apart, so develop.py can mix day, evening and lamp.
 *   node tools/shelves/render.mjs name folder width samples [threads]
 */
import fs from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { scene, R } from './scenes.mjs';
import { visor, VIEW } from './visor.mjs';

const args = isMainThread ? process.argv.slice(2) : workerData;
const [name, dir] = args, W = +args[2], SPP = +args[3], view = VIEW[name], H = Math.round(view ? W / view.aspect : W * R + 2) & ~1;
const LIGHTS = 4; // day, evening, lamp, screens
const CH = LIGHTS * 6 + 3 + 3 + 1; // each light as diffuse and shine, then colour, normal, coverage

if (isMainThread) {
  const threads = +(args[4] ?? 10), all = new Float32Array(W * H * CH), t0 = Date.now();
  let next = 0, busy = threads;
  for (let i = 0; i < threads; i++) {
    const w = new Worker(new URL(import.meta.url), { workerData: args });
    w.on('message', ({ y, rows }) => {
      if (y >= 0) all.set(rows, y * W * CH);
      if (next < H) { w.postMessage(next); next += 4; } else { w.terminate(); if (!--busy) { fs.writeFileSync(`${dir}/${name}.raw`, Buffer.from(all.buffer)); console.log(name, W, H, `${((Date.now() - t0) / 1000).toFixed(0)} s`); } }
    });
    w.on('error', (e) => { throw e; });
  }
} else {
  const parts = view ? visor(name) : scene(name), N = parts.reduce((n, p) => n + p.p.length / 9, 0);
  const P = new Float64Array(N * 9), Q = new Float32Array(N * 9), UV = new Float32Array(N * 6), mat = new Uint16Array(N), mats = [];
  const maps = Object.fromEntries(fs.readdirSync(dir).filter((f) => f.endsWith('.rgb')).map((f) => { const [, n, w, h] = f.match(/^(\w+)-(\d+)x(\d+)/); return [n, { w: +w, h: +h, d: fs.readFileSync(`${dir}/${f}`) }]; }));
  let o = 0;
  for (const p of parts) {
    let m = mats.indexOf(p.material); if (m < 0) m = mats.push(p.material) - 1;
    const n = p.p.length / 9;
    P.set(p.p, o * 9); Q.set(p.n, o * 9); if (p.uv) UV.set(p.uv, o * 6); mat.fill(m, o, o + n); o += n;
  }
  const order = Uint32Array.from({ length: N }, (_, i) => i), mid = new Float64Array(N * 3);
  for (let i = 0; i < N; i++) for (let a = 0; a < 3; a++) mid[i * 3 + a] = (P[i * 9 + a] + P[i * 9 + 3 + a] + P[i * 9 + 6 + a]) / 3;
  const bx = [], nd = [];
  const build = (from, to) => {
    const id = nd.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    nd.push(0, from, to);
    for (let i = from; i < to; i++) for (let v = 0; v < 9; v++) { const a = v % 3, x = P[order[i] * 9 + v]; if (x < lo[a]) lo[a] = x; if (x > hi[a]) hi[a] = x; }
    bx.push(...lo, ...hi);
    if (to - from > 3) {
      const size = hi.map((h, a) => h - lo[a]), a = size.indexOf(Math.max(...size));
      order.subarray(from, to).sort((p, q) => mid[p * 3 + a] - mid[q * 3 + a]);
      // Split where the two halves have the least surface.
      const n = to - from, area = (b) => { const x = b[3] - b[0], y = b[4] - b[1], z = b[5] - b[2]; return x * y + y * z + z * x; }, L = new Float64Array(n);
      const grow = (b, t) => { for (let v = 0; v < 9; v++) { const k = v % 3, x = P[t * 9 + v]; if (x < b[k]) b[k] = x; if (x > b[k + 3]) b[k + 3] = x; } };
      let b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < n; i++) { grow(b, order[from + i]); L[i] = area(b) * (i + 1); }
      b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; let best = 1e99, half = from + (n >> 1);
      for (let i = n - 1; i > 0; i--) { grow(b, order[from + i]); const c = area(b) * (n - i) + L[i - 1]; if (c < best) { best = c; half = from + i; } }
      build(from, half); nd[id * 3] = build(half, to);
    }
    return id;
  };
  build(0, N);
  const B = Float64Array.from(bx), K = Int32Array.from(nd), stack = new Int32Array(256), hit = { t: 0, i: 0, u: 0, v: 0 };
  // Triangles in tree order, as corner and two edges.
  const TR = new Float64Array(N * 9);
  for (let i = 0; i < N; i++) { const s = order[i] * 9, d = i * 9; for (let k = 0; k < 3; k++) { TR[d + k] = P[s + k]; TR[d + 3 + k] = P[s + 3 + k] - P[s + k]; TR[d + 6 + k] = P[s + 6 + k] - P[s + k]; } }
  const enter = (n, ox, oy, oz, ix, iy, iz, far) => {
    const b = n * 6;
    let a0 = (B[b] - ox) * ix, a1 = (B[b + 3] - ox) * ix, lo = a0 < a1 ? a0 : a1, hi = a0 < a1 ? a1 : a0, l, h;
    a0 = (B[b + 1] - oy) * iy; a1 = (B[b + 4] - oy) * iy; l = a0 < a1 ? a0 : a1; h = a0 < a1 ? a1 : a0; if (l > lo) lo = l; if (h < hi) hi = h;
    a0 = (B[b + 2] - oz) * iz; a1 = (B[b + 5] - oz) * iz; l = a0 < a1 ? a0 : a1; h = a0 < a1 ? a1 : a0; if (l > lo) lo = l; if (h < hi) hi = h;
    if (lo < 0) lo = 0;
    return hi < lo || lo > far ? 1e30 : lo;
  };
  const cast = (ox, oy, oz, dx, dy, dz, far, any) => {
    const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
    let top = 0, best = far, which = -1;
    if (enter(0, ox, oy, oz, ix, iy, iz, best) < 1e30) stack[top++] = 0;
    while (top) {
      const n = stack[--top], right = K[n * 3];
      if (right) {
        const a = enter(n + 1, ox, oy, oz, ix, iy, iz, best), b = enter(right, ox, oy, oz, ix, iy, iz, best);
        if (a < b) { if (b < 1e30) stack[top++] = right; if (a < 1e30) stack[top++] = n + 1; } else { if (a < 1e30) stack[top++] = n + 1; if (b < 1e30) stack[top++] = right; }
        continue;
      }
      for (let i = K[n * 3 + 1], e = K[n * 3 + 2]; i < e; i++) {
        const q = i * 9, ex = TR[q + 3], ey = TR[q + 4], ez = TR[q + 5], fx = TR[q + 6], fy = TR[q + 7], fz = TR[q + 8];
        const px = dy * fz - dz * fy, py = dz * fx - dx * fz, pz = dx * fy - dy * fx, det = ex * px + ey * py + ez * pz;
        if (det < 1e-15 && det > -1e-15) continue;
        const inv = 1 / det, sx = ox - TR[q], sy = oy - TR[q + 1], sz = oz - TR[q + 2], u = (sx * px + sy * py + sz * pz) * inv;
        if (u < 0 || u > 1) continue;
        const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, v = (dx * qx + dy * qy + dz * qz) * inv;
        if (v < 0 || u + v > 1) continue;
        const t = (fx * qx + fy * qy + fz * qz) * inv;
        if (t > 1e-5 && t < best) { if (any) return true; best = t; which = order[i]; hit.u = u; hit.v = v; }
      }
    }
    if (any) return false;
    hit.t = best; hit.i = which;
    return which >= 0;
  };

  const { random, sqrt, sin, cos, PI, max, min, abs, floor } = Math, E = 2e-4;
  const linear = Float32Array.from({ length: 256 }, (_, i) => { const x = i / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  const tex = [0, 0, 0];
  const sample = (m, u, v) => {
    const x = (u - floor(u)) * m.w - 0.5, y = (1 - (v - floor(v))) * m.h - 0.5, x0 = floor(x), y0 = floor(y), a = x - x0, b = y - y0;
    const X0 = (x0 + m.w) % m.w, X1 = (x0 + 1) % m.w, Y0 = min(max(y0, 0), m.h - 1), Y1 = min(max(y0 + 1, 0), m.h - 1);
    for (let k = 0; k < 3; k++) tex[k] = (linear[m.d[(Y0 * m.w + X0) * 3 + k]] * (1 - a) + linear[m.d[(Y0 * m.w + X1) * 3 + k]] * a) * (1 - b) + (linear[m.d[(Y1 * m.w + X0) * 3 + k]] * (1 - a) + linear[m.d[(Y1 * m.w + X1) * 3 + k]] * a) * b;
  };

  // The room the shelf hangs in: a tall window to the upper left behind the camera, soft sky, and by night almost nothing.
  const unit = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
  const win = unit(-0.75, 0.62, 0.9), wx = unit(win[2], 0, -win[0]), wy = [win[1] * wx[2] - win[2] * wx[1], win[2] * wx[0] - win[0] * wx[2], win[0] * wx[1] - win[1] * wx[0]];
  const HW = 0.34, HH = 0.5, GLASS = [[11, 11.6, 12.2], [0.42, 0.62, 1.05]], SUN = [4.3, 3.85, 3.15];
  const sky = (dx, dy, dz, l, withWindow) => {
    if (withWindow) {
      const c = dx * win[0] + dy * win[1] + dz * win[2];
      if (c > 0) { const a = (dx * wx[0] + dy * wx[1] + dz * wx[2]) / c, b = (dx * wy[0] + dy * wy[1] + dz * wy[2]) / c; if (abs(a) < HW && abs(b) < HH && abs(a) > 0.02 && abs(b - 0.05) > 0.02) return GLASS[l]; }
    }
    const up = dy * 0.5 + 0.5, side = 0.75 + 0.25 * -dx;
    return l ? [0.1 * side, 0.112 * side, 0.142 * side] : [(0.85 + 0.45 * up) * side, (0.89 + 0.48 * up) * side, (0.95 + 0.55 * up) * side];
  };
  const LAMP = view ? [60, 60, 60] : [150, 92, 44], SCREEN = 1, GLOW = view ? 3 : 2;
  const strips = [];
  for (let i = 0; i < N; i++) if (mats[mat[i]].lamp) {
    const s = i * 9, e = [0, 1, 2].map((k) => P[s + 3 + k] - P[s + k]), f = [0, 1, 2].map((k) => P[s + 6 + k] - P[s + k]);
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n);
    strips.push({ s, e, f, n: n.map((x) => x / l), area: l / 2 });
  }
  const sum = new Float64Array(LIGHTS * 6);
  // Inside the helmet the four lights are: from ahead on the left, ahead on the right, the sky in front, and the instruments.
  const KEYS = [[-0.62, 0.34, -0.72], [0.62, 0.34, -0.72]].map((d) => unit(...d)), SPREAD = 0.3, KEY = 9;
  const key = (l) => { const d = KEYS[l], q = 1 - random() * (1 - Math.cos(SPREAD)), s = sqrt(1 - q * q), a = random() * 2 * PI, x = unit(-d[2], 0, d[0]), y = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]]; return [0, 1, 2].map((k) => d[k] * q + x[k] * cos(a) * s + y[k] * sin(a) * s); };
  const noise = (x, y, z) => { const h = (i, j, k) => { const v = sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - floor(v); }, i = floor(x), j = floor(y), k = floor(z), f = x - i, g = y - j, e = z - k, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), w = e * e * (3 - 2 * e), m = (a, b, t) => a + (b - a) * t;
    return m(m(m(h(i, j, k), h(i + 1, j, k), u), m(h(i, j + 1, k), h(i + 1, j + 1, k), u), v), m(m(h(i, j, k + 1), h(i + 1, j, k + 1), u), m(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), u), v), w); };
  /** Adds light to slot l; `first` says whether it belongs to the first surface's shine (3) or its diffuse colour (0). */
  const put = (l, first, r, g, b, cap) => { const m = max(r, g, b), k = m > cap ? cap / m : 1, o = l * 6 + first; sum[o] += r * k; sum[o + 1] += g * k; sum[o + 2] += b * k; };
  /** The highlight a lamp leaves on the first surface seen, which mirrored rays would nearly always miss. */
  const glint = (l, lx, ly, lz, nx, ny, nz, k, light, { dx, dy, dz, rough, c, scale = 1 }) => {
    k *= scale;
    let hx = lx - dx, hy = ly - dy, hz = lz - dz; const q = 1 / sqrt(hx * hx + hy * hy + hz * hz); hx *= q; hy *= q; hz *= q;
    const nh = nx * hx + ny * hy + nz * hz, nv = max(0.05, -(nx * dx + ny * dy + nz * dz)), nl = max(0.05, nx * lx + ny * ly + nz * lz), a2 = rough ** 4, t = nh * nh * (a2 - 1) + 1, vh = -(dx * hx + dy * hy + dz * hz), g = rough * rough / 2;
    const f = (a2 / (PI * t * t)) / (4 * (nv * (1 - g) + g) * (nl * (1 - g) + g)), F = c ? 1 : 0.04 + 0.96 * (1 - vh) ** 5 * (1 - rough * 0.75);
    put(l, 3, f * F * k * light[0] * (c ? c[0] : 1), f * F * k * light[1] * (c ? c[1] : 1), f * F * k * light[2] * (c ? c[2] : 1), 6);
  };
  const direct = (x, y, z, nx, ny, nz, r, g, b, first, cap, gloss) => {
    if (view) for (let l = 0; l < 2; l++) {
      const d = key(l), c = nx * d[0] + ny * d[1] + nz * d[2];
      if (c > 0 && !cast(x, y, z, d[0], d[1], d[2], 1e6, true)) { const k = KEY * 2 * (1 - cos(SPREAD)) * c; put(l, first, r * k, g * k, b * k, cap); if (gloss) glint(l, d[0], d[1], d[2], nx, ny, nz, k * PI, [1, 1, 1], gloss); }
    }
    if (view) {
      // A little light from the display, bounced back off the face.
      const d = unit(0.45 + (random() - 0.5) * 0.7, 0.7 + (random() - 0.5) * 0.7, 1), c = nx * d[0] + ny * d[1] + nz * d[2];
      if (c > 0 && !cast(x, y, z, d[0], d[1], d[2], 1e6, true)) { const k = 1.1 * c; put(3, first, r * k, g * k, b * k, cap); if (gloss) glint(3, d[0], d[1], d[2], nx, ny, nz, k * PI, [1, 1, 1], gloss); }
    }
    if (!view) direct2(x, y, z, nx, ny, nz, r, g, b, first, cap, gloss);
    lamps(x, y, z, nx, ny, nz, r, g, b, first, cap, gloss);
  };
  const direct2 = (x, y, z, nx, ny, nz, r, g, b, first, cap, gloss) => {
    // Sun, slightly soft.
    { const a = random() * 2 * PI, q = 0.022 * sqrt(random()), u = cos(a) * q, v = sin(a) * q + 0.03, d = unit(win[0] + wx[0] * u + wy[0] * v, win[1] + wx[1] * u + wy[1] * v, win[2] + wx[2] * u + wy[2] * v), c = nx * d[0] + ny * d[1] + nz * d[2];
      if (c > 0 && !cast(x, y, z, d[0], d[1], d[2], 1e6, true)) { put(0, first, r * SUN[0] * c, g * SUN[1] * c, b * SUN[2] * c, cap); if (gloss) glint(0, d[0], d[1], d[2], nx, ny, nz, c * PI, SUN, gloss); } }
    { const u = (random() * 2 - 1) * HW, v = (random() * 2 - 1) * HH, l = sqrt(1 + u * u + v * v), dx = (win[0] + wx[0] * u + wy[0] * v) / l, dy = (win[1] + wx[1] * u + wy[1] * v) / l, dz = (win[2] + wx[2] * u + wy[2] * v) / l, c = nx * dx + ny * dy + nz * dz;
      if (c > 0 && !cast(x, y, z, dx, dy, dz, 1e6, true)) { const k = (c * 4 * HW * HH) / (l * l * l) / PI; for (let i = 0; i < 2; i++) put(i, first, r * GLASS[i][0] * k, g * GLASS[i][1] * k, b * GLASS[i][2] * k, cap); } }
  };
  const lamps = (x, y, z, nx, ny, nz, r, g, b, first, cap, gloss) => {
    { const s = strips[floor(random() * strips.length)]; let u = random(), v = random(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const dx = P[s.s] + s.e[0] * u + s.f[0] * v - x, dy = P[s.s + 1] + s.e[1] * u + s.f[1] * v - y, dz = P[s.s + 2] + s.e[2] * u + s.f[2] * v - z, d2 = dx * dx + dy * dy + dz * dz, d = sqrt(d2);
      const c = (nx * dx + ny * dy + nz * dz) / d, e = abs(dx * s.n[0] + dy * s.n[1] + dz * s.n[2]) / d;
      if (c > 0 && !cast(x, y, z, dx / d, dy / d, dz / d, d * 0.995, true)) { const k = (c * e * s.area * strips.length) / max(d2, 2e-3) / PI; put(GLOW, first, r * LAMP[0] * k, g * LAMP[1] * k, b * LAMP[2] * k, cap * 2); if (gloss) glint(GLOW, dx / d, dy / d, dz / d, nx, ny, nz, k * PI, LAMP, gloss); } }
  };

  const eye = view ? [0, 0, 0] : [0, 0.34, 6.2], info = new Float64Array(7);
  const trace = (sx, sy) => {
    let ox = eye[0], oy = eye[1], oz = eye[2], [dx, dy, dz] = view ? unit(sx * view.half * view.aspect, sy * view.half * view.aspect, -1) : unit(sx - ox, sy - oy, -oz), r = 1, g = 1, b = 1, first = 0, shine = true, gloss0 = false;
    for (let bounce = 0; bounce < 6; bounce++) {
      if (!cast(ox, oy, oz, dx, dy, dz, 1e6, false)) {
        if (!bounce) return;
        if (view) {
          if (dz < 0) { const e = (0.5 + 0.5 * dy) * min(1, -dz * 3); put(2, first, r * e, g * e, b * e, 6); if (shine) for (let l = 0; l < 2; l++) if (dx * KEYS[l][0] + dy * KEYS[l][1] + dz * KEYS[l][2] > cos(SPREAD) && !gloss0) put(l, first, r * KEY, g * KEY, b * KEY, 6); }
          return;
        }
        for (let l = 0; l < 2; l++) { const e = sky(dx, dy, dz, l, shine); put(l, first, r * e[0], g * e[1], b * e[2], 6); }
        return;
      }
      const { t, i, u, v } = hit, w = 1 - u - v, q = i * 9, m = mats[mat[i]];
      const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
      if (!bounce) info[6]++;
      if (m.lamp) { if (!bounce) { put(GLOW, first, r * LAMP[0], g * LAMP[1], b * LAMP[2], 9); if (!bounce) { info[0] += 1; info[1] += 1; info[2] += 1; } } return; }
      let nx = Q[q] * w + Q[q + 3] * u + Q[q + 6] * v, ny = Q[q + 1] * w + Q[q + 4] * u + Q[q + 7] * v, nz = Q[q + 2] * w + Q[q + 5] * u + Q[q + 8] * v, l = sqrt(nx * nx + ny * ny + nz * nz); nx /= l; ny /= l; nz /= l;
      let gx = (P[q + 4] - P[q + 1]) * (P[q + 8] - P[q + 2]) - (P[q + 5] - P[q + 2]) * (P[q + 7] - P[q + 1]), gy = (P[q + 5] - P[q + 2]) * (P[q + 6] - P[q]) - (P[q + 3] - P[q]) * (P[q + 8] - P[q + 2]), gz = (P[q + 3] - P[q]) * (P[q + 7] - P[q + 1]) - (P[q + 4] - P[q + 1]) * (P[q + 6] - P[q]);
      l = sqrt(gx * gx + gy * gy + gz * gz); if (gx * dx + gy * dy + gz * dz > 0) l = -l; gx /= l; gy /= l; gz /= l;
      if (nx * gx + ny * gy + nz * gz < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const h = i * 6, tu = UV[h] * w + UV[h + 2] * u + UV[h + 4] * v, tv = UV[h + 1] * w + UV[h + 3] * u + UV[h + 5] * v;
      let cr, cg, cb, rough = m.rough;
      if (m.map) {
        sample(maps[m.map], tu, tv);
        if (m.glow) {
          put(3, first, r * tex[0] * SCREEN, g * tex[1] * SCREEN, b * tex[2] * SCREEN, 3);
          if (!bounce) { info[0] += 1; info[1] += 1; info[2] += 1; }
          cr = cg = cb = 0.012; if (!bounce) r = g = b = cr;
        } else { cr = tex[0]; cg = tex[1]; cb = tex[2]; if (m.map === 'oak') rough += 0.35 * max(0, 0.42 - cr); if (m.tint) { cr *= m.tint[0]; cg *= m.tint[1]; cb *= m.tint[2]; } }
      } else [cr, cg, cb] = m.colour;
      let metal = m.metal;
      if (m.wear) { const n = noise(x * 38, y * 38, z * 38) * 0.6 + noise(x * 150, y * 150, z * 150) * 0.4; rough = min(0.9, max(0.16, rough + (noise(x * 14, y * 14 + 9, z * 14) - 0.5) * 0.3)); if (n > m.wear) { metal = true; cr = 0.4; cg = 0.38; cb = 0.36; rough = 0.38; } }
      if (m.bump) { const s = maps[m.bump], k = 0.9, e = 0.0022; sample(s, x * k, y * k); const a = tex[0]; sample(s, (x + e) * k, y * k); const c = tex[0]; sample(s, x * k, (y + e) * k); nx -= (c - a) * 0.55; ny -= (tex[0] - a) * 0.55; l = sqrt(nx * nx + ny * ny + nz * nz); nx /= l; ny /= l; nz /= l; }
      if (!bounce && !m.glow) { info[0] += cr; info[1] += cg; info[2] += cb; }
      if (!bounce) { info[3] += nx; info[4] += ny; info[5] += nz; }
      ox = x + gx * E; oy = y + gy * E; oz = z + gz * E;

      const facing = max(0.001, -(dx * nx + dy * ny + dz * nz)), edge = (1 - facing) ** 5 * (1 - rough * 0.75), F = metal ? 1 : 0.04 + 0.96 * edge, pick = metal ? 1 : max(0.12, min(0.8, F * 2));
      if (!bounce && metal) direct(ox, oy, oz, nx, ny, nz, 0, 0, 0, 3, 6, { dx, dy, dz, rough, c: [cr, cg, cb] });
      if (random() < pick) {
        // Shine: mirror the ray about a slightly random facet; rougher surfaces have wilder facets.
        const a2 = rough ** 4, e1 = random(), ct = sqrt((1 - e1) / (1 + (a2 - 1) * e1)), st = sqrt(1 - ct * ct), ph = 2 * PI * random();
        let tx = abs(nx) > 0.8 ? 0 : 1, ty = 1 - tx, d = tx * nx + ty * ny; tx -= d * nx; ty -= d * ny; let tz = -d * nz; l = sqrt(tx * tx + ty * ty + tz * tz); tx /= l; ty /= l; tz /= l;
        const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx, A = cos(ph) * st, C = sin(ph) * st;
        const hx = tx * A + bx * C + nx * ct, hy = ty * A + by * C + ny * ct, hz = tz * A + bz * C + nz * ct, k = 2 * (dx * hx + dy * hy + dz * hz);
        dx -= k * hx; dy -= k * hy; dz -= k * hz;
        if (dx * gx + dy * gy + dz * gz <= 0) return;
        if (!bounce) { first = 3; r = g = b = 1; gloss0 = rough >= 0.13; }
        const s = F / pick; r *= s; g *= s; b *= s;
        if (metal) { r *= cr + (1 - cr) * edge; g *= cg + (1 - cg) * edge; b *= cb + (1 - cb) * edge; }
        shine = true;
      } else {
        const s = (1 - F) / (1 - pick);
        r *= s; g *= s; b *= s;
        if (bounce) { r *= cr; g *= cg; b *= cb; }  // the first surface's colour goes back on after cleaning
        direct(ox, oy, oz, nx, ny, nz, r, g, b, first, bounce ? 5 : 40, bounce || rough < 0.13 ? 0 : { dx, dy, dz, rough, scale: 1 / (1 - pick) });
        const u1 = 2 * PI * random(), u2 = random(), st = sqrt(u2), up = sqrt(1 - u2);
        let tx = abs(nx) > 0.8 ? 0 : 1, ty = 1 - tx, d = tx * nx + ty * ny; tx -= d * nx; ty -= d * ny; let tz = -d * nz; l = sqrt(tx * tx + ty * ty + tz * tz); tx /= l; ty /= l; tz /= l;
        const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx, A = cos(u1) * st, C = sin(u1) * st;
        dx = tx * A + bx * C + nx * up; dy = ty * A + by * C + ny * up; dz = tz * A + bz * C + nz * up;
        if (dx * gx + dy * gy + dz * gz <= 0) return;
        shine = false;
      }
      if (bounce > 1) { const p = min(0.95, max(r, g, b)); if (random() > p) return; r /= p; g /= p; b /= p; }
    }
  };
  parentPort.on('message', (y0) => {
    const n = min(4, H - y0), rows = new Float32Array(n * W * CH);
    for (let y = 0; y < n; y++) for (let x = 0; x < W; x++) {
      sum.fill(0); info.fill(0);
      const side = Math.max(1, floor(sqrt(SPP)));
      for (let s = 0; s < side * side; s++) trace(((x + ((s % side) + random()) / side) / W) * 2 - 1, (0.5 - (y0 + y + (floor(s / side) + random()) / side) / H) * (2 * H / W));
      const o = (y * W + x) * CH, d = side * side;
      for (let k = 0; k < LIGHTS * 6; k++) rows[o + k] = sum[k] / d;
      for (let k = 0; k < 7; k++) rows[o + LIGHTS * 6 + k] = info[k] / d;
    }
    parentPort.postMessage({ y: y0, rows }, [rows.buffer]);
  });
  parentPort.postMessage({ y: -1 });
}
