import * as THREE from 'three';
import { furMesh, type FurOptions } from '../fur';
import { liddedEye, seat } from '../face';
import { matte, mesh } from '../materials';
import { createPencil } from '../props';
import { Spring, type MuseSpec } from '../rig';
import { blob, color, Limb, mixColor, smooth, type SurfaceFn } from '../shapes';

const NAVY = color('#2f3d58'), NAVY_SOFT = color('#465777'), CREAM = color('#f3e9d8'), ROSE = color('#d9a08e');
const VELVET: FurOptions = { length: 0.026, density: 95, shells: 11, droop: 0.15, tousle: 0.2, rootShade: 0.62, rim: '#b9d2f0', rimStrength: 0.4 };

/** A velvet tapir: heavy, unhurried, and led everywhere by its nose. */
export const soot: MuseSpec = {
  id: 'soot', tempo: 0.72, expressiveness: 0.8, blinkEvery: 4.4,
  neck: [0, 0.86, 0.1], shoulder: [0.34, 0.68, 0.12], hand: [0.2, 0.36, 0.58], chin: [-0.17, -0.12, 0.5], hip: [0.27, 0.16, 0.2], lap: [0.4, 0.68],
  arm: { length: 0.76, radius: (t) => 0.1 + 0.02 * smooth(t, 0.6, 0.95), coat: (t) => ({ color: mixColor(NAVY, NAVY_SOFT, smooth(t, 0.85, 1)) }), fur: VELVET },
  leg: { length: 0.56, radius: (t) => 0.15 + 0.015 * smooth(t, 0.6, 0.95), coat: (t) => ({ color: mixColor(NAVY, NAVY_SOFT, smooth(t, 0.85, 1)) }), fur: VELVET },
  accent: '#e8833a',
  build() {
    const torso = new THREE.Group(), head = new THREE.Group();
    // Pear body, with the tapir's cream blanket wrapped round its middle.
    torso.add(furMesh(blob((d) => {
      const taper = 0.58 - 0.17 * d.y - 0.03 * d.y * d.y;
      return new THREE.Vector3(d.x * taper, 0.48 + d.y * 0.52, d.z * (taper - 0.05) - 0.02);
    }, (p) => {
      const top = 0.7 - p.z * 0.12;
      const blanket = smooth(p.y, 0.05, 0.09) * (1 - smooth(p.y, top - 0.02, top + 0.02));
      return { color: mixColor(NAVY, CREAM, blanket) };
    }, 22), { ...VELVET, rimStrength: 0.2 }));

    const skull: SurfaceFn = (d) => {
      const bridge = d.z > 0 ? Math.exp(-((d.x / 0.42) ** 2 + ((d.y + 0.12) / 0.5) ** 2)) : 0;
      return new THREE.Vector3(d.x * (0.42 - 0.03 * d.y), 0.24 + d.y * 0.37, d.z * 0.4 + bridge * 0.1);
    };
    head.add(furMesh(blob(skull, (_, d) => ({ color: mixColor(NAVY, NAVY_SOFT, d.z > 0 ? smooth(-d.y, 0.1, 0.7) * 0.7 : 0) }), 16), VELVET));

    const snout = new Limb({ length: 0.46, radius: (t) => 0.185 - 0.075 * t, coat: (t) => ({ color: mixColor(NAVY_SOFT, ROSE, smooth(t, 0.86, 0.96) * 0.75) }), segments: 22, sides: 24 });
    head.add(furMesh(snout.geometry, { ...VELVET, length: 0.022 }));
    const nostrils = [-1, 1].map(() => {
      const m = mesh(new THREE.SphereGeometry(0.018, 14, 10), matte('#1b2231'), false);
      m.scale.set(0.8, 1.2, 0.6);
      head.add(m);
      return m;
    });

    const eyes = [-1, 1].map(() => liddedEye(0.082, '#3a4a69', 0.74));
    eyes.forEach((e, i) => {
      head.add(seat(e.object, skull, [(i ? 1 : -1) * 0.56, 0.3, 0.8], -0.012, 0.4));
      e.object.rotateZ((i ? -1 : 1) * 0.2); // outer corners down: sleepy, not cross
    });

    const ears = [-1, 1].map((s) => {
      const object = new THREE.Group();
      const ear = furMesh(blob((d) => new THREE.Vector3(d.x * 0.115 * (1 - 0.18 * d.y), 0.1 + d.y * 0.14, d.z * 0.05 - (d.z > 0 ? 0.035 * (1 - d.x * d.x) * d.z : 0)),
        (p, d) => ({ color: mixColor(d.z > 0.35 ? mixColor(NAVY, ROSE, 0.55) : NAVY, CREAM, smooth(p.y, 0.15, 0.19)) }), 12), VELVET);
      object.add(ear);
      object.position.set(s * 0.27, 0.5, 0.0);
      head.add(object);
      return { object, s, z: new Spring() };
    });

    const spare = createPencil('#e8833a');
    spare.position.set(0.4, 0.45, 0.12);
    spare.rotation.set(1.25, 0, -0.12);
    head.add(spare);

    const nx = new Spring(), ny = new Spring();
    return {
      torso, head, eyes,
      follow({ pose, time, dt, headVX, headVY, headVZ }) {
        for (let i = 0; i < 4; i++) {
          nx.step(pose.gazeX * 0.05 + THREE.MathUtils.clamp(-headVY * 0.05, -0.12, 0.12), dt / 4, 10, 0.4);
          ny.step(0.17 * Math.max(pose.laptop, pose.book * 0.7) + pose.perk * 0.16 + Math.max(0, pose.gazeY) * 0.03 + THREE.MathUtils.clamp(headVX * 0.05, -0.08, 0.08), dt / 4, 10, 0.4);
          for (const e of ears) e.z.step(THREE.MathUtils.clamp(headVY * 0.06 - headVZ * 0.08, -0.25, 0.25) - e.s * pose.perk * 0.15, dt / 4, 12, 0.35);
        }
        // Two quick sniffs every few seconds.
        const s = time % 5.5, sniff = s < 0.7 ? Math.sin((s / 0.7) * Math.PI * 4) * 0.012 : 0;
        const [a, b, c, e] = snout.points;
        a.set(0, 0.17, 0.3);
        b.set(0, 0.17, 0.5);
        c.set(nx.x * 0.6, 0.13 + ny.x * 0.5, 0.66);
        e.set(nx.x, -0.06 + ny.x + sniff, 0.72 + ny.x * 0.35);
        snout.update();
        const tip = e.clone().sub(c).normalize();
        nostrils.forEach((n, i) => n.position.copy(e).addScaledVector(tip, -0.012).add(new THREE.Vector3((i ? 1 : -1) * 0.04, 0.012, 0.055)));
        for (const e2 of ears) {
          const flick = Math.max(0, Math.sin(time * 0.9 + e2.s * 1.4) - 0.97) * 6 * Math.sin(time * 26);
          e2.object.rotation.set(-0.12, e2.s * 0.35, -e2.s * 0.5 + e2.z.x + flick * 0.3);
        }
      },
    };
  },
};
