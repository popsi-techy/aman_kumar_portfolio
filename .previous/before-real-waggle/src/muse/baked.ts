import * as THREE from 'three';
import dayUrl from './textures/light-day.webp';
import nightUrl from './textures/light-night.webp';
import oakUrl from './textures/oak.webp';
import oakSurfaceUrl from './textures/oak-surface.webp';
import plasterUrl from './textures/plaster-surface.webp';

/**
 * Light that never changes is worked out ahead of time by tools/bake.mjs, which
 * follows it as it bounces round the room, and is kept in two pictures: day and
 * evening. Only the sun, which Waggle can block, is worked out live.
 */
export const ATLAS = { width: 1024, height: 768 };
/** Brightest value each picture can hold. */
export const RANGE = { day: 4, night: 9 };

const load = async (url: string, colour: boolean, tile: boolean) => {
  const t = await new THREE.TextureLoader().loadAsync(url);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  if (tile) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
};
export const textures = {} as Record<'day' | 'night' | 'oak' | 'oakSurface' | 'plaster', THREE.Texture>;
export async function loadTextures() {
  const [day, night, oak, oakSurface, plaster] = await Promise.all([load(dayUrl, true, false), load(nightUrl, true, false), load(oakUrl, true, true), load(oakSurfaceUrl, false, true), load(plasterUrl, false, true)]);
  // The light pictures hold unrelated patches side by side, which mipmaps would mix.
  for (const t of [day, night]) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.channel = 1; }
  Object.assign(textures, { day, night, oak, oakSurface, plaster });
}

/** Packs patches in rows, always in the same order, so the pictures stay valid. */
const pen = { x: 0, y: 0, row: 0, left: 0 };
export function resetAtlas() { Object.assign(pen, { x: 0, y: 0, row: 0, left: 0 }); }
/** `aside` stacks what follows to the right of this patch, for as long as it is tall. */
export function patchOf(w: number, h: number, density: number, aside = false) {
  const pw = Math.max(4, Math.ceil(w * density)) + 4, ph = Math.max(4, Math.ceil(h * density)) + 4;
  if (pen.x + pw > ATLAS.width) { pen.x = pen.left; pen.y += pen.row; pen.row = 0; }
  const at = { x: pen.x, y: pen.y };
  if (aside) pen.left = pen.x = pw;
  else { pen.x += pw; pen.row = Math.max(pen.row, ph); }
  if (at.y + ph > ATLAS.height) console.warn('Baked light: no room left in the picture');
  return (u: number, v: number) => [(at.x + 2 + u * (pw - 4)) / ATLAS.width, (at.y + 2 + v * (ph - 4)) / ATLAS.height] as const;
}
export function newRow() { pen.y += pen.row; pen.row = 0; pen.x = pen.left = 0; }

/** Give a geometry its place in the pictures: one patch per side, using the uv it came with. */
export function lay(geometry: THREE.BufferGeometry, sides: [number, number][], density: number, aside = false) {
  const uv = geometry.attributes.uv, out = new Float32Array(uv.count * 2), per = uv.count / sides.length;
  sides.forEach(([w, h], s) => {
    const place = patchOf(w, h, density, aside);
    for (let i = s * per; i < (s + 1) * per; i++) out.set(place(THREE.MathUtils.clamp(uv.getX(i), 0, 1), THREE.MathUtils.clamp(uv.getY(i), 0, 1)), i * 2);
  });
  geometry.setAttribute('uv1', new THREE.BufferAttribute(out, 2));
  return geometry;
}

export const evening = { value: 0 };
const begin = THREE.ShaderChunk.lights_fragment_begin
  // Every lamp is in the pictures already. The sun is not.
  .replace('getPointLightInfo( pointLight, geometryPosition, directLight );', '$& directLight.color = vec3( 0. );')
  .replace('getDirectionalLightInfo( directionalLight, directLight );', '$& if ( UNROLLED_LOOP_INDEX > 0 ) directLight.color = vec3( 0. );');
const maps = `
  // Kept as square roots, which leaves more steps for the dark end.
  vec3 day = texture2D( lightMap, vLightMapUv ).rgb, dusk = texture2D( bakedNight, vLightMapUv ).rgb;
  irradiance = mix( day * day * ${RANGE.day.toFixed(1)}, dusk * dusk * ${RANGE.night.toFixed(1)}, bakedEvening );
  // Corners the light cannot reach have little to reflect either.
  float open = clamp( dot( irradiance, vec3( .3, .5, .2 ) ) / mix( 1.6, .5, bakedEvening ), 0., 1. );
  radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * open;
  #ifdef USE_CLEARCOAT
    clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness ) * open;
  #endif`;
/** Light a material from the pictures instead of the live lamps. */
export function baked<M extends THREE.MeshStandardMaterial>(material: M): M {
  material.lightMap = textures.day;
  material.dithering = true;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.bakedNight = { value: textures.night };
    shader.uniforms.bakedEvening = evening;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D bakedNight; uniform float bakedEvening;')
      .replace('#include <lights_fragment_begin>', begin)
      .replace('#include <lights_fragment_maps>', maps);
  };
  material.customProgramCacheKey = () => 'baked';
  return material;
}
