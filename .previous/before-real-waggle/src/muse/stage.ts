import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ambienceMap } from './ambience';
import { evening } from './baked';
import { setFurDetail } from './fur';
import { createRoom, createStudy } from './props';
import type { MuseRig } from './rig';
import { SHADOW, useSoftShadows } from './shadows';

/**
 * One WebGL context for every mascot on the page. Each view is rendered in the
 * shared buffer and copied to its own 2D canvas, so placements stay cheap and
 * the browser's context limit never matters.
 */
export type Framing = 'full' | 'bust' | 'box' | 'desk' | 'edge';

interface View { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; camera: THREE.PerspectiveCamera; set: MuseSet; visible: boolean; framing: Framing; dirty: boolean }

let renderer: THREE.WebGLRenderer | undefined;
let environment: THREE.Texture;
/** What the study reflects, by day and by evening. */
let surroundings: [THREE.Texture, THREE.Texture] | undefined;
const views = new Set<View>();
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
let frame = 0, last = 0;
/**
 * How far to ease off when this machine cannot keep up. 1: thirty frames a second,
 * which a calm scene carries well. 2: also fewer pixels and fur layers.
 */
let economy = 0;
const pace = { frames: 0, time: 0 };

function getRenderer() {
  if (renderer) return renderer;
  renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // once per character per frame, however many views
  useSoftShadows(renderer);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.setScissorTest(true);
  const pmrem = new THREE.PMREMGenerator(renderer);
  environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  return renderer;
}

const tone = new THREE.Color();
/** Strength of the light through the window. tools/bake.mjs bounces the same. */
export const SUN = { day: 5.2, night: 0.5, dayTint: '#ffe2ba', nightTint: '#a9c0f0' };

