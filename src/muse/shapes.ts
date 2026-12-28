import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type SurfaceFn = (direction: THREE.Vector3) => THREE.Vector3;
/** Colour and pile length (0..1) at a point on the skin. */
export type CoatFn = (point: THREE.Vector3, direction: THREE.Vector3) => { color: THREE.Color; pile?: number };

/** A closed soft body described by "how far out is the skin in this direction". */
export function blob(surface: SurfaceFn, coat: CoatFn, detail = 14): THREE.BufferGeometry {
  const raw = new THREE.IcosahedronGeometry(1, detail);
  raw.deleteAttribute('uv');
  raw.deleteAttribute('normal');
  const geometry = mergeVertices(raw, 1e-5);
  const position = geometry.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(position.count * 3);
  const pile = new Float32Array(position.count);
  const d = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    d.fromBufferAttribute(position, i).normalize();
    const p = surface(d.clone());
    const c = coat(p, d);
    position.setXYZ(i, p.x, p.y, p.z);
    c.color.toArray(colors, i * 3);
    pile[i] = c.pile ?? 1;
  }
  geometry.setAttribute('aRest', new THREE.BufferAttribute(new Float32Array(position.array), 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aPile', new THREE.BufferAttribute(pile, 1));
  geometry.computeVertexNormals();
  return geometry;
}

export interface LimbOptions {
  length: number;
  /** Radius from root (0) to tip (1). Ends are rounded automatically. */
  radius: (t: number) => number;
  coat: (t: number) => { color: THREE.Color; pile?: number };
  segments?: number;
  sides?: number;
}

/** A soft tube that follows a cubic curve, so a limb is posed by its end points. */
export class Limb {
  readonly geometry = new THREE.BufferGeometry();
  readonly points = [0, 1, 2, 3].map(() => new THREE.Vector3());
  private rings: { t: number; r: number }[] = [];
  private sides: number;

  constructor(o: LimbOptions) {
    const segments = o.segments ?? 26;
    this.sides = o.sides ?? 18;
    const rest: number[] = [], color: number[] = [], pile: number[] = [], index: number[] = [];
    for (let i = 0; i <= segments; i++) {
      const t = 0.5 - 0.5 * Math.cos((Math.PI * i) / segments);
      let r = o.radius(t);
      const end = Math.min(t, 1 - t) * o.length;
      if (end < r) r *= Math.sqrt(Math.max(0, 1 - (1 - end / r) ** 2));
      this.rings.push({ t, r: Math.max(r, 5e-4) });
      const c = o.coat(t);
      for (let s = 0; s < this.sides; s++) {
        const a = (s / this.sides) * Math.PI * 2;
        rest.push(Math.cos(a) * r + 3, t * o.length, Math.sin(a) * r);
        color.push(c.color.r, c.color.g, c.color.b);
        pile.push(c.pile ?? 1);
        if (i < segments) {
          const n = (s + 1) % this.sides, a0 = i * this.sides + s, a1 = i * this.sides + n, b0 = a0 + this.sides, b1 = a1 + this.sides;
          index.push(a0, b0, a1, a1, b0, b1);
        }
      }
    }
    const g = this.geometry;
    g.setIndex(index);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rest.length), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(rest.length), 3));
    g.setAttribute('aRest', new THREE.Float32BufferAttribute(rest, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    g.setAttribute('aPile', new THREE.Float32BufferAttribute(pile, 1));
  }

  /** Rebuild the skin after moving `points`. */
  update() {
    const [p0, p1, p2, p3] = this.points;
    const position = this.geometry.attributes.position as THREE.BufferAttribute;
    const tangent = new THREE.Vector3(), prev = new THREE.Vector3(), c = new THREE.Vector3();
    const side = new THREE.Vector3(), up = new THREE.Vector3(), q = new THREE.Quaternion();
    let v = 0;
    this.rings.forEach(({ t, r }, i) => {
      const u = 1 - t;
      c.set(0, 0, 0).addScaledVector(p0, u * u * u).addScaledVector(p1, 3 * u * u * t).addScaledVector(p2, 3 * u * t * t).addScaledVector(p3, t * t * t);
      tangent.set(0, 0, 0)
        .addScaledVector(p0, -u * u).addScaledVector(p1, u * u - 2 * u * t)
        .addScaledVector(p2, 2 * u * t - t * t).addScaledVector(p3, t * t);
      if (tangent.lengthSq() < 1e-10) tangent.copy(p3).sub(p0);
      tangent.normalize();
      if (i === 0) side.set(0, 0, 1).cross(tangent).lengthSq() > 0.01 ? side.normalize() : side.set(1, 0, 0).cross(tangent).normalize();
      else side.applyQuaternion(q.setFromUnitVectors(prev, tangent));
      prev.copy(tangent);
      up.copy(tangent).cross(side);
      for (let s = 0; s < this.sides; s++) {
        const a = (s / this.sides) * Math.PI * 2, x = Math.cos(a) * r, y = -Math.sin(a) * r;
        position.setXYZ(v++, c.x + side.x * x + up.x * y, c.y + side.y * x + up.y * y, c.z + side.z * x + up.z * y);
      }
    });
    position.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }
}

export const color = (hex: string) => new THREE.Color(hex);
export const mixColor = (a: THREE.Color, b: THREE.Color, t: number) => a.clone().lerp(b, THREE.MathUtils.clamp(t, 0, 1));
export const smooth = THREE.MathUtils.smoothstep;
/** 1 inside an ellipse on the front of a form, fading to 0 at its edge. */
export const patch = (x: number, y: number, rx: number, ry: number, soft = 0.25) => 1 - smooth(Math.hypot(x / rx, y / ry), 1 - soft, 1 + soft);
