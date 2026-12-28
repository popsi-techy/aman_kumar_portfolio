import * as THREE from 'three';
import { furMesh, type FurOptions } from '../fur';
import { beadEye, seat, smile } from '../face';
import { matte, mesh } from '../materials';
import { createHeadphones } from '../props';
import { Spring, type MuseSpec } from '../rig';
import { blob, color, mixColor, patch, smooth, type SurfaceFn } from '../shapes';

const HONEY = color('#eeb03f'), HONEY_DEEP = color('#d98f2b'), COCOA = color('#4a3026'), CREAM = color('#fbeccb'), BLUSH = color('#ee9468');
const BLUE = '#2f5f96', INK = '#21150f';
const PLUSH: FurOptions = { length: 0.058, density: 96, shells: 16, droop: 0.25, tousle: 0.35, rootShade: 0.58, rim: '#ffe9bd' };

function antenna(side: number) {
  const g = new THREE.Group();
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(), new THREE.Vector3(side * 0.02, 0.2, 0.02), new THREE.Vector3(side * 0.14, 0.27, 0.1));
  g.add(mesh(new THREE.TubeGeometry(curve, 20, 0.016, 10), matte('#4a3026', 0.85)));
  const tip = furMesh(blob((d) => d.multiplyScalar(0.045), () => ({ color: COCOA }), 6), { ...PLUSH, length: 0.02, shells: 8 });
  tip.position.copy(curve.getPoint(1));
  g.add(tip);
  return g;
}

