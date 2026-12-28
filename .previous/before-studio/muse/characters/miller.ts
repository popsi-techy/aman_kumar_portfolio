import * as THREE from 'three';
import { furMesh, type FurOptions } from '../fur';
import { beadEye, seat, smile } from '../face';
import { matte, mesh } from '../materials';
import { Spring, type MuseSpec } from '../rig';
import { blob, color, mixColor, patch, smooth, type SurfaceFn } from '../shapes';

const IVORY = color('#f6f1e7'), ASH = color('#cdd2d8'), DUSK = color('#2c4a73'), DUSK_DEEP = color('#1c3152'), OCHRE = color('#d99a3a');
const DOWN: FurOptions = { length: 0.045, density: 80, shells: 14, droop: 0.2, tousle: 0.3, rootShade: 0.6, rim: '#ffffff' };

function antenna(side: number) {
  const g = new THREE.Group();
  const curve = new THREE.CubicBezierCurve3(new THREE.Vector3(), new THREE.Vector3(side * 0.05, 0.22, 0.05), new THREE.Vector3(side * 0.2, 0.34, 0.1), new THREE.Vector3(side * 0.47, 0.3, 0.12));
  const material = matte('#d99a3a', 0.8);
  g.add(mesh(new THREE.TubeGeometry(curve, 32, 0.0125, 10), material));
  const count = 19;
  const barbs = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.0095, 1, 4, 8), material, count * 2);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < count; i++) {
    const t = 0.24 + (0.74 * i) / (count - 1), k = (t - 0.24) / 0.74;
    const length = 0.028 + 0.115 * Math.sin(Math.PI * Math.min(1, k * 0.86 + 0.14)) ** 0.8;
    const p = curve.getPoint(t), tan = curve.getTangent(t);
    const across = new THREE.Vector3(-tan.y, tan.x, 0).normalize();
    [1, -1].forEach((s, j) => {
      const dir = across.clone().multiplyScalar(s).addScaledVector(tan, 0.62).normalize();
      q.setFromUnitVectors(up, dir);
      m.compose(p.clone().addScaledVector(dir, length / 2), q, new THREE.Vector3(1, length, 1));
      barbs.setMatrixAt(i * 2 + j, m);
    });
  }
  barbs.castShadow = true;
  g.add(barbs);
  return g;
}