/** A lit scene holding one character. Several views may look at the same set. */
export class MuseSet {
  readonly scene = new THREE.Scene();
  readonly room = createRoom();
  readonly floor: THREE.Mesh;
  /** Built only for a character that sits at a desk. */
  study?: THREE.Group;
  /** 0 day, 1 evening. Eases towards `evening`. */
  private night = 0;
  private evening = 0;
  private lights: { sky: THREE.HemisphereLight; key: THREE.DirectionalLight; rim: THREE.DirectionalLight; fill: THREE.DirectionalLight };
  constructor(readonly rig: MuseRig) {
    getRenderer();
    const { scene } = this;
    scene.environment = environment;
    scene.environmentIntensity = 0.38;
    // Metal lives on its reflections, so it gets more of the room than fur and paper do.
    rig.object.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (m instanceof THREE.MeshPhysicalMaterial && m.metalness > 0.5) m.envMap = environment;
    });
    const sky = new THREE.HemisphereLight('#eaf3ff', '#8d8a92', 1.0);
    scene.add(rig.object, sky);
    const key = new THREE.DirectionalLight('#fff1de', 2.7);
    key.position.set(-1.7, 4.4, 2.9);
    key.castShadow = true;
    key.shadow.mapSize.set(1536, 1536);
    key.shadow.radius = 9;
    key.shadow.bias = -0.0002;
    key.shadow.normalBias = 0.006;
    Object.assign(key.shadow.camera, { left: -SHADOW.half, right: SHADOW.half, top: SHADOW.half, bottom: -SHADOW.half, near: 1, far: 1 + SHADOW.depth });
    const rim = new THREE.DirectionalLight('#bcdcff', 1.5);
    rim.position.set(2.6, 2.2, -2.8);
    // Light returned by the rest of the room. Only the study needs it: there the key is a window, not a studio lamp.
    const fill = new THREE.DirectionalLight('#e9f0fa', 0);
    fill.position.set(0.8, 2.6, 4);
    scene.add(key, rim, fill);
    this.lights = { sky, key, rim, fill };
    // The shadow fades with distance so it never meets the canvas edge.
    const shade = new THREE.ShadowMaterial({ color: '#0d2138', opacity: 0.3 });
    shade.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec2 vFloor;\nvoid main() { vFloor = position.xy;');
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying vec2 vFloor;\nvoid main() {')
        .replace('#include <tonemapping_fragment>', 'gl_FragColor.a *= 1. - smoothstep(.25, .92, length(vFloor));\n#include <tonemapping_fragment>');
    };
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), shade);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.86;
    floor.receiveShadow = true;
    this.floor = floor;
    this.room.visible = false;
    scene.add(floor, this.room);
  }

  addStudy() {
    this.scene.add(this.study = createStudy());
    // The sun, low in a window on the left. Low enough that shadows land on the wall in view.
    const { key } = this.lights;
    key.position.set(-3.1, 2.75, 3.5);
    key.target.position.set(0, 0.6, 0);
    this.scene.add(key.target);
    key.shadow.radius = -12;
    surroundings ??= [ambienceMap(getRenderer(), false), ambienceMap(getRenderer(), true)];
    this.rig.reflectRoom();
    this.light(this.night);
  }

  /** Lamps on or off. `now` skips the change. */
  setEvening(on: boolean, now = false) {
    this.evening = on ? 1 : 0;
    if (now) this.light(this.evening);
    repaint(this);
  }

  /** Moves the light on by dt; true while it is still changing. */
  dusk(dt: number) {
    if (this.night === this.evening) return false;
    const step = this.evening - this.night;
    this.light(Math.abs(step) < 0.004 ? this.evening : this.night + step * (1 - Math.exp(-dt * 5)));
    return true;
  }

  /** By evening the sun gives way to the shelf lamps behind and the laptop in front. */
  private light(k: number) {
    this.night = k;
    const { sky, key, rim, fill } = this.lights, home = !!this.study, lerp = THREE.MathUtils.lerp;
    if (home) {
      // The room itself is the soft light here, so nothing needs to stand in for it.
      sky.visible = fill.visible = false;
      evening.value = k;
      this.scene.environment = surroundings![k < 0.5 ? 0 : 1];
    }
    sky.intensity = lerp(1, 0.34, k);
    sky.color.set('#eaf3ff').lerp(tone.set('#93a9d6'), k);
    key.intensity = home ? lerp(SUN.day, SUN.night, k) : lerp(2.7, 0.62, k);
    // Sun by day and moon by night, through the same window.
    key.color.set(home ? SUN.dayTint : '#fff1de').lerp(tone.set(home ? SUN.nightTint : '#ffd9a0'), k);
    fill.intensity = home ? lerp(0.5, 0.36, k) : 0;
    fill.color.set('#e9f0fa').lerp(tone.set('#ffd9a0'), k);
    rim.intensity = home ? lerp(0.35, 1.5, k) : lerp(1.5, 2.6, k);
    rim.color.set('#bcdcff').lerp(tone.set('#ffbf52'), k);
    this.scene.environmentIntensity = home ? (k < 0.5 ? lerp(1, 0.35, k * 2) : lerp(1.6, 1, k * 2 - 1)) : lerp(0.38, 0.1, k);
    this.rig.evening(k);
    this.study?.userData.evening(k);
  }
}

/** World units each framing must contain. */
const framings: Record<Framing, { height: number; centre: number; width: number }> = {
  full: { height: 2.95, centre: 0.5, width: 2.15 },
  bust: { height: 2.3, centre: 0.78, width: 2.3 },
  box: { height: 2.2, centre: 0.7, width: 2 },
  desk: { height: 2.16, centre: 0.77, width: 2.3 },
  edge: { height: 2.35, centre: 0.68, width: 2 },
};

function frameCamera(view: View, aspect: number) {
  const { camera, framing } = view;
  camera.aspect = aspect;
  const { height, width, ...f } = framings[framing];
  const need = Math.max(height, width / aspect);
  // An edge view keeps the seat line at the same fraction of the canvas at any shape.
  const centre = framing === 'edge' ? need * 0.27 : f.centre;
  const distance = need / 2 / Math.tan((camera.fov * Math.PI) / 360);
  // Higher at the desk, to see what lies on it.
  camera.position.set(0, centre + distance * (framing === 'desk' ? 0.23 : 0.17), distance);
  camera.lookAt(0, centre, 0);
  camera.updateProjectionMatrix();
}