/** A round honeybee: stripes, stubby limbs, and wings a size too small. */
export const waggle: MuseSpec = {
  id: 'waggle', tempo: 1.08, expressiveness: 1.05, blinkEvery: 3,
  neck: [0, 0.7, 0.06], shoulder: [0.37, 0.55, 0.16], hand: [0.18, 0.33, 0.57], chin: [-0.2, 0.05, 0.56], hip: [0.2, 0.13, 0.22], lap: [0.36, 0.66],
  arm: { length: 0.64, radius: (t) => 0.078 + 0.024 * smooth(t, 0.6, 0.95), coat: () => ({ color: COCOA }), fur: { ...PLUSH, length: 0.028, shells: 11 } },
  leg: { length: 0.52, radius: (t) => 0.105 + 0.024 * smooth(t, 0.6, 0.95), coat: () => ({ color: COCOA }), fur: { ...PLUSH, length: 0.028, shells: 11 } },
  accent: BLUE,
  pencilTint: '#e2683f',
  pencilHome: { at: [-0.5, 0.47, 0.17], turn: [1.0, 0, 0.3] },
  build() {
    const torso = new THREE.Group(), head = new THREE.Group();
    // Two broad stripes, bowed to follow the belly. Few and wide survives small sizes.
    torso.add(furMesh(blob((d) => new THREE.Vector3(d.x * (0.53 - 0.09 * d.y), 0.4 + d.y * 0.43, d.z * (0.49 - 0.07 * d.y) - 0.02), (p) => {
      const y = p.y + p.z * 0.1;
      const band = (lo: number, hi: number) => smooth(y, lo - 0.012, lo + 0.012) * (1 - smooth(y, hi - 0.012, hi + 0.012));
      return { color: mixColor(mixColor(HONEY_DEEP, HONEY, smooth(p.y, 0, 0.35)), COCOA, band(0.13, 0.27) + band(0.42, 0.56)) };
    }, 24), PLUSH));

    const skull: SurfaceFn = (d) => new THREE.Vector3(d.x * (0.52 - 0.04 * d.y), 0.3 + d.y * 0.44, d.z * 0.46 + (d.z > 0 ? 0.03 * Math.exp(-((d.x / 0.4) ** 2 + ((d.y + 0.2) / 0.3) ** 2)) : 0));
    head.add(furMesh(blob(skull, (_, d) => {
      // The face is two lobes meeting under a widow's peak.
      const face = d.z > 0 ? Math.max(patch(Math.abs(d.x) - 0.3, d.y + 0.04, 0.4, 0.42, 0.14), patch(d.x, d.y + 0.3, 0.56, 0.32, 0.14)) : 0;
      const cheek = d.z > 0 ? patch(Math.abs(d.x) - 0.5, d.y + 0.27, 0.14, 0.1, 0.6) : 0;
      return { color: mixColor(mixColor(HONEY, CREAM, face), BLUSH, cheek * 0.65), pile: 1 - smooth(face, 0.3, 0.85) }; // smooth skin, framed by fur
    }, 30), PLUSH));

    const eyes = [-1, 1].map(() => beadEye(0.078, INK, 1.2));
    eyes.forEach((e, i) => head.add(seat(e.object, skull, [(i ? 1 : -1) * 0.38, 0.0, 0.9], 0.004)));
    const mouth = seat(smile(0.12, INK, 0.0085), skull, [0, -0.2, 1], 0.004);
    head.add(mouth);

    const cans = createHeadphones(BLUE);
    cans.scale.setScalar(0.885);
    cans.position.set(0, 0.29, -0.02);
    head.add(cans);

    const feelers = [-1, 1].map((s) => {
      const object = antenna(s);
      object.position.set(s * 0.15, 0.68, 0.16);
      head.add(object);
      return { object, s, x: new Spring(), z: new Spring() };
    });

    const wings = [-1, 1].flatMap((s) => [
      { s, w: 0.19, h: 0.36, tilt: 1.32, y: 0.56 },
      { s, w: 0.14, h: 0.27, tilt: 1.85, y: 0.46 },
    ]).map((o) => {
      const object = new THREE.Group();
      const panel = furMesh(blob((d) => new THREE.Vector3(d.x * o.w * (0.85 + 0.25 * d.y), o.h + d.y * o.h, d.z * 0.03),
        (p) => ({ color: mixColor(color('#cfd8e0'), color('#efe9dc'), smooth(p.y, 0.1, o.h * 1.5)) }), 12), { ...PLUSH, length: 0.02, density: 118, shells: 8, rootShade: 0.8, rim: '#ffffff' });
      object.add(panel);
      object.position.set(o.s * 0.2, o.y, -0.36);
      torso.add(object);
      return { ...o, object };
    });
    let raised = 0;
    const buzz = new Spring(), dance = new Spring();

    return {
      torso, head, eyes,
      sit() {
        raised = 1;
        for (const w of wings) w.object.position.y = w.y + (w.tilt > 1.5 ? 0.12 : 0.06);
      },
      follow({ pose, time, dt, headVX, headVY, headVZ }) {
        for (let i = 0; i < 4; i++) {
          buzz.step(pose.perk, dt / 4, 10);
          // Follows how fast attention rises, so the waggle is a moment and not a state.
          dance.step(Math.max(0, pose.perk - buzz.x) * 5, dt / 4, 5);
          for (const f of feelers) {
            f.x.step(pose.perk * 0.22 + pose.gazeY * 0.08 + THREE.MathUtils.clamp(-headVX * 0.12, -0.3, 0.3), dt / 4, 15, 0.25);
            f.z.step(-pose.gazeX * 0.08 + THREE.MathUtils.clamp(headVY * 0.08 - headVZ * 0.12, -0.35, 0.35), dt / 4, 14 + f.s, 0.25);
          }
        }
        // Tight while it wonders, wide when it lands.
        const mood = THREE.MathUtils.clamp(buzz.x - pose.chin * (1 - buzz.x), -1, 1);
        mouth.scale.set(1 + mood * (mood > 0 ? 0.32 : 0.45), 1 + mood * (mood > 0 ? 0.5 : 0.35), 1);
        for (const f of feelers) f.object.rotation.set(f.x.x, 0, f.z.x);
        const flutter = Math.max(0, buzz.x) * 0.09 * Math.sin(time * 58);
        for (const w of wings) w.object.rotation.set(-0.12, w.s * (0.25 + flutter * 2), -w.s * (w.tilt - raised * (w.tilt > 1.5 ? 0.3 : 0.24) - 0.12 * buzz.x + flutter + 0.025 * Math.sin(time * 1.5)));
        torso.rotation.z += Math.min(1, dance.x) * 0.045 * Math.sin(time * 15);
      },
    };
  },
};
