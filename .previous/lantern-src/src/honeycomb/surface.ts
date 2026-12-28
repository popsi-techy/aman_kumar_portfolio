import { drawIcons } from './icons';
import { fragment, vertex } from './shader';
import { reachAt, span } from './turn';

const S3 = Math.sqrt(3);
/** One box for each line of text, and for each icon button. */
function lines(el: Element) {
  const boxes = [...el.querySelectorAll('button')].map((b) => b.getBoundingClientRect());
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange();
  while (walk.nextNode()) {
    if (!walk.currentNode.nodeValue?.trim()) continue;
    range.selectNodeContents(walk.currentNode);
    boxes.push(...range.getClientRects());
  }
  return boxes.filter((b) => b.width > 1);
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

/**
 * The wall. One instanced draw call; panel heights live in a small texture that
 * moves the panels, casts their shadows and lets light out from under them. It
 * draws only while something is changing, so a still page costs nothing.
 *
 * Nothing stands proud on its own: cells rise under the pointer, and in a ring
 * that carries a change of theme across the page.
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
  /** Page rectangles of each line of text in `data-calm` elements: the wall barely stirs behind words. */
  private quiet: { l: number; t: number; r: number; b: number }[] = [];
  private pointer = { x: 0, y: 0, clientX: 0, clientY: 0, inside: false };
  private cursor = { x: 0, y: 0, presence: 0 };
  private frame = 0;
  private last = 0;
  private backlog = 0;
  private dirty = true;
  private dark = document.documentElement.dataset.theme === 'dark' ? 1 : 0;
  /** A change of theme on its way across the wall. */
  private sweep: { x: number; y: number; reach: number; end: number; from: number; since: number } | null = null;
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
    addEventListener('themechange', (e) => this.turn((e as CustomEvent<{ x: number; y: number }>).detail), { signal });
    addEventListener('scroll', () => this.wake(), passive);
    this.calm.addEventListener('change', () => { leave(); this.layout(); }, { signal });
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(this.frame); this.frame = 0; }, { signal });
    canvas.addEventListener('webglcontextrestored', () => { this.build(); this.layout(); }, { signal });
    this.sizer = new ResizeObserver(() => this.layout());
    this.sizer.observe(canvas);
    this.sizer.observe(document.body);
    this.layout();
    // Lines measure differently once the web fonts arrive.
    document.fonts.ready.then(() => { if (!signal.aborted) this.layout(); });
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
    for (const name of ['uCells', 'uGrid', 'uView', 'uScroll', 'uR', 'uLift', 'uFirstRow', 'uCursor', 'uSweep', 'uTheme', 'uPixel', 'uIcons']) this.uniforms[name] = gl.getUniformLocation(program, name);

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

  private turn({ x, y }: { x: number; y: number }) {
    const from = this.dark;
    this.dark = document.documentElement.dataset.theme === 'dark' ? 1 : 0;
    if (from === this.dark) return;
    this.sweep = this.calm.matches ? null : { x, y: y + scrollY, reach: 0, end: span(x, y), from, since: performance.now() };
    this.wake();
  }

  /** Measure the page. */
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

    this.quiet = [...document.querySelectorAll('[data-calm]')].flatMap(lines).map((b) => ({ l: b.left, r: b.right, t: b.top + scrollY, b: b.bottom + scrollY }));
    this.rowOf.fill(-99999);
    this.wake();
  }

  /** A scatter of marks on fixed cells, one in 19, never behind words. Seen only when the cell lifts. */
  private icon(row: number, col: number) {
    if (mod(row * 7 + col, 19)) return 0;
    const { radius: r } = this, x = S3 * r * (col + 0.5 * mod(row, 2)), y = 1.5 * r * row;
    if (this.quiet.some((q) => x > q.l - r && x < q.r + r && y > q.t - r && y < q.b + r)) return 0;
    return 1 + mod(row * 5 + Math.floor(col / 3), 4);
  }

  /** 1 in the open, falling to 0.2 over text. */
  private hush(x: number, y: number) {
    let k = 1;
    for (const q of this.quiet) {
      const d = Math.hypot(Math.max(q.l - x, 0, x - q.r), Math.max(q.t - y, 0, y - q.b)) / (this.radius * 1.75);
      k = Math.min(k, 0.2 + 0.8 * Math.min(1, Math.max(0, d - 0.3)) ** 2);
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
    if (this.sweep) {
      this.sweep.reach = reachAt((now - this.sweep.since) / 1000, this.sweep.end);
      if (this.sweep.reach >= this.sweep.end) this.sweep = null;
    }
    let energy = 0;
    while (this.backlog >= 1 / 120) {
      energy = this.step(1 / 120);
      this.backlog -= 1 / 120;
    }
    this.draw();
    const settled = energy < 0.0006 && !this.dirty && !this.sweep;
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
        this.cells[k * 4] = this.cells[k * 4 + 2] = 0;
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
    const wanted = p.inside ? 1 : 0;
    c.presence += (wanted - c.presence) * (1 - Math.exp(-dt * (p.inside ? 7 : 3.2)));
    let energy = Math.abs(p.x - c.x) * 0.001 + Math.abs(p.y - c.y) * 0.001 + Math.abs(wanted - c.presence) * 0.1;
    const wave = this.sweep;
    const spread = (r * 2.5) ** 2, first = this.firstRow();
    for (let row = first; row < first + rows; row++) {
      const slot = mod(row, rows), odd = mod(row, 2);
      const up = mod(row - 1, rows) * cols, down = mod(row + 1, rows) * cols, y = 1.5 * r * row;
      for (let i = 0; i < cols; i++) {
        const k = slot * cols + i, h = cells[k * 4];
        const dx = S3 * r * (i - 1 + odd / 2) - c.x, dy = y - c.y;
        let push = c.presence * Math.exp(-(dx * dx + dy * dy) / spread);
        // Judged cell by cell, so light beside a paragraph never spills in behind it.
        if (push > 0.002) push *= this.hush(dx + c.x, y);
        if (wave) push = Math.max(push, 0.5 * Math.exp(-(((Math.hypot(dx + c.x - wave.x, y - wave.y) - wave.reach) / (r * 2)) ** 2)));
        if (push < 0.002) push = 0;
        const heat = cells[k * 4 + 2];
        if (push === 0 && h === 0 && speed[k] === 0 && heat === 0) continue;
        const target = push;
        const l = Math.max(0, i - 1), g = Math.min(cols - 1, i + 1), a = odd ? i : l, b = odd ? g : i;
        const around = (cells[(slot * cols + l) * 4] + cells[(slot * cols + g) * 4] + cells[(up + a) * 4] + cells[(up + b) * 4] + cells[(down + a) * 4] + cells[(down + b) * 4]) / 6;
        const tie = (around - h) * 26 * push;
        speed[k] += ((target - h) * 120 + tie - speed[k] * 17) * dt;
        const next = h + speed[k] * dt;
        const still = Math.abs(target - next) < 0.0004 && Math.abs(speed[k]) < 0.002;
        cells[k * 4] = still ? target : next;
        if (still) speed[k] = 0;
        // Light appears with the lift and leaves slowly, the way hot metal cools.
        const lag = Math.max(0, next) - heat;
        cells[k * 4 + 2] = still && Math.abs(lag) < 0.003 ? Math.max(0, target) : heat + lag * (1 - Math.exp(-dt * (lag > 0 ? 11 : 2.1)));
        if (Math.abs(lag) >= 0.003) energy = Math.max(energy, 0.01);
        energy = Math.max(energy, Math.abs(speed[k]));
      }
    }
    return energy;
  }

  private draw() {
    const { gl, uniforms: u, canvas, radius: r, cursor: c } = this;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(this.dark ? 0.01 : 0.8, this.dark ? 0.01 : 0.84, this.dark ? 0.01 : 0.9, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, this.cols, this.rows, 0, gl.RGBA, gl.FLOAT, this.cells);
    gl.uniform2i(u.uGrid, this.cols, this.rows);
    gl.uniform2f(u.uView, w, h);
    gl.uniform1f(u.uScroll, scrollY);
    gl.uniform1f(u.uR, r);
    gl.uniform1f(u.uLift, this.lift);
    gl.uniform1i(u.uFirstRow, this.firstRow());
    gl.uniform3f(u.uCursor, c.x, c.y, c.presence * this.hush(c.x, c.y));
    gl.uniform1f(u.uPixel, w / canvas.width);
    const { sweep: s, dark } = this;
    gl.uniform4f(u.uSweep, s?.x ?? 0, s?.y ?? 0, s?.reach ?? 1e6, 0);
    gl.uniform2f(u.uTheme, s?.from ?? dark, dark);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 54, this.cols * this.rows);
  }
}