function draw(view: View, castShadows: boolean) {
  const gl = getRenderer(), { canvas } = view;
  const ratio = economy > 1 ? 1 : Math.min(Math.max(window.devicePixelRatio, view.framing === 'bust' ? 2 : view.framing === 'desk' ? 1.25 : 1.5), 2);
  const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
  if (!w || !h) return;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; frameCamera(view, w / h); }
  const size = gl.getSize(new THREE.Vector2());
  if (size.x < w || size.y < h) gl.setSize(Math.max(size.x, w), Math.max(size.y, h), false);
  gl.shadowMap.needsUpdate = castShadows;
  gl.setViewport(0, 0, w, h);
  gl.setScissor(0, 0, w, h);
  setFurDetail(view.set.rig.object, economy < 2 && canvas.clientHeight > 200);
  view.set.room.visible = view.framing === 'box';
  if (view.framing === 'desk' && !view.set.study) view.set.addStudy();
  if (view.set.study) view.set.study.visible = view.framing === 'desk';
  view.set.floor.visible = view.framing === 'full';
  // Film-like roll-off for the room: bright things keep their colour and shading.
  gl.toneMapping = view.framing === 'desk' ? look.curve : THREE.NeutralToneMapping;
  gl.toneMappingExposure = view.framing === 'desk' ? THREE.MathUtils.lerp(look.exposure.day, look.exposure.night, evening.value) : 1;
  gl.setClearAlpha(view.framing === 'desk' ? 1 : 0);
  gl.render(view.set.scene, view.camera);
  view.ctx.clearRect(0, 0, w, h);
  view.ctx.drawImage(gl.domElement, 0, gl.domElement.height - h, w, h, 0, 0, w, h);
  if (view.framing === 'desk') develop(view.ctx, w, h);
}

/** Tone curve and exposure for the room. */
export const look = { curve: THREE.NeutralToneMapping as THREE.ToneMapping, exposure: { day: 0.71, night: 1.15 } };

let corners: { w: number; h: number; fill: CanvasGradient } | undefined;
/** What a lens adds: corners that fall away a little. */
function develop(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  if (corners?.w !== w || corners.h !== h) {
    const fill = ctx.createRadialGradient(w / 2, h * 0.48, h * 0.45, w / 2, h * 0.48, Math.hypot(w, h) * 0.56);
    fill.addColorStop(0, '#ffffff');
    fill.addColorStop(1, '#b9b6b4');
    corners = { w, h, fill };
  }
  ctx.fillStyle = corners.fill;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function tick(now: number) {
  frame = requestAnimationFrame(tick);
  // Fast screens gain nothing from more than 60 to 90 frames a second here.
  if (now - last < (economy ? 30 : 10.5)) return;
  const elapsed = now - last, dt = Math.min(elapsed / 1000, 0.1);
  last = now;
  const moved = new Set<MuseSet>();
  for (const view of views) {
    if (!view.visible) continue;
    if (view.set.dusk(calm.matches ? 9 : dt)) view.dirty = true;
    if ((calm.matches || view.set.rig.frozen) && !view.dirty) continue;
    const first = !moved.has(view.set);
    if (first) {
      if (!calm.matches) view.set.rig.update(dt);
      moved.add(view.set);
    }
    draw(view, first);
    view.dirty = false;
  }
  // Over 100ms means a background tab, not a slow machine.
  if (moved.size && economy < 2 && elapsed < 100) {
    pace.time += elapsed;
    if (++pace.frames === 60) {
      if (pace.time / 60 > (economy ? 48 : 30)) economy++;
      pace.frames = pace.time = 0;
    }
  }
}

/** Redraw as is. Needed after a seek when motion is reduced. */
export function repaint(set: MuseSet) {
  for (const v of views) if (v.set === set) v.dirty = true;
}

/** Ask for a repaint when motion is reduced and nothing is ticking. */
export function invalidate(set: MuseSet) {
  if (calm.matches) set.rig.settle();
  repaint(set);
}

export function mount(canvas: HTMLCanvasElement, set: MuseSet, framing: Framing) {
  const view: View = { canvas, ctx: canvas.getContext('2d')!, camera: new THREE.PerspectiveCamera(22, 1, 0.1, 50), set, visible: true, framing, dirty: true };
  views.add(view);
  const seen = new IntersectionObserver(([e]) => { view.visible = e.isIntersecting; view.dirty = true; });
  const sized = new ResizeObserver(() => { view.dirty = true; });
  seen.observe(canvas);
  sized.observe(canvas);
  if (views.size === 1) { last = performance.now(); frame = requestAnimationFrame(tick); }
  return () => {
    seen.disconnect();
    sized.disconnect();
    views.delete(view);
    if (!views.size) cancelAnimationFrame(frame);
  };
}
