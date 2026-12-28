import { drawIcons } from './icons';
import { fragment, vertex } from './shader';

const S3 = Math.sqrt(3);
const TILT = 0.62, SHEAR = 0.56; // keep in step with shader.ts
const REST = 0.62; // height of a standing cluster, against 1 under the cursor

interface Cluster { row: number; col: number; rows: number; el: HTMLElement; occupied: boolean }

const mod = (a: number, n: number) => ((a % n) + n) % n;

/**
 * The blue wall. One instanced draw call; panel heights live in a small texture
 * that both moves the panels and casts their shadows. It draws only while
 * something is changing, so a still page costs nothing.
 *
 * Any element with `data-comb="rows"` raises a standing cluster beneath it. The
 * cluster snaps to the lattice, and the element receives --comb-x / --comb-y,
 * the offset from its own top centre to the notch at the top of the cluster.
 */
export class HoneycombSurface {
  private gl: WebGL2RenderingContext;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private radius = 36;
  private lift = 28;
  private cols = 0;
  private rows = 0;
  private cells = new Float32Array(0);
  private speed = new Float32Array(0);
  private rowOf = new Int32Array(0);
  private clusters: Cluster[] = [];
  /** Page rectangles of `data-calm` elements: the wall barely stirs behind text. */
  private quiet: { l: number; t: number; r: number; b: number }[] = [];
  private pointer = { x: 0, y: 0, clientX: 0, clientY: 0, inside: false };
  private cursor = { x: 0, y: 0, presence: 0 };
  private frame = 0;
  private last = 0;
  private backlog = 0;
  private dirty = true;
  /** Pixel ratio ceiling. Steps down if this machine cannot keep up. */
  private sharpness = 2;
  private pace = { frames: 0, time: 0 };
  private calm = matchMedia('(prefers-reduced-motion: reduce)');
  private coarse = matchMedia('(pointer: coarse)');
  private off = new AbortController();
  private sizer: ResizeObserver;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL2 unavailable');
    this.gl = gl;
    this.build();

