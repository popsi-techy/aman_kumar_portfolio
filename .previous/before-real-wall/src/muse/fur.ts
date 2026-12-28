import * as THREE from 'three';

/**
 * Shell fur: the same skin is drawn in a stack of layers, each a little further
 * out, and strands are cut from the layers with noise. The noise is read at the
 * skin's rest position, so pile stays rooted when a limb bends.
 */
export interface FurOptions {
  /** Pile length in scene units. */
  length: number;
  /** Strands per unit. Lower is chunkier. */
  density?: number;
  shells?: number;
  /** How far tips sag, relative to length. */
  droop?: number;
  /** 0 = brushed, 1 = tousled. */
  tousle?: number;
  /** Brightness at the root, which reads as occlusion inside the pile. */
  rootShade?: number;
  rim?: THREE.ColorRepresentation;
  rimStrength?: number;
  /** Balls in world space (centre, radius) that lean on this coat: the pile lies flat under them and the light stays out. */
  press?: { value: THREE.Vector4[] };
}

const pressed = (n: number) => /* glsl */ `
uniform vec4 uPress[${n}];
/** x: how flat the pile is left, y: how much light still gets in. */
vec2 lean(vec3 at) { float d = 9.; for (int i = 0; i < ${n}; i++) d = min(d, distance(at, uPress[i].xyz) - uPress[i].w); return vec2(mix(.06, 1., smoothstep(-.01, .075, d)), mix(.42, 1., smoothstep(-.02, .17, d))); }`;

/** A block of random values, repeating every 64 strands. Reading it is far cheaper than working noise out per pixel. */
let block: THREE.Data3DTexture | undefined;
function strands() {
  if (block) return block;
  const data = new Uint8Array(64 ** 3);
  let seed = 9;
  for (let i = 0; i < data.length; i++) data[i] = ((seed = (seed * 16807) % 2147483647) / 2147483647) * 255.99;
  block = new THREE.Data3DTexture(data, 64, 64, 64);
  block.format = THREE.RedFormat;
  block.minFilter = block.magFilter = THREE.LinearFilter;
  block.wrapS = block.wrapT = block.wrapR = THREE.RepeatWrapping;
  block.unpackAlignment = 1;
  block.needsUpdate = true;
  return block;
}

const NOISE = /* glsl */ `
uniform highp sampler3D uStrands;
float furNoise(vec3 p){ vec3 i = floor(p), f = fract(p); return texture(uStrands, (i + f*f*(3.-2.*f) + .5) / 64.).r; }
const mat3 furTurn = mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6);
`;

/** Outermost first for early depth rejection; alternate layers first so half the stack is still a full coat. */
function shellOrder(n: number) {
  const outerFirst = Array.from({ length: n }, (_, i) => (n - i) / n);
  return [...outerFirst.filter((_, i) => i % 2 === 0), ...outerFirst.filter((_, i) => i % 2 === 1)];
}

/** Halve the layers for small placements, where they are thinner than a pixel. */
export function setFurDetail(root: THREE.Object3D, full: boolean) {
  root.traverse((o) => {
    if (o.userData.shells) ((o as THREE.Mesh).geometry as THREE.InstancedBufferGeometry).instanceCount = full ? o.userData.shells : Math.ceil(o.userData.shells / 2);
  });
}

/**
 * Soften strand edges with the multisample buffer, so tips taper instead of stepping.
 * Only against a solid background: the picture's own alpha is left as it was.
 */
