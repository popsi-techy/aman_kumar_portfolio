import * as THREE from 'three';

export const matte = (c: string, roughness = 0.75) => new THREE.MeshStandardMaterial({ color: c, roughness });
export const satin = (c: string) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.5 });
export const glossy = (c: string) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 });

export function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, shadow = true) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  return m;
}
