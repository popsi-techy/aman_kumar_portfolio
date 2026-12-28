import * as THREE from 'three';
import { glossy, matte, mesh } from './materials';
import type { Eye } from './rig';
import type { SurfaceFn } from './shapes';

/** Seat an object on a skin, facing out. `turn` < 1 keeps it closer to facing front. */
export function seat(object: THREE.Object3D, surface: SurfaceFn, direction: [number, number, number], lift = 0, turn = 0.8) {
  const d = new THREE.Vector3(...direction).normalize();
  const p = surface(d.clone());
  const out = new THREE.Vector3(d.x * turn, d.y * turn * 0.5, 1).normalize();
  object.position.copy(p).addScaledVector(out, lift);
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), out);
  return object;
}

const light = () => new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });

/** A glass bead. Blinks by squashing into a stitched crescent. */
export function beadEye(radius: number, tint: string, tall = 1.12): Eye {
  const object = new THREE.Group(), ball = new THREE.Group();
  const bead = mesh(new THREE.SphereGeometry(radius, 40, 28), glossy(tint), false);
  bead.scale.set(1, tall, 0.62);
  const spark = mesh(new THREE.SphereGeometry(radius * 0.23, 16, 12), light(), false);
  spark.position.set(-radius * 0.34, radius * 0.42, radius * 0.5);
  spark.scale.z = 0.4;
  const spark2 = mesh(new THREE.SphereGeometry(radius * 0.1, 12, 8), light(), false);
  spark2.position.set(radius * 0.32, -radius * 0.38, radius * 0.52);
  spark2.scale.z = 0.4;
  ball.add(bead, spark, spark2);
  const crease = mesh(new THREE.TorusGeometry(radius * 0.92, radius * 0.13, 10, 28, Math.PI * 0.76), matte(tint, 0.6), false);
  crease.rotation.z = Math.PI * 1.12;
  crease.position.set(0, radius * 0.42, radius * 0.4);
  object.add(ball, crease);
  return {
    object,
    set(gx, gy, lid) {
      ball.position.set(gx * radius * 0.2, gy * radius * 0.17, 0);
      ball.scale.y = 1 - lid * 0.9;
      ball.visible = lid < 0.8;
      crease.visible = !ball.visible;
    },
  };
}

/** A pale eye under a heavy lid, for a dark coat. */
export function liddedEye(radius: number, lidColor: string, open = 0.5): Eye {
  const object = new THREE.Group();
  const ball = mesh(new THREE.SphereGeometry(radius, 36, 28), new THREE.MeshPhysicalMaterial({ color: '#fbf6ea', roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.15 }), false);
  const iris = new THREE.Group();
  const pupil = mesh(new THREE.SphereGeometry(radius * 0.6, 28, 20), glossy('#14171d'), false);
  pupil.scale.z = 0.3;
  pupil.position.z = radius * 0.9;
  const spark = mesh(new THREE.SphereGeometry(radius * 0.17, 12, 10), light(), false);
  spark.position.set(-radius * 0.2, radius * 0.16, radius * 1.05);
  iris.add(pupil, spark);
  const lidMesh = mesh(new THREE.SphereGeometry(radius * 1.13, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: lidColor, roughness: 0.95, side: THREE.DoubleSide }), false);
  object.add(ball, iris, lidMesh);
  return {
    object,
    set(gx, gy, lid) {
      iris.rotation.set(-gy * 0.34 + 0.08, gx * 0.42, 0);
      const drop = Math.min(1, 1 - open + lid - Math.max(0, gy) * 0.25);
      lidMesh.rotation.x = THREE.MathUtils.lerp(-0.6, 0.95, drop);
    },
  };
}

/** A small stitched smile. */
export function smile(width: number, tint: string, thickness = 0.0075) {
  const arc = Math.PI * 0.62;
  const m = mesh(new THREE.TorusGeometry(width / (2 * Math.sin(arc / 2)), thickness, 10, 32, arc), matte(tint, 0.7), false);
  m.geometry.rotateZ(-Math.PI / 2 - arc / 2);
  m.geometry.translate(0, width / (2 * Math.tan(arc / 2)), 0);
  return m;
}
