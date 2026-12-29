import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { AIR, air, CLOUDS, createEmbers, createSky, createSmoke, createWisps, DRIFT, SEA, SUN } from './air';
import { automobile } from './automobile';
import { createCity, createRoad } from './city';
import { createLens } from './lens';
import { armour, car, machine, skeleton } from './machine';
import { CAMPUS, createCampus, createOffice, createRotors, floorAt, onCampus } from './places';
import { plan, type Stop } from '../sides';
import wideLight from '../assets/visor-wide-light.webp';
import wideTint from '../assets/visor-wide-tint.webp';
import wideMask from '../assets/visor-wide-mask.webp';
import tallLight from '../assets/visor-tall-light.webp';
import tallTint from '../assets/visor-tall-tint.webp';
import tallMask from '../assets/visor-tall-mask.webp';
import dirtPicture from '../assets/dirt.webp';

const V = THREE.Vector3, { min, max, abs, exp, PI } = Math;
const clamp = (x: number) => min(1, max(0, x)), ease = (x: number) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };

export type { Stop };
export interface World { go(u: number): void; point(x: number, y: number): void; open(on: boolean): void; run(on: boolean): void; draw(): void; dispose(): void; still(u: number, bare?: boolean): void }

const SCREEN = { w: 7.2, h: 4.5 }, FRONT = 12.6;
/** The flight, along -z: height of the screens, where the first one is, and how far apart things stand. */
const HIGH = 118, FIRST = 268, APART = 46, BLOCK = 62;

