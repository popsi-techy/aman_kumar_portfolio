import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { AIR, air, createEmbers, createSky, createSmoke, SUN } from './air';
import { automobile } from './automobile';
import { createCity, createRoad } from './city';
import { createLens } from './lens';
import { armour, car, machine, skeleton, type Look } from './machine';
import wideLight from '../assets/visor-wide-light.webp';
import wideTint from '../assets/visor-wide-tint.webp';
import wideMask from '../assets/visor-wide-mask.webp';
import tallLight from '../assets/visor-tall-light.webp';
import tallTint from '../assets/visor-tall-tint.webp';
import tallMask from '../assets/visor-tall-mask.webp';
import dirtPicture from '../assets/dirt.webp';

const V = THREE.Vector3, { min, max, abs, exp, PI } = Math;
const clamp = (x: number) => min(1, max(0, x)), ease = (x: number) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };

/** One thing to stop at: a screen for a project, a cell for a stage of a career, or the last gate. */
export interface Stop { kind: 'screen' | 'cell' | 'gate'; image?: string; paint: string; stripe?: string }
export interface World { go(u: number): void; point(x: number, y: number): void; open(on: boolean): void; run(on: boolean): void; draw(): void; dispose(): void; still(u: number, bare?: boolean): void }

const SCREEN = { w: 7.2, h: 4.5 }, FRONT = 11.5, GAP = 36;