    const { signal } = this.off, passive = { passive: true, signal } as const;
    const move = (e: PointerEvent) => {
      if (this.calm.matches) return;
      const p = this.pointer;
      if (!p.inside && this.cursor.presence < 0.02) { this.cursor.x = e.clientX; this.cursor.y = e.clientY + scrollY; }
      Object.assign(p, { clientX: e.clientX, clientY: e.clientY, inside: true });
      this.wake();
    };
    const leave = () => { this.pointer.inside = false; this.wake(); };
    addEventListener('pointermove', move, passive);
    addEventListener('pointerdown', move, passive);
    // A finger has no hover: the wall settles when it lifts.
    for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => { if ((e as PointerEvent).pointerType !== 'mouse') leave(); }, passive);
    document.documentElement.addEventListener('pointerleave', leave, passive);
    addEventListener('blur', leave, passive);
    addEventListener('scroll', () => this.wake(), passive);
    this.calm.addEventListener('change', () => { leave(); this.layout(); }, { signal });
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(this.frame); this.frame = 0; }, { signal });
    canvas.addEventListener('webglcontextrestored', () => { this.build(); this.layout(); }, { signal });
    this.sizer = new ResizeObserver(() => this.layout());
    this.sizer.observe(canvas);
    this.sizer.observe(document.body);
    this.layout();
  }

  destroy() {
    this.off.abort();
    this.sizer.disconnect();
    cancelAnimationFrame(this.frame);
  }

  private build() {
    const { gl } = this, program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment(this.coarse.matches ? 9 : 12)]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader');
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    gl.useProgram(program);
    for (const name of ['uCells', 'uGrid', 'uView', 'uScroll', 'uR', 'uLift', 'uFirstRow', 'uCursor', 'uClusters', 'uShade', 'uPixel', 'uIcons']) this.uniforms[name] = gl.getUniformLocation(program, name);

    // Hexagon standing on a point: a fan for the panel, six walls behind it.
    const corner = (i: number) => [Math.sin((i * Math.PI) / 3), -Math.cos((i * Math.PI) / 3)];
    const data: number[] = [];
    for (let i = 0; i < 6; i++) {
      const a = corner(i), b = corner(i + 1), m = [(a[0] + b[0]) / S3, (a[1] + b[1]) / S3];
      data.push(0, 0, 1, 0, 0, 1, ...a, 1, 0, 0, 1, ...b, 1, 0, 0, 1);
      for (const [p, z] of [[a, 1], [a, 0], [b, 1], [b, 1], [a, 0], [b, 0]] as const) data.push(p[0], p[1], z, m[0], m[1], 0);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    for (const i of [0, 1]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
    }
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0.05, 0.07, 0.11, 1);

    const texture = (unit: number, filter: number) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    };
    texture(1, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, drawIcons());
    texture(0, gl.NEAREST);
    gl.uniform1i(this.uniforms.uCells, 0);
    gl.uniform1i(this.uniforms.uIcons, 1);
  }

  /** Measure the page and place the clusters. */
  layout() {
    const { canvas } = this, w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    this.radius = Math.round(Math.min(38, Math.max(25, 17 + w * 0.0145)));
    this.lift = this.radius * 0.8;
    const ratio = Math.min(devicePixelRatio, this.coarse.matches ? 1.5 : 2, this.sharpness);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    const cols = Math.ceil(w / (S3 * this.radius)) + 3;
    let rows = Math.ceil(h / (1.5 * this.radius)) + 6;
    rows += rows % 2; // rows wrap, and odd rows are offset
    if (cols !== this.cols || rows !== this.rows) {
      this.cols = cols;
      this.rows = rows;
      this.cells = new Float32Array(cols * rows * 4);
      this.speed = new Float32Array(cols * rows);
      this.rowOf = new Int32Array(rows).fill(-99999);
    }

    const { radius: r } = this;
    this.clusters = [...document.querySelectorAll<HTMLElement>('[data-comb]')].filter((el) => el.getClientRects().length).slice(0, 6).map((el) => {
      const box = el.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + scrollY;
      // The top row has two cells, so it must be an odd (offset) row.
      const row = 2 * Math.round((y / (1.5 * r) - 1) / 2) + 1, col = Math.round(x / (S3 * r)) - 1;
      const z = this.lift * REST * (1 - TILT * 0.5);
      el.style.setProperty('--comb-x', `${(S3 * r * (col + 1) - x).toFixed(1)}px`);
      el.style.setProperty('--comb-y', `${(1.5 * r * row - 0.5 * r - z * SHEAR - y).toFixed(1)}px`);
      return { row, col, rows: Number(el.dataset.comb), el, occupied: 'occupied' in el.dataset };
    });
    this.quiet = [...document.querySelectorAll('[data-calm]')].map((el) => {
      const b = el.getBoundingClientRect();
      return { l: b.left, r: b.right, t: b.top + scrollY, b: b.bottom + scrollY };
    });
    this.rowOf.fill(-99999);
    this.wake();
  }

  /** Standing height: the 2-3-2-3 column from the moodboard, a little uneven. */
  private rest(row: number, col: number) {
    for (const c of this.clusters) {
      const i = row - c.row, j = col - c.col;
      if (i < 0 || i >= c.rows) continue;
      if (j >= 0 && j < (i % 2 ? 3 : 2)) return REST + (i === 0 ? 0 : 0.09 * Math.sin(i * 2.4 + j * 1.7));
    }
    return 0;
  }

  /** Icons sit beside clusters, on fixed cells, never on their own and never behind words. */
  private icon(row: number, col: number) {
    const { radius: r } = this, x = S3 * r * (col + 0.5 * (row & 1)), y = 1.5 * r * row;
    if (this.quiet.some((q) => x > q.l - r && x < q.r + r && y > q.t - r && y < q.b + r)) return 0;
    for (const c of this.clusters) {
      const i = row - c.row, j = col - c.col;
      if (i === 1 && j === 4) return 1;
      if (i === 5 && j === -2) return 2;
      if (i === 3 && j === 1) return 4;
      if (i === 6 && j === 3) return 3;
    }
    return 0;
  }

  /** 1 in the open, falling to 0.2 over text. */
  private hush(x: number, y: number) {
    let k = 1;
    for (const q of this.quiet) {
      const d = Math.hypot(Math.max(q.l - x, 0, x - q.r), Math.max(q.t - y, 0, y - q.b)) / (this.radius * 4);
      k = Math.min(k, 0.2 + 0.8 * Math.min(1, d) ** 2);
    }
    return k;
  }

  private firstRow() { return Math.floor(scrollY / (1.5 * this.radius)) - 2; }

  private wake() {
    this.dirty = true;
    if (!this.frame) {
      this.last = performance.now();
      this.frame = requestAnimationFrame(this.tick);
    }
  }

  private tick = (now: number) => {
    this.frame = 0;
    const elapsed = now - this.last;
    this.watchPace(elapsed);
    const dt = Math.min(0.05, elapsed / 1000);
    this.last = now;
    this.adoptRows();
    this.backlog += dt;
    let energy = 0;
    while (this.backlog >= 1 / 120) {
      energy = this.step(1 / 120);
      this.backlog -= 1 / 120;
    }
    this.draw();
    const settled = energy < 0.0006 && !this.dirty;
    this.dirty = false;
    if (!settled) this.frame = requestAnimationFrame(this.tick);
  };

  /** Averages 40 busy frames; anything over 100ms is a throttled tab, not a slow one. */
  private watchPace(elapsed: number) {
    const { pace } = this;
    if (elapsed > 100 || elapsed <= 0 || this.sharpness <= 1) return;
    pace.frames++;
    pace.time += elapsed;
    if (pace.frames < 40) return;
    if (pace.time / pace.frames > 24) {
      this.sharpness = Math.max(1, Math.min(this.sharpness, devicePixelRatio) * 0.75);
      this.layout();
    }
    pace.frames = pace.time = 0;
  }

  /** Rows are recycled as the page scrolls; a row entering view starts at rest. */
  private adoptRows() {
    const first = this.firstRow();
    for (let row = first; row < first + this.rows; row++) {
      const slot = mod(row, this.rows);
      if (this.rowOf[slot] === row) continue;
      this.rowOf[slot] = row;
      for (let i = 0; i < this.cols; i++) {
        const k = slot * this.cols + i;
        this.cells[k * 4] = this.rest(row, i - 1);
        this.cells[k * 4 + 1] = this.icon(row, i - 1);
        this.speed[k] = 0;
      }
    }
  }

  /**
   * Each panel is sprung towards the height the cursor asks for and tied to its
   * six neighbours, so a moving cursor drags a swell and not a set of switches.
   */
  private step(dt: number) {
    const { cells, speed, cols, rows, radius: r, pointer: p, cursor: c } = this;
    p.x = p.clientX;
    p.y = p.clientY + scrollY;
    const follow = 1 - Math.exp(-dt * 13);
    c.x += (p.x - c.x) * follow;
    c.y += (p.y - c.y) * follow;
    const wanted = p.inside ? this.hush(c.x, c.y) : 0;
    c.presence += (wanted - c.presence) * (1 - Math.exp(-dt * (p.inside ? 7 : 3.2)));
    let energy = Math.abs(p.x - c.x) * 0.001 + Math.abs(p.y - c.y) * 0.001 + Math.abs(wanted - c.presence) * 0.1;
    const spread = (r * 3.1) ** 2, first = this.firstRow();
    for (let row = first; row < first + rows; row++) {
      const slot = mod(row, rows), odd = mod(row, 2);
      const up = mod(row - 1, rows) * cols, down = mod(row + 1, rows) * cols, y = 1.5 * r * row;
      for (let i = 0; i < cols; i++) {
        const k = slot * cols + i, h = cells[k * 4];
        const dx = S3 * r * (i - 1 + odd / 2) - c.x, dy = y - c.y;
        const push = c.presence * Math.exp(-(dx * dx + dy * dy) / spread);
        const rest = this.rest(row, i - 1);
        if (push < 0.002 && h === rest && speed[k] === 0) continue;
        // A panel with someone sitting on it barely moves.
        const heavy = this.clusters.some((q) => q.occupied && row - q.row < 2 && row >= q.row && rest > 0);
        const target = rest + push * (heavy ? 0.06 : 1 - rest * 0.62);
        const l = Math.max(0, i - 1), g = Math.min(cols - 1, i + 1), a = odd ? i : l, b = odd ? g : i;
        const around = (cells[(slot * cols + l) * 4] + cells[(slot * cols + g) * 4] + cells[(up + a) * 4] + cells[(up + b) * 4] + cells[(down + a) * 4] + cells[(down + b) * 4]) / 6;
        const tie = heavy ? 0 : (around - h) * 26 * push;
        speed[k] += ((target - h) * 120 + tie - speed[k] * 17) * dt;
        const next = h + speed[k] * dt;
        const still = Math.abs(target - next) < 0.0004 && Math.abs(speed[k]) < 0.002;
        cells[k * 4] = still ? target : next;
        if (still) speed[k] = 0;
        energy = Math.max(energy, Math.abs(speed[k]));
      }
    }
    return energy;
  }

  private draw() {
    const { gl, uniforms: u, canvas, radius: r, cursor: c } = this;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, this.cols, this.rows, 0, gl.RGBA, gl.FLOAT, this.cells);
    gl.uniform2i(u.uGrid, this.cols, this.rows);
    gl.uniform2f(u.uView, w, h);
    gl.uniform1f(u.uScroll, scrollY);
    gl.uniform1f(u.uR, r);
    gl.uniform1f(u.uLift, this.lift);
    gl.uniform1i(u.uFirstRow, this.firstRow());
    gl.uniform3f(u.uCursor, c.x, c.y, c.presence);
    gl.uniform1f(u.uPixel, w / canvas.width);
    const list = new Float32Array(24);
    let shade = [0, 0, 0, 0];
    this.clusters.forEach((q, i) => {
      const half = (q.rows - 1) * 0.75 * r, x = S3 * r * (q.col + 1), y = 1.5 * r * q.row;
      list.set([x, y + half, half, 1], i * 4);
      if (q.occupied) shade = [x + r * 0.35, y + r * 0.2, r * 2.6, r * 1.5];
    });
    gl.uniform4fv(u.uClusters, list);
    gl.uniform4f(u.uShade, shade[0], shade[1], shade[2], shade[3]);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 54, this.cols * this.rows);
  }
}