export async function createWorld(canvas: HTMLCanvasElement, stops: Stop[], calm: boolean, progress: (k: number) => void = () => {}): Promise<World> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
  renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;
  const loader = new THREE.TextureLoader(), load = async (src: string, srgb = false) => { const t = await loader.loadAsync(src); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const tall = canvas.clientWidth < canvas.clientHeight * 0.95;
  const [light, tint, mask, dirt, ...pictures] = await Promise.all([load(tall ? tallLight : wideLight), load(tall ? tallTint : wideTint), load(tall ? tallMask : wideMask), load(dirtPicture), ...stops.map((s) => (s.kind === 'screen' && s.image ? load(s.image, true) : null))]);
  for (const t of [light, tint, mask]) { t!.generateMipmaps = false; t!.minFilter = THREE.LinearFilter; }
  progress(0.35);

  const scene = new THREE.Scene(), { dome, environment } = createSky(renderer), layout = plan(stops), offices = layout.offices.map((o, i) => createOffice(o.company, o.rooms, o.side, -16 - i * BLOCK, pictures.filter((p) => p), i + 1)),
    far = -16 - max(0, offices.length - 1) * BLOCK, bridge = far - 31, campusAt = far - 137, { road, uniforms: mirror } = createRoad({ ...CAMPUS, z: campusAt }), embers = createEmbers(1500);
  scene.environment = environment; scene.environmentIntensity = 0.9;
  const smoke = createSmoke([[-95, 10, campusAt - 115, 150, 190], [130, 0, campusAt - 165, 170, 210], [-170, 0, campusAt - 210, 60, 80]]);
  const grounds = { side: -1, from: campusAt + CAMPUS.from, to: campusAt + CAMPUS.to };
  const city = createCity({ plots: [...layout.offices.map((o, i) => ({ side: o.side, from: -16 - i * BLOCK + 13.4, to: -16 - i * BLOCK - 13.4 })), grounds], towers: offices.map((o) => o.tower), bridge, campus: campusAt, grounds });
  const study = stops.find((q) => q.kind === 'campus'), campus = study?.kind === 'campus' ? createCampus(study.name, campusAt) : null;
  // Down here only from the street; none of it can be seen through the cloud.
  const street = new THREE.Group(); street.add(road, city.near, ...offices.map((o) => o.group)); if (campus) street.add(campus.group);
  const tufts = (() => { let a = 41; const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; return createWisps([...Array.from({ length: 30 }, (): [number, number, number, number] => { const s = r() < 0.5 ? -1 : 1; return [s * (11 + r() * 46), HIGH - 26 + r() * 24, 330 - r() * 250, 14 + r() * 26]; }), ...Array.from({ length: 12 }, (): [number, number, number, number] => [(r() - 0.5) * 40, 48 + r() * 48, 128 - r() * 72, 22 + r() * 22]), ...Array.from({ length: 9 }, (): [number, number, number, number] => [(r() - 0.5) * 70, 58 + r() * 34, campusAt - 20 - r() * 80, 20 + r() * 24])]); })();
  scene.add(dome, city.group, street, smoke.group, tufts.mesh);
  progress(0.55);
  // The sun, and a cool light from behind so the near sides never go black.
  const sun = new THREE.DirectionalLight('#ffa65e', 6.5), back = new THREE.DirectionalLight('#b4c2c9', 1.5);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; sun.shadow.radius = 3;
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -16, near: 1, far: 190 });
  back.position.set(-6, 9, 14); scene.add(sun, sun.target, back, back.target);

  // Under a parked car no light gets in: without this dark patch it would seem to float.
  const under = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d')!; g.filter = 'blur(7px)'; g.fillRect(20, 15, 88, 34); return new THREE.CanvasTexture(c); })();
  const patch = (opacity = 0.93) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(6.1, 3).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: under, color: '#000', transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.y = 0.012; m.renderOrder = 1; return m; };
  // Cars left where they stopped.
  const parked: THREE.Group[] = [], parts = car(), wrecks: [x: number, z: number, turn: number, paint: string, age: number, lit?: boolean, tip?: number][] = [[-7.4, 14, 1.45, '#7d868c', 0.7], [6.6, -16, 1.72, '#6d1a13', 0.45, true], [-7.4, -50, -1.2, '#a3a5a3', 0.8], [-7.6, bridge + 34, 1.4, '#b87413', 0.5, true], [-6.4, bridge - 9, 2.3, '#22405c', 0.7], [6.8, bridge - 29, 1.2, '#50575b', 0.9]];
  for (const [i, [x, z, turn, paint, age, lit = false, tip = 0]] of wrecks.entries()) { const m = automobile({ paint, age, lit, seed: i + 1 }); m.position.set(x, 0, z); m.rotation.set(tip, turn, 0); const dark = patch(); dark.position.x = x; dark.position.z = z; dark.rotation.y = turn; const both = new THREE.Group(); both.add(m, dark); both.userData.z = z; parked.push(both); street.add(both); }

  const border: [number, number][] = [[-SCREEN.w / 2, SCREEN.h / 2], [SCREEN.w / 2, SCREEN.h / 2], [SCREEN.w / 2, -SCREEN.h / 2], [-SCREEN.w / 2, -SCREEN.h / 2]];
  // The plates start as a loose column far below, inside the cloud, and shoot up out of it.
  const swarm = parts.map((p, i) => { const a = i * 2.4, q = 3 + ((i * 7) % 23) * 0.5; return { ...p, at: new V(Math.cos(a) * q, -52 - ((i * 13) % 31), Math.sin(a) * q - 14) }; });
  const made = stops.map((stop, i) => {
    const side = layout.sides[i], group = new THREE.Group(), centre = new V(); if (stop.kind !== 'screen') { const [o, n] = layout.floor[i]; return { stop, side, group, centre, on: { value: 0 }, sky: false, build(t: number) { if (o >= 0) offices[o].build(n, t); this.on.value = clamp((t - 0.5) / 0.4); }, cast() {}, place: o >= 0 ? new V(side * 17, floorAt(layout.offices[o].rooms[n].floor), -16 - o * BLOCK) : campus ? campus.porch.clone() : new V(0, 60, campusAt) }; }
    const x = side * 3.4, z = FIRST - i * APART; group.position.set(x, HIGH, z); group.rotation.y = -side * 0.2;
    const m = machine(swarm, armour(border, swarm, centre, null, 1), stop, 7 + i); group.add(m.mesh); const bones = skeleton(border, centre, null, 1), fans = createRotors(SCREEN.w, SCREEN.h); group.add(bones.group, fans.group);
    const uniforms = { uMap: { value: pictures[i] ?? null }, uOn: { value: 0 }, uTime: { value: 0 }, uEnv: { value: null }, uAir: AIR };
    if (stop.image) {
      const plane = new THREE.PlaneGeometry(SCREEN.w, SCREEN.h);
      const face = air(new THREE.MeshStandardMaterial({ color: '#050506', roughness: 0.1, side: THREE.DoubleSide }), 'face', (s) => {
        Object.assign(s.uniforms, { uMap: uniforms.uMap, uOn: uniforms.uOn, uTime: uniforms.uTime });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPic;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPic = uv;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uMap; uniform float uOn, uTime; varying vec2 vPic;')
          .replace('#include <color_fragment>', `#include <color_fragment>
            vec4 pic = texture2D(uMap, vPic); vec2 cell2 = floor(vPic * vec2(16., 10.)); vec2 in2 = fract(vPic * vec2(16., 10.));
            // Tiles switch on in turn, flaring as each one starts.
            float when = h21(cell2) * .55 + length(vPic - .5) * .45, on = smoothstep(when, when + .08, uOn * 1.15), start = on * (1. - smoothstep(when + .08, when + .3, uOn * 1.15));
            float seam = 1. - .5 * (1. - smoothstep(.0, .02, min(min(in2.x, in2.y), min(1. - in2.x, 1. - in2.y)))) * (1. - smoothstep(.85, 1., uOn));
`)
          .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += pic.rgb * on * seam * .5 + vec3(1., .72, .35) * start * .5;`);
      });
      const screen = new THREE.Mesh(plane, face); screen.position.copy(centre).setZ(0.03); group.add(screen); bones.group.userData.screen = screen;
      { const rear = new THREE.Mesh(new RoundedBoxGeometry(SCREEN.w, SCREEN.h, 0.12, 2, 0.03), air(new THREE.MeshStandardMaterial({ color: '#15171a', metalness: 0.6, roughness: 0.4 }))); rear.position.copy(centre).setZ(-0.06); rear.castShadow = true; group.add(rear); bones.group.userData.rear = rear; }
    }
    scene.add(group);
    return { stop, side, group, centre, on: uniforms.uOn, sky: true, build(t: number, time: number) {
      m.uniforms.uBuild.value = clamp(t / 0.86); m.mesh.visible = t > 0.01; bones.build(t); fans.spin(t, time);
      // It hangs in the air, so it is never quite still.
      group.position.y = HIGH + Math.sin(time * 0.8 + i * 2) * 0.09; group.rotation.z = Math.sin(time * 0.6 + i) * 0.006; uniforms.uOn.value = clamp((t - 0.62) / 0.38); uniforms.uTime.value = time;
      const front = bones.group.userData.screen as THREE.Mesh | undefined; if (front) front.visible = t > 0.6;
      const rear = bones.group.userData.rear as THREE.Mesh | undefined; if (rear) { const k = ease((t - 0.46) / 0.16); rear.scale.set(0.98, max(0.001, k), 1); rear.visible = k > 0.01; }
    }, cast(on: boolean) { m.mesh.castShadow = on; }, place: new V(x, HIGH, z) };
  });
  // A screen lights the wet road and the armour round it.
  const spill = new THREE.PointLight('#cfe0ff', 0, 16, 1.6); scene.add(spill);
  progress(0.75);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.15, 1100), below = new THREE.PerspectiveCamera(), lens = createLens(renderer, { light: light!, tint: tint!, mask: mask! }, dirt!);
  let mirrorMap = new THREE.WebGLRenderTarget(1, 1), size = { w: 0, h: 0 }, portrait = tall, tier = 0;
  const tiers = [{ ratio: 1.5, samples: 4, mirror: 0.5 }, { ratio: 1.15, samples: 4, mirror: 0.4 }, { ratio: 0.9, samples: 2, mirror: 0.3 }, { ratio: 0.7, samples: 0, mirror: 0.22 }];
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    const q = tiers[tier], ratio = min(devicePixelRatio, q.ratio); size = { w, h };
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); const W = Math.floor(w * ratio), H = Math.floor(h * ratio);
    lens.resize(W, H, q.samples); mirrorMap.dispose();
    mirrorMap = new THREE.WebGLRenderTarget(Math.ceil(W * q.mirror), Math.ceil(H * q.mirror), { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    mirror.uMirror.value = mirrorMap.texture; portrait = w < h * 0.95; camera.aspect = w / h; camera.updateProjectionMatrix();
    embers.uniforms.uScale.value = H;
  }

  /** Where the eye stands and looks for each stop. The subject keeps to one side and leaves the other for words. */
  interface View { eye: InstanceType<typeof V>; at: InstanceType<typeof V>; side: number; words: number; middle: number; edge: number; back: number; off: number }
  const views = made.map(({ place, side, stop }): View => {
    if (stop.kind === 'screen') return { eye: new V(place.x * 0.12 - side * 2.1, place.y - 1.8, place.z + FRONT), at: place.clone(), side, words: side, middle: 0, edge: 0.55, back: 2.6, off: 0.25 };
    if (stop.kind === 'office') return { eye: new V(side * 5.2, place.y + 0.5, place.z + 12), at: place.clone().add(new V(0, -0.1, 0)), side, words: side, middle: 0, edge: 0.55, back: 5, off: 0.21 };
    if (stop.kind === 'campus') return { eye: onCampus(0, 4.4, 55, campusAt), at: onCampus(0, 13.5, 0, campusAt), side, words: side, middle: 0, edge: 0.55, back: 10, off: 0.2 };
    const eye = new V(12, HIGH - 16, campusAt - 46); return { eye, at: eye.clone().addScaledVector(SUN, 200).add(new V(0, -47, 0)), side: 0, words: 0, middle: 1, edge: 0.6, back: 0, off: 0 };
  });
  const start: View = { eye: new V(0, HIGH + 1.5, FIRST + 58), at: new V(-20, HIGH - 8, FIRST - 40), side: 0, words: 1, middle: 0, edge: 0.6, back: 0, off: 0 };
  const all = [start, ...views], look = new V(), eye = new V(), aim = new V(), right = new V(), mid = new V();
  let target = 0, u = 0, time = 0, last = 0, frame = 0, running = false, lids = 0, lidsTo = 0, px = 0, py = 0, mx = 0, my = 0, bare = false, lean = 0;
  const slow = { n: 0, t: 0 }, turnIn = onCampus(0, 0, 79, campusAt);

  const smoothly = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, S = new V();
  /** Which way a view faces: 0 is down the road, minus is left. */
  const facing = (v: View) => { S.copy(v.at).sub(v.eye); return { turn: Math.atan2(S.x, -S.z), tilt: Math.atan2(S.y, Math.hypot(S.x, S.z)) }; };
  function pose(s: number, dt: number) {
    const i = min(all.length - 2, max(0, Math.floor(s))), f = clamp(s - i), out = made[i]?.stop.kind === 'campus', a = all[i], b = all[i + 1], climb = b.eye.y - a.eye.y > 40, k = climb ? smoothly(0.06, 0.98, f) : out ? ease((f - 0.08) / 0.84) : ease((f - 0.12) / 0.76); let leave = 1 - k, meet = k;
    const drop = a.eye.y - b.eye.y, dive = drop > 40, bow = Math.sin(k * PI);
    eye.lerpVectors(a.eye, b.eye, k); aim.lerpVectors(a.at, b.at, ease(k * 1.25 - 0.1));
    if (dive) { // Over the edge, nose down through the cloud, and level out between the walls.
      const on = ease((f - 0.1) / 0.78), pass = smoothly(0.1, 0.25, f); eye.y = a.eye.y - drop * ease((f - 0.17) / 0.7); eye.z = a.eye.z + (b.eye.z - a.eye.z) * on;
      eye.x = a.eye.x * (1 - on) + b.eye.x * ease(on * 1.6 - 0.6) - a.side * 4.2 * pass * (1 - smoothly(0.32, 0.6, f)); // out past the screen first
      mid.set(eye.x * 0.4, eye.y - 24 * bow - 4, eye.z - 42); aim.lerp(mid, pass * (1 - smoothly(0.7, 0.93, f)));
    } else if (climb) { // a slow rise and a slow turn to the sun, together: this leg also gets more scrolling (`.far` in immersive.css)
      eye.y = a.eye.y - drop * smoothly(0.1, 1, f); const from = facing(a), to = facing(b); meet = smoothly(0.06, 0.9, f); leave = 1 - meet; const turn = from.turn * leave + to.turn * meet, tilt = from.tilt * leave + to.tilt * meet + 0.12 * bow;
      aim.set(Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), -Math.cos(turn) * Math.cos(tilt)).multiplyScalar(40).add(eye); }
    else { eye.x += bow * (b.side - a.side) * -0.9; eye.y += bow * 0.7;
      if (out) { // down first, to pass under the bridge, then along the street to the gate, and a full left turn through it
        eye.y = a.eye.y + (b.eye.y - a.eye.y) * ease(k * 2.6); const q = k * (0.3 + 0.7 * k), m = 1 - q, p = 5 * q * m, all = m * m + p + q * q; eye.x = (a.eye.x * m * m + turnIn.x * p + b.eye.x * q * q) / all; eye.z = (a.eye.z * m * m + turnIn.z * p + b.eye.z * q * q) / all; }
      // Along the street the eye is steered by direction, not by what it looks at: it would swing round backwards on passing that.
      if (a.eye.z - b.eye.z > 30 && a.eye.y < 40) { const from = facing(a), to = facing(b); leave = 1 - smoothly(0, 0.3, k); meet = out ? smoothly(0.44, 0.92, k) : smoothly(0.5, 0.97, k); const turn = from.turn * leave + to.turn * meet, tilt = from.tilt * leave + to.tilt * meet + 0.03 * (1 - leave) * (1 - meet);
        aim.set(Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), -Math.cos(turn) * Math.cos(tilt)).multiplyScalar(40).add(eye); } }
    look.copy(aim).sub(eye);
    if (portrait) { const room = a.back + (b.back - a.back) * k; eye.addScaledVector(look, -room / max(1, look.length())); eye.y = max(eye.y, 1.7); } // a wide thing needs more room on a tall screen
    look.copy(aim).sub(eye);
    const off = (v: View) => (portrait ? 0 : v.side * v.off), shift = off(a) * leave + off(b) * meet, far = look.length();
    right.set(-look.z, 0, look.x).normalize();
    // Turn past the subject, so it sits off centre; on a phone it sits high instead.
    aim.addScaledVector(right, -shift * far); if (portrait) aim.y -= far * 0.2 * (b.middle ? 1 - 0.7 * k : 1);
    if (!calm) { eye.x += Math.sin(time * 0.43) * 0.05; eye.y += Math.sin(time * 0.71) * 0.035; mx += (px - mx) * (1 - exp(-dt * 3)); my += (py - my) * (1 - exp(-dt * 3)); aim.addScaledVector(right, mx * far * 0.055); aim.y -= my * far * 0.035; eye.x += mx * 0.22; }
    camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(aim); if (!calm) camera.rotateZ(bow * (b.side - a.side) * (a.eye.y > 60 ? 0.05 : 0.018)); camera.fov = (portrait ? 68 : 50) + (dive ? 13 * bow : climb ? 5 * bow : 0); camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    lens.uniforms.uSide.value = a.words + (b.words - a.words) * k; lens.uniforms.uMiddle.value = a.middle + (b.middle - a.middle) * ease(k * 2 - 1); lens.uniforms.uEdge.value = a.edge + (b.edge - a.edge) * k; lean += (((mx * 0.02 + (b.side - a.side) * Math.sin(k * PI) * 0.012)) - lean) * (1 - exp(-dt * 4)); lens.uniforms.uShift.value.set(lean, my * 0.012);
  }

  const n = new V(), bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  // Nothing behind you is drawn, and nothing lost in the haze.
  const close = (z: number) => z < camera.position.z + 4 && z > camera.position.z - 165;
  const dusk = new THREE.Color('#e8b48c');
  let shaded = NaN, turn = 0;
  function render(dt: number) {
    if (canvas.clientWidth !== size.w || canvas.clientHeight !== size.h) resize();
    renderer.info.reset(); pose(u, dt);
    made.forEach((m, i) => { const t = calm ? (u > i + 0.3 ? 1 : 0) : clamp((u - i - 0.18) / 0.66); m.build(t, time); m.group.visible = close(m.place.z); m.cast(m.place.z > camera.position.z - 75); });
    // Above the cloud, below it, and the change between.
    const up = camera.position.y; SEA.value = smoothly(26, 58, up); DRIFT.value = time; const low = up < CLOUDS + 26; street.visible = city.near.visible = low; tufts.mesh.visible = up > 24; smoke.group.visible = low || up > 60;
    offices.forEach((o, i) => { o.group.visible = close(-16 - i * BLOCK - 14); }); if (campus) campus.group.visible = camera.position.z > campusAt - 70;
    for (const p of parked) { p.visible = close(p.userData.z); p.children[0].children[0].castShadow = p.children[0].children[1].castShadow = p.userData.z > camera.position.z - 75; }
    const near = min(made.length - 1, max(0, Math.round(u) - 1)), lit = made[near], kind = lit.stop.kind; spill.position.copy(lit.place); spill.color.set(kind === 'screen' ? '#cfe0ff' : '#ffb469'); spill.distance = kind === 'campus' ? 34 : 16;
    if (kind === 'screen') spill.position.add(n.set(0, -3, 1.6)); else if (kind === 'office') spill.position.x -= lit.side * 1.6; spill.intensity = lit.on.value * (kind === 'screen' ? 20 : kind === 'office' ? 26 : kind === 'campus' ? 420 : 0);
    embers.uniforms.uTime.value = tufts.uniforms.uTime.value = smoke.uniforms.uTime.value = lens.uniforms.uTime.value = time;
    // In the sky the shadows are about the screen ahead; at the university they must reach the whole front.
    const high = up > 60, wide = high ? 0 : smoothly(campusAt + 112, campusAt + 68, camera.position.z); sun.target.position.set(-66 * wide, high ? up - 4 : 0, (camera.position.z - 16) * (1 - wide) + campusAt * wide);
    const reach = 34 + 26 * wide; if (sun.shadow.camera.right !== reach) { Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -16 - 22 * wide }); sun.shadow.camera.updateProjectionMatrix(); } sun.position.copy(sun.target.position).addScaledVector(SUN, 90); back.target.position.copy(sun.target.position); const warm = smoothly(campusAt + 112, campusAt + 68, camera.position.z) * (1 - smoothly(20, 90, up)); back.intensity = 1.5 + 0.9 * warm; back.color.set('#b4c2c9').lerp(dusk, warm); back.position.copy(sun.target.position).add(n.set(-8 + 34 * warm, 10, 22 - 8 * warm));
    // Shadows are drawn again only when you move, and then every other frame.
    renderer.shadowMap.needsUpdate = abs(u - shaded) > 0.0004 && (turn++ % 2 === 0 || !(abs(u - shaded) < 0.05)); if (renderer.shadowMap.needsUpdate) shaded = u;

    // The street from below the road, for the puddles.
    below.projectionMatrix.copy(camera.projectionMatrix); below.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    below.position.set(camera.position.x, -camera.position.y, camera.position.z); camera.getWorldDirection(n); below.up.set(0, 1, 0).applyQuaternion(camera.quaternion); below.up.y *= -1;
    look.copy(below.position).add(S.set(n.x, -n.y, n.z)); below.lookAt(look); below.updateMatrixWorld(); below.matrixWorldInverse.copy(below.matrixWorld).invert();
    mirror.uMirrorAt.value.copy(bias).multiply(below.projectionMatrix).multiply(below.matrixWorldInverse);
    if (low) { road.visible = false; renderer.setRenderTarget(mirrorMap); renderer.clear(); renderer.render(scene, below); road.visible = true; renderer.shadowMap.needsUpdate = false; }

    scene.add(embers.points); renderer.setRenderTarget(lens.scene); renderer.clear(); renderer.render(scene, camera); scene.remove(embers.points);
    S.copy(SUN).multiplyScalar(500).add(camera.position).project(camera);
    const ahead = camera.getWorldDirection(n).dot(SUN) > 0; lens.rays.uSun.value.set(S.x * 0.5 + 0.5, S.y * 0.5 + 0.5); lens.rays.uOn.value = ahead ? clamp(1.9 - Math.hypot(S.x, S.y)) : 0;
    lens.uniforms.uOpen.value = ease(lids); lens.uniforms.uPower.value = 0.35 + 0.65 * ease(lids * 1.4); lens.uniforms.uBare.value = bare ? 1 : 0;
    lens.render(); renderer.setRenderTarget(null);
  }
  function tick(now: number) {
    frame = running ? requestAnimationFrame(tick) : 0;
    const raw = (now - last) / 1000, dt = min(0.05, raw); last = now; if (raw <= 0) return; time += calm ? 0 : dt;
    u += (target - u) * (calm ? 1 : 1 - exp(-dt * 3.6)); lids += (lidsTo - lids) * (calm ? 1 : 1 - exp(-dt * 2.6)); render(dt);
    // If this computer cannot keep up, give away sharpness before smoothness.
    if (raw < 0.25 && lids > 0.9) { slow.n++; slow.t += raw; if (slow.n >= 40) { if (slow.t / slow.n > 1 / 38 && tier < tiers.length - 1) { tier++; size.w = 0; } slow.n = slow.t = 0; } }
  }
  resize(); pose(0, 0);
  // Prepared side by side in the background, so the page keeps moving meanwhile.
  scene.add(embers.points); await renderer.compileAsync(scene, camera); scene.remove(embers.points);
  render(0); progress(1);
  return {
    go(x) { target = x; }, point(x, y) { px = x; py = y; }, open(on) { lidsTo = on ? 1 : 0; },
    run(on) { if (on && !running) { running = true; last = performance.now(); frame = requestAnimationFrame(tick); } else if (!on) { running = false; cancelAnimationFrame(frame); } },
    draw() { render(0.016); },
    still(x, plain = false) { target = u = x; lids = lidsTo = 1; bare = plain; time = 7.3; render(0.016); },
    dispose() { running = false; cancelAnimationFrame(frame); scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const x = m.material; (Array.isArray(x) ? x : x ? [x] : []).forEach((q) => q.dispose()); }); for (const t of [light, tint, mask, dirt, ...pictures]) t?.dispose(); environment.dispose(); mirrorMap.dispose(); lens.dispose(); renderer.dispose(); renderer.forceContextLoss(); },
  };
}
