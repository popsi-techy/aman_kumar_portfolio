import * as THREE from 'three';
import { furMesh, type FurOptions } from '../fur';
import { beadEye, seat, smile } from '../face';
import { glossy, mesh } from '../materials';
import { createHeadphones } from '../props';
import { Spring, type MuseSpec } from '../rig';
import { blob, color, Limb, mixColor, patch, smooth, type SurfaceFn } from '../shapes';

const OAT = color('#efdcbd'), OAT_DEEP = color('#d9b98e'), SKIN = color('#f7d3b4'), BLUSH = color('#eb9f84');
const CLAY = '#b9472c', INK = '#2a1c16';
const LONG: FurOptions = { length: 0.1, density: 74, shells: 22, droop: 0.5, tousle: 0.5, rootShade: 0.52, rim: '#fff2dc' };

/** Long-pile studio hermit: head and body are one gumdrop, with a fringe that falls over the headband. */
export const tuft: MuseSpec = {
  id: 'tuft', tempo: 0.9, expressiveness: 1, blinkEvery: 3.6,
  neck: [0, 0.68, 0.02], shoulder: [0.4, 0.56, 0.1], hand: [0.2, 0.34, 0.56], chin: [-0.24, 0.02, 0.6], hip: [0.23, 0.15, 0.2], lap: [0.37, 0.66],
  arm: { length: 0.72, radius: (t) => 0.105 + 0.025 * smooth(t, 0.55, 0.95), coat: (t) => ({ color: mixColor(OAT, OAT_DEEP, smooth(t, 0.7, 1) * 0.6), pile: 1 - 0.55 * smooth(t, 0.6, 0.95) }), fur: { ...LONG, length: 0.075 } },
  leg: { length: 0.6, radius: (t) => 0.135 + 0.03 * smooth(t, 0.6, 0.95), coat: (t) => ({ color: mixColor(OAT, OAT_DEEP, smooth(t, 0.7, 1) * 0.6), pile: 1 - 0.5 * smooth(t, 0.6, 0.95) }), fur: { ...LONG, length: 0.07 } },
  accent: CLAY,
  build() {
    const torso = new THREE.Group(), head = new THREE.Group();
    torso.add(furMesh(blob((d) => new THREE.Vector3(d.x * (0.55 - 0.1 * d.y), 0.42 + d.y * 0.44, d.z * (0.47 - 0.08 * d.y)), (p) => ({ color: mixColor(OAT_DEEP, OAT, smooth(p.y, -0.05, 0.4)) })), LONG));

    const skull: SurfaceFn = (d) => {
      const muzzle = d.z > 0 ? Math.exp(-((d.x / 0.36) ** 2 + ((d.y + 0.2) / 0.26) ** 2)) : 0;
      return new THREE.Vector3(d.x * (0.57 - 0.07 * d.y), 0.3 + d.y * 0.5, d.z * 0.49 + muzzle * 0.06);
    };
    head.add(furMesh(blob(skull, (_, d) => {
      const face = d.z > 0 ? patch(d.x, d.y + 0.08, 0.66, 0.46, 0.16) : 0;
      const cheek = d.z > 0 ? patch(Math.abs(d.x) - 0.47, d.y + 0.25, 0.15, 0.11, 0.6) : 0;
      return { color: mixColor(mixColor(OAT, SKIN, face), BLUSH, cheek * 0.6), pile: 1 - 0.88 * face };
    }, 16), LONG));

    const eyes = [-1, 1].map((s) => beadEye(0.062, INK));
    eyes.forEach((e, i) => head.add(seat(e.object, skull, [(i ? 1 : -1) * 0.37, 0.02, 0.9], 0.016)));
    const nose = mesh(new THREE.SphereGeometry(0.042, 28, 20), glossy('#5a3325'));
    nose.scale.set(1.25, 0.8, 0.7);
    head.add(seat(nose, skull, [0, -0.12, 1], 0.018), seat(smile(0.1, INK), skull, [0, -0.25, 1], 0.016));

    // Headphones: the band sinks into the pile, the fringe falls over it.
    const cans = createHeadphones(CLAY);
    cans.position.set(0, 0.3, 0.01);
    head.add(cans);

    // Fringe locks: rooted behind the band, swept to one side.
    const locks = [
      { root: [-0.16, 0.77, 0.02], tip: [-0.36, 0.52, 0.36], r: 0.1 },
      { root: [-0.04, 0.79, 0.02], tip: [-0.19, 0.5, 0.48], r: 0.12 },
      { root: [0.07, 0.79, 0.02], tip: [0.0, 0.53, 0.5], r: 0.12 },
      { root: [0.18, 0.76, 0.02], tip: [0.24, 0.56, 0.42], r: 0.1 },
      { root: [0.02, 0.76, -0.06], tip: [0.24, 0.95, 0.02], r: 0.085 },
    ].map(({ root, tip, r }, i) => {
      const limb = new Limb({ length: 0.5, radius: (t) => r * (1 - 0.8 * t ** 1.6), coat: (t) => ({ color: mixColor(OAT, OAT_DEEP, 0.12 * t) }), segments: 14, sides: 12 });
      head.add(furMesh(limb.geometry, { ...LONG, length: 0.06, shells: 14 }));
      return { limb, root: new THREE.Vector3(...root), tip: new THREE.Vector3(...tip), x: new Spring(), y: new Spring(), k: 9 + i * 0.9 };
    });

    return {
      torso, head, eyes,
      follow({ headVX, headVY, headVZ, dt, pose }) {
        for (const l of locks) {
          for (let i = 0; i < 4; i++) {
            l.x.step(THREE.MathUtils.clamp(-headVY * 0.05 + headVZ * 0.06, -0.12, 0.12), dt / 4, l.k, 0.32);
            l.y.step(THREE.MathUtils.clamp(headVX * 0.05, -0.08, 0.08) + pose.perk * 0.035, dt / 4, l.k, 0.32);
          }
          const [a, b, c, e] = l.limb.points;
          a.copy(l.root);
          e.copy(l.tip); e.x += l.x.x; e.y += l.y.x;
          b.copy(a).lerp(e, 0.3); b.y += 0.1;
          c.copy(a).lerp(e, 0.75); c.y += 0.09; c.z += 0.05; c.x += l.x.x * 0.3;
          l.limb.update();
        }
      },
    };
  },
};