export async function createWorld(canvas: HTMLCanvasElement, stops: Stop[], calm: boolean, progress: (k: number) => void = () => {}): Promise<World> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
  renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;
  const loader = new THREE.TextureLoader(), load = async (src: string, srgb = false) => { const t = await loader.loadAsync(src); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const tall = canvas.clientWidth < canvas.clientHeight * 0.95;
  const [light, tint, mask, dirt, ...pictures] = await Promise.all([load(tall ? tallLight : wideLight), load(tall ? tallTint : wideTint), load(tall ? tallMask : wideMask), load(dirtPicture), ...stops.map((s) => (s.image ? load(s.image, true) : null))]);
  for (const t of [light, tint, mask]) { t!.generateMipmaps = false; t!.minFilter = THREE.LinearFilter; }
  progress(0.35);

  const scene = new THREE.Scene(), { dome, environment } = createSky(renderer), { road, uniforms: mirror } = createRoad(), embers = createEmbers(1500);
  scene.environment = environment; scene.environmentIntensity = 0.9;
  const smoke = createSmoke([[-95, 10, -330, 150, 190], [120, 0, -380, 170, 210], [-34, 0, -205, 60, 80], [46, 8, -260, 80, 120]]);
  scene.add(dome, road, createCity(), smoke.group);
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
  const parked: THREE.Group[] = [], parts = car(), wrecks: [x: number, z: number, turn: number, paint: string, age: number, lit?: boolean, tip?: number][] = [[-6.2, 2, 1.45, '#7d868c', 0.7], [6.6, -16, 1.72, '#6d1a13', 0.45, true], [-7.4, -50, -1.2, '#a3a5a3', 0.8], [7.6, -98, 1.4, '#b87413', 0.5, true], [-6.4, -118, 2.3, '#22405c', 0.7], [6.8, -152, 1.2, '#50575b', 0.9], [-7, -190, 1.7, '#87806f', 0.6, true], [5.8, -224, 0.7, '#3a332f', 1, false, 0.22]];
  for (const [i, [x, z, turn, paint, age, lit = false, tip = 0]] of wrecks.entries()) { const m = automobile({ paint, age, lit, seed: i + 1 }); m.position.set(x, 0, z); m.rotation.set(tip, turn, 0); const dark = patch(); dark.position.x = x; dark.position.z = z; dark.rotation.y = turn; const both = new THREE.Group(); both.add(m, dark); both.userData.z = z; parked.push(both); scene.add(both); }

  const hexagon = (r: number): [number, number][] => Array.from({ length: 6 }, (_, i) => [Math.sin((i * PI) / 3) * r, Math.cos((i * PI) / 3) * r]);
  const border: [number, number][] = [[-SCREEN.w / 2, SCREEN.h / 2], [SCREEN.w / 2, SCREEN.h / 2], [SCREEN.w / 2, -SCREEN.h / 2], [-SCREEN.w / 2, -SCREEN.h / 2]];
  const made = stops.map((stop, i) => {
    const gate = stop.kind === 'gate', side = gate ? 0 : i % 2 ? -1 : 1, z = -30 - i * GAP - (gate ? 18 : 0), group = new THREE.Group(), look: Look = stop;
    const x = side * (stop.kind === 'screen' ? 3.4 : 3), centre = new V(0, gate ? 11 : stop.kind === 'screen' ? 4.5 : 4.15, 0), outline = gate ? hexagon(11.5) : stop.kind === 'screen' ? border : hexagon(2.55), mast = gate ? null : { from: 0.2, to: stop.kind === 'screen' ? 2.2 : 1.7 };
    group.position.set(x, 0, z); group.rotation.y = -side * 0.2;
    const pieces = gate ? [...parts, ...parts.map((p) => ({ ...p, at: p.at.clone().add(new V(0, 0, 7)) })), ...parts.map((p) => ({ ...p, at: p.at.clone().add(new V(0, 0, -7)) }))] : parts;
    const m = machine(pieces, armour(outline, pieces, centre, mast, gate ? 2.5 : 1), look, 7 + i); const whole = gate ? null : automobile({ paint: stop.paint, age: 0.3, seed: i + 11 }); if (whole) group.add(whole); group.add(m.mesh); const shade = patch(); if (!gate) group.add(shade);
    const bones = skeleton(outline, centre, mast, gate ? 2.6 : 1); group.add(bones.group);
    const uniforms = { uMap: { value: pictures[i] ?? null }, uOn: { value: 0 }, uTime: { value: 0 }, uEnv: { value: null }, uAir: AIR };
    if (stop.image) {
      const cell = stop.kind === 'cell', plane = new THREE.PlaneGeometry(cell ? 4.45 : SCREEN.w, cell ? 5.14 : SCREEN.h);
      const face = air(new THREE.MeshPhysicalMaterial({ color: '#050506', roughness: 0.1, clearcoat: 0, transparent: cell, alphaTest: cell ? 0.4 : 0, side: THREE.DoubleSide }), `face-${cell}`, (s) => {
        Object.assign(s.uniforms, { uMap: uniforms.uMap, uOn: uniforms.uOn, uTime: uniforms.uTime });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPic;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPic = uv;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uMap; uniform float uOn, uTime; varying vec2 vPic;')
          .replace('#include <color_fragment>', `#include <color_fragment>
            vec4 pic = texture2D(uMap, vPic); vec2 cell2 = floor(vPic * vec2(${cell ? '9., 11.' : '16., 10.'})); vec2 in2 = fract(vPic * vec2(${cell ? '9., 11.' : '16., 10.'}));
            // Tiles switch on in turn, flaring as each one starts.
            float when = h21(cell2) * .55 + length(vPic - .5) * .45, on = smoothstep(when, when + .08, uOn * 1.15), start = on * (1. - smoothstep(when + .08, when + .3, uOn * 1.15));
            float seam = 1. - .5 * (1. - smoothstep(.0, .02, min(min(in2.x, in2.y), min(1. - in2.x, 1. - in2.y)))) * (1. - smoothstep(.85, 1., uOn));
            ${cell ? 'if (pic.a < .5 || on < .02) discard;' : ''}`)
          .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += pic.rgb * on * seam * ${cell ? '1.' : '.5'} + vec3(1., .72, .35) * start * .5;`);
      });
      const screen = new THREE.Mesh(plane, face); screen.position.copy(centre).setZ(cell ? 0.02 : 0.03); group.add(screen); bones.group.userData.screen = screen;
      if (!cell) { const rear = new THREE.Mesh(new RoundedBoxGeometry(SCREEN.w, SCREEN.h, 0.12, 2, 0.03), air(new THREE.MeshStandardMaterial({ color: '#15171a', metalness: 0.6, roughness: 0.4 }))); rear.position.copy(centre).setZ(-0.06); rear.castShadow = true; group.add(rear); bones.group.userData.rear = rear; }
    }
    scene.add(group);
    return { stop, side, group, centre, uniforms, build(t: number, time: number) {
      m.uniforms.uBuild.value = clamp(t / 0.86); if (whole) { whole.visible = t < 0.004; m.mesh.visible = !whole.visible; } shade.material.opacity = 0.93 * (1 - clamp(t / 0.3)); shade.visible = t < 0.3; bones.build(t); uniforms.uOn.value = clamp((t - 0.62) / 0.38); uniforms.uTime.value = time;
      const front = bones.group.userData.screen as THREE.Mesh | undefined; if (front) front.visible = t > 0.6;
      const rear = bones.group.userData.rear as THREE.Mesh | undefined; if (rear) { const k = ease((t - 0.46) / 0.16); rear.scale.set(0.98, max(0.001, k), 1); rear.visible = k > 0.01; }
    }, cast(on: boolean) { m.mesh.castShadow = on; }, place: new V(x, 0, z) };
  });
  // A screen lights the wet road and the armour round it.
  const spill = new THREE.PointLight('#cfe0ff', 0, 16, 1.6); scene.add(spill);
  progress(0.75);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.15, 900), below = new THREE.PerspectiveCamera(), lens = createLens(renderer, { light: light!, tint: tint!, mask: mask! }, dirt!);
  let mirrorMap = new THREE.WebGLRenderTarget(1, 1), size = { w: 0, h: 0 }, portrait = tall, tier = 0;
  const tiers = [{ ratio: 1.5, samples: 4, mirror: 0.5 }, { ratio: 1.15, samples: 4, mirror: 0.4 }, { ratio: 0.9, samples: 2, mirror: 0.3 }, { ratio: 0.7, samples: 0, mirror: 0.22 }];
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    const q = tiers[tier], ratio = min(devicePixelRatio, q.ratio); size = { w, h };
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); const W = Math.floor(w * ratio), H = Math.floor(h * ratio);
    lens.resize(W, H, q.samples); mirrorMap.dispose();
    mirrorMap = new THREE.WebGLRenderTarget(Math.ceil(W * q.mirror), Math.ceil(H * q.mirror), { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    mirror.uMirror.value = mirrorMap.texture; portrait = w < h * 0.95; camera.aspect = w / h; camera.fov = portrait ? 68 : 50; camera.updateProjectionMatrix();
    embers.uniforms.uScale.value = H;
  }

  /** Where the eye stands and looks for each stop. The subject keeps to one side and leaves the other for words. */
  const views = made.map(({ place, side, centre, stop }) => {
    const gate = stop.kind === 'gate', far = gate ? 34 : FRONT, eye = new V(place.x * 0.12 - side * 2.1, gate ? 2.2 : 2.7, place.z + far), at = place.clone().add(centre);
    return { eye, at, side, gate, words: side, middle: gate ? 1 : 0, edge: stop.kind === 'screen' ? 0.505 : 0.6, back: stop.kind === 'screen' ? 3.6 : 0 };
  });
  const start = { eye: new V(1.2, 2.4, 12), at: new V(1.4, 5.2, -40), side: 0, gate: true, words: 1, middle: 0, edge: 0.6, back: 0 };
  const all = [start, ...views], look = new V(), eye = new V(), aim = new V(), right = new V();
  let target = 0, u = 0, time = 0, last = 0, frame = 0, running = false, lids = 0, lidsTo = 0, px = 0, py = 0, mx = 0, my = 0, bare = false, lean = 0;
  const slow = { n: 0, t: 0 };

  function pose(s: number, dt: number) {
    const i = min(all.length - 2, max(0, Math.floor(s))), f = clamp(s - i), k = ease((f - 0.12) / 0.76), a = all[i], b = all[i + 1];
    eye.lerpVectors(a.eye, b.eye, k); eye.x += Math.sin(k * PI) * (b.side - a.side) * -0.9; eye.y += Math.sin(k * PI) * 0.7; if (portrait) eye.z += a.back + (b.back - a.back) * k; // a wide screen needs more room on a tall one
    aim.lerpVectors(a.at, b.at, ease(k * 1.25 - 0.1)); look.copy(aim).sub(eye);
    const off = (v: (typeof all)[number]) => (portrait || v.gate ? 0 : v.side), shift = off(a) + (off(b) - off(a)) * k, far = look.length();
    right.set(-look.z, 0, look.x).normalize();
    // Turn past the subject, so it sits off centre; on a phone it sits high instead.
    aim.addScaledVector(right, -shift * far * 0.235); if (portrait) aim.y -= far * 0.2 * (b.gate && k > 0.5 ? 0.3 : 1);
    if (!calm) { eye.x += Math.sin(time * 0.43) * 0.05; eye.y += Math.sin(time * 0.71) * 0.035; mx += (px - mx) * (1 - exp(-dt * 3)); my += (py - my) * (1 - exp(-dt * 3)); aim.addScaledVector(right, mx * far * 0.055); aim.y -= my * far * 0.035; eye.x += mx * 0.22; }
    camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(aim); if (!calm) camera.rotateZ(Math.sin(k * PI) * (b.side - a.side) * 0.018);
    camera.updateMatrixWorld();
    lens.uniforms.uSide.value = a.words + (b.words - a.words) * k; lens.uniforms.uMiddle.value = a.middle + (b.middle - a.middle) * ease(k * 2 - 1); lens.uniforms.uEdge.value = a.edge + (b.edge - a.edge) * k; lean += (((mx * 0.02 + (b.side - a.side) * Math.sin(k * PI) * 0.012)) - lean) * (1 - exp(-dt * 4)); lens.uniforms.uShift.value.set(lean, my * 0.012);
  }

  const S = new V(), n = new V(), bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  // Nothing behind you is drawn, and nothing lost in the haze.
  const close = (z: number) => z < camera.position.z + 4 && z > camera.position.z - 165;
  let shaded = NaN, turn = 0;
  function render(dt: number) {
    if (canvas.clientWidth !== size.w || canvas.clientHeight !== size.h) resize();
    renderer.info.reset(); pose(u, dt);
    made.forEach((m, i) => { const t = calm ? (u > i + 0.3 ? 1 : 0) : clamp((u - i - 0.18) / 0.66); m.build(t, time); m.group.visible = close(m.place.z); m.cast(m.place.z > camera.position.z - 75); });
    for (const p of parked) { p.visible = close(p.userData.z); p.children[0].children[0].castShadow = p.children[0].children[1].castShadow = p.userData.z > camera.position.z - 75; }
    const near = min(made.length - 1, max(0, Math.round(u) - 1)), lit = made[near]; spill.position.copy(lit.place).add(lit.centre); spill.position.z += 1.6; spill.position.y -= 3; spill.color.set(lit.stop.kind === 'cell' ? '#ffb469' : '#cfe0ff'); spill.intensity = lit.uniforms.uOn.value * (lit.stop.image ? 20 : 0);
    embers.uniforms.uTime.value = smoke.uniforms.uTime.value = lens.uniforms.uTime.value = time;
    sun.target.position.set(0, 0, camera.position.z - 16); sun.position.copy(sun.target.position).addScaledVector(SUN, 90); back.target.position.copy(sun.target.position); back.position.copy(sun.target.position).add(n.set(-8, 10, 22));
    // Shadows are drawn again only when you move, and then every other frame.
    renderer.shadowMap.needsUpdate = abs(u - shaded) > 0.0004 && (turn++ % 2 === 0 || !(abs(u - shaded) < 0.05)); if (renderer.shadowMap.needsUpdate) shaded = u;

    // The street from below the road, for the puddles.
    below.projectionMatrix.copy(camera.projectionMatrix); below.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    below.position.set(camera.position.x, -camera.position.y, camera.position.z); camera.getWorldDirection(n); below.up.set(0, 1, 0).applyQuaternion(camera.quaternion); below.up.y *= -1;
    look.copy(below.position).add(S.set(n.x, -n.y, n.z)); below.lookAt(look); below.updateMatrixWorld(); below.matrixWorldInverse.copy(below.matrixWorld).invert();
    mirror.uMirrorAt.value.copy(bias).multiply(below.projectionMatrix).multiply(below.matrixWorldInverse);
    road.visible = false; renderer.setRenderTarget(mirrorMap); renderer.clear(); renderer.render(scene, below); road.visible = true; renderer.shadowMap.needsUpdate = false;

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