export function taper(material: THREE.Material) {
  if (!material.customProgramCacheKey().startsWith('muse-fur')) return;
  Object.assign(material, { alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  material.needsUpdate = true;
}

export function furMesh(skin: THREE.BufferGeometry, options: FurOptions): THREE.Group {
  const o = { density: 46, shells: 20, droop: 0.35, tousle: 0.5, rootShade: 0.5, rim: '#ffffff', rimStrength: 0.16, ...options };
  const group = new THREE.Group();

  // Solid skin: closes gaps between strands and is the only shadow caster.
  const skinMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  skinMaterial.defines = { ...skinMaterial.defines, FUR: '' };
  const n = o.press?.value.length ?? 0;
  skinMaterial.customProgramCacheKey = () => `muse-skin-${n}`;
  skinMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uRoot = { value: o.rootShade }; shader.uniforms.uStrands = { value: strands() }; if (n) shader.uniforms.uPress = o.press!;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute float aPile; attribute vec3 aRest; uniform float uRoot; varying float vPile; varying vec3 vRest;${n ? pressed(n) : ''}`)
      .replace('#include <color_vertex>', `#include <color_vertex>\nvPile = aPile; vRest = aRest; vColor.rgb *= mix(1., uRoot, smoothstep(.15, .7, aPile));${n ? 'vColor.rgb *= mix(vec3(.5, .3, .16), vec3(1.), smoothstep(.35, 1., lean((modelMatrix * vec4(position, 1.)).xyz).y));' : ''}`);
    // Bare skin is velvet: a short nap that catches light at the edges, over something light sinks into.
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vPile; varying vec3 vRest; ${NOISE}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float nap = 1. - smoothstep(.1, .4, vPile); vec3 nq = furTurn * vRest * 210.;
        normal = normalize(normal + (vec3(furNoise(nq), furNoise(nq + 7.), furNoise(nq + 13.)) - .5) * .045 * nap);`)
      .replace('#include <opaque_fragment>', `
        float edge = 1. - saturate(dot(normalize(normal), normalize(vViewPosition)));
        outgoingLight += diffuseColor.rgb * vec3(1., .9, .76) * edge * edge * .16 * nap * (.3 + dot(outgoingLight, vec3(.33)));
        #if NUM_DIR_LIGHTS > 0
          float turnAway = dot(normalize(normal), directionalLights[0].direction);
          outgoingLight += diffuseColor.rgb * directionalLights[0].color * vec3(.05, .014, .006) * smoothstep(-.35, .08, turnAway) * smoothstep(.5, .08, turnAway) * nap;
        #endif
        #include <opaque_fragment>`);
  };
  const base = new THREE.Mesh(skin, skinMaterial);
  base.castShadow = true;
  base.receiveShadow = true;
  base.frustumCulled = false;
  base.renderOrder = 1; // after the fur, which hides nearly all of it

  const shells = new THREE.InstancedBufferGeometry();
  shells.index = skin.index;
  for (const [name, attribute] of Object.entries(skin.attributes)) shells.setAttribute(name, attribute);
  shells.setAttribute('aShell', new THREE.InstancedBufferAttribute(new Float32Array(shellOrder(o.shells)), 1));
  shells.instanceCount = o.shells;

  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.defines = { ...material.defines, FUR: '' };
  material.customProgramCacheKey = () => `muse-fur-${n}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uLength: { value: o.length }, uDroop: { value: o.droop }, uTousle: { value: o.tousle }, uDensity: { value: o.density },
      uRoot: { value: o.rootShade }, uRim: { value: new THREE.Color(o.rim) }, uRimStrength: { value: o.rimStrength }, uStrands: { value: strands() }, ...(n && { uPress: o.press }),
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aRest; attribute float aPile; attribute float aShell;
        uniform float uLength, uDroop, uTousle; varying vec3 vRest, vComb; varying float vShell, vPile, vOpen;${n ? pressed(n) : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vRest = aRest; vShell = aShell; vPile = aPile;
        float pile = uLength * aPile; vOpen = 1.;
        ${n ? 'vec2 leant = lean((modelMatrix * vec4(position, 1.)).xyz); pile *= leant.x; vOpen = leant.y;' : ''}
        vec3 lay = sin(aRest.yzx * 8. + aRest.zxy * 5.) * uTousle;
        transformed += objectNormal * aShell * pile + (lay * .55 - vec3(0., uDroop, 0.)) * aShell * aShell * pile;
        // Which way the hair lies here, for the sheen along it.
        vComb = normalMatrix * (objectNormal * .5 + lay * .5 + vec3(0., -.75, 0.) + objectNormal * objectNormal.y * .75);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uDensity, uRoot, uRimStrength; uniform vec3 uRim; varying vec3 vRest, vComb; varying float vShell, vPile, vOpen; ${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vPile < .04) discard; // bare skin
        vec3 q = furTurn * vRest;
        float strand = smoothstep(.2, .84, furNoise(q * uDensity) * .72 + furNoise(q * uDensity * 2.3 + 5.) * .3);
        float lock = furNoise(q * uDensity * .16 + 9.);
        float reach = strand * mix(.72, 1.1, lock);
        #ifdef ALPHA_TO_COVERAGE
          diffuseColor.a = clamp((reach - vShell) / max(fwidth(reach), .02) + .5, 0., 1.);
          if (diffuseColor.a < .1) discard;
        #else
          if (reach < vShell) discard;
        #endif
        // Short pile has less depth to shade, so faces stay clean.
        diffuseColor.rgb *= mix(1., mix(uRoot * .82, 1.1, pow(vShell, .8)) * mix(.94, 1.04, lock) * mix(.9, 1.04, strand), mix(.35, 1., vPile));
        // Deeper and redder at the root, sun-bleached at the tip, and no two locks quite the same.
        float tuft = furNoise(q * 7. + 3.);
        diffuseColor.rgb *= mix(vec3(.86, .66, .48), vec3(1.04, 1.03, 1.), smoothstep(0., .75, vShell)) * mix(.86, 1.08, tuft) * mix(vec3(.5, .3, .16), vec3(1.), smoothstep(.35, 1., vOpen));`)
      .replace('#include <opaque_fragment>', `
        float graze = 1. - saturate(dot(normalize(normal), normalize(vViewPosition)));
        outgoingLight += uRim * graze * graze * graze * uRimStrength * vShell * vOpen;
        #if NUM_DIR_LIGHTS > 1
          // Hair shines along its length in two bands: a pale one off the surface, and a wider one the colour of the hair.
          vec3 toEye = normalize(vViewPosition), sunDir = directionalLights[0].direction, comb = normalize(vComb);
          float reached = clamp(dot(reflectedLight.directDiffuse, vec3(1.)) / max(1e-4, dot(diffuseColor.rgb * directionalLights[0].color, vec3(RECIPROCAL_PI))), 0., 1.);
          // Light that gets into the coat comes back out warmer, so its shadows glow instead of greying.
          outgoingLight *= mix(vec3(1.16, .9, .62), vec3(1.), reached);
          vec3 halfway = normalize(sunDir + toEye);
          float a1 = dot(comb, halfway), a2 = dot(normalize(comb + normal * .22), halfway);
          float pale = pow(1. - a1 * a1, 42.), deep = pow(1. - a2 * a2, 9.), out2 = vShell * vShell * (.35 + strand);
          outgoingLight += directionalLights[0].color * RECIPROCAL_PI * reached * out2 * (vec3(1., .95, .86) * pale * .055 + diffuseColor.rgb * deep * .34);
          // Light from behind comes through the tips.
          float behind = pow(saturate(dot(toEye, -directionalLights[1].direction) * .6 + .4), 2.) * saturate(dot(normal, directionalLights[1].direction) + .55);
          outgoingLight += directionalLights[1].color * (diffuseColor.rgb * .8 + .06) * behind * graze * graze * vShell * vOpen * .55;
        #endif
        #include <opaque_fragment>`);
  };
  const pile = new THREE.Mesh(shells, material);
  pile.userData.shells = o.shells;
  pile.receiveShadow = true;
  pile.frustumCulled = false;

  group.add(base, pile);
  return group;
}