/** A plush moth: big night eyes, a ruff, and wings worn like a cape. */
export const miller: MuseSpec = {
  id: 'miller', tempo: 1.25, expressiveness: 1.1, blinkEvery: 2.6,
  neck: [0, 0.74, 0.03], shoulder: [0.27, 0.56, 0.14], hand: [0.17, 0.3, 0.5], chin: [-0.2, -0.02, 0.52], hip: [0.16, 0.13, 0.16], lap: [0.33, 0.6],
  arm: { length: 0.62, radius: (t) => 0.062 + 0.018 * smooth(t, 0.6, 0.95), coat: (t) => ({ color: mixColor(IVORY, DUSK, smooth(t, 0.62, 0.7)) }), fur: { ...DOWN, length: 0.03 } },
  leg: { length: 0.52, radius: (t) => 0.085 + 0.022 * smooth(t, 0.6, 0.95), coat: (t) => ({ color: mixColor(IVORY, DUSK, smooth(t, 0.58, 0.66)) }), fur: { ...DOWN, length: 0.03 } },
  accent: '#d99a3a',
  build() {
    const torso = new THREE.Group(), head = new THREE.Group();
    torso.add(furMesh(blob((d) => new THREE.Vector3(d.x * (0.37 - 0.06 * d.y), 0.36 + d.y * 0.39, d.z * (0.35 - 0.05 * d.y)),
      (p) => ({ color: mixColor(IVORY, ASH, 0.75 * smooth(Math.sin(p.y * 38), 0.1, 0.6) * (1 - smooth(p.y, 0.4, 0.5))) }), 16), DOWN));
    torso.add(furMesh(blob((d) => new THREE.Vector3(d.x * 0.4, 0.69 + d.y * 0.13, 0.03 + d.z * 0.35), (p) => ({ color: mixColor(ASH, IVORY, smooth(p.y, 0.55, 0.72)) })),
      { ...DOWN, length: 0.12, density: 66, shells: 22, droop: 0.45, tousle: 0.45 }));

    const skull: SurfaceFn = (d) => new THREE.Vector3(d.x * (0.55 - 0.03 * d.y), 0.33 + d.y * 0.44, d.z * 0.46);
    head.add(furMesh(blob(skull, (_, d) => {
      const eye = d.z > 0 ? patch(Math.abs(d.x) - 0.5, d.y - 0.0, 0.34, 0.4, 0.2) : 0;
      const cheek = d.z > 0 ? patch(Math.abs(d.x) - 0.42, d.y + 0.42, 0.16, 0.1, 0.6) : 0;
      return { color: mixColor(mixColor(IVORY, ASH, eye * 0.45), color('#f0b9a0'), cheek * 0.6), pile: 1 - 0.7 * eye };
    }, 14), DOWN));

    const eyes = [-1, 1].map(() => beadEye(0.125, '#101b31', 1.14));
    eyes.forEach((e, i) => head.add(seat(e.object, skull, [(i ? 1 : -1) * 0.5, 0.0, 0.84], -0.004, 0.9)));
    head.add(seat(smile(0.075, '#3a2c2c'), skull, [0, -0.3, 0.95], 0.05));

    const feelers = [-1, 1].map((s) => {
      const object = antenna(s);
      object.position.set(s * 0.16, 0.7, 0.12);
      head.add(object);
      return { object, s, x: new Spring(), z: new Spring() };
    });

    const wing = (w: number, h: number, spot: [number, number, number]) => blob(
      (d) => {
        const x = d.x * w * (0.74 - 0.26 * d.y), y = d.y * h;
        return new THREE.Vector3(x, y, d.z * 0.035 - x * x * 0.55);
      },
      (p) => {
        const r = Math.hypot(p.x - spot[0], p.y - spot[1]) / spot[2];
        const edge = smooth(Math.hypot(p.x / (w * 0.95), p.y / h), 0.76, 0.86);
        let c = mixColor(DUSK, DUSK_DEEP, smooth(p.y, 0, h));
        c = mixColor(c, IVORY, edge * 0.92);
        c = mixColor(c, IVORY, 1 - smooth(r, 0.85, 1.05));
        c = mixColor(c, OCHRE, 1 - smooth(r, 0.6, 0.75));
        return { color: mixColor(c, DUSK_DEEP, 1 - smooth(r, 0.28, 0.4)) };
      }, 18);
    const wings = [-1, 1].map((s) => {
      const object = new THREE.Group();
      const shape = wing(0.4, 0.52, [s * 0.09, -0.16, 0.13]);
      const panel = furMesh(shape, { ...DOWN, length: 0.022, density: 90, shells: 7, rootShade: 0.72 });
      panel.position.set(s * 0.27, -0.34, 0);
      panel.rotation.z = s * 0.4;
      object.add(panel);
      object.position.set(s * 0.13, 0.72, -0.31);
      torso.add(object);
      return { object, s, open: new Spring() };
    });

    return {
      torso, head, eyes,
      follow({ pose, time, dt, headVX, headVY, headVZ }) {
        // Antennae point at whatever has its attention; wings open when it has an idea.
        for (const f of feelers) {
          for (let i = 0; i < 4; i++) {
            f.x.step(-0.1 + pose.perk * 0.3 + pose.gazeY * 0.1 + THREE.MathUtils.clamp(-headVX * 0.12, -0.3, 0.3), dt / 4, 13, 0.28);
            f.z.step(-pose.gazeX * 0.12 + f.s * 0.12 * pose.perk + THREE.MathUtils.clamp(headVY * 0.08 - headVZ * 0.12, -0.35, 0.35), dt / 4, 12 + f.s, 0.28);
          }
          f.object.rotation.set(f.x.x + 0.02 * Math.sin(time * 1.9 + f.s), 0, f.z.x);
        }
        for (const w of wings) {
          for (let i = 0; i < 4; i++) w.open.step(pose.perk * 0.32 + Math.min(0.25, Math.abs(headVY) * 0.06), dt / 4, 9, 0.5);
          w.object.rotation.set(0.1, w.s * (0.12 - w.open.x * 0.5 + 0.03 * Math.sin(time * 1.4)), w.s * w.open.x * 0.6);
        }
      },
    };
  },
};
