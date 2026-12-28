import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, add = false) =>
  new THREE.ShaderMaterial({ vertexShader, fragmentShader: `varying vec2 vUv;\n${fragmentShader}`, uniforms, depthTest: false, depthWrite: false, ...(add && { blending: THREE.AdditiveBlending, transparent: true }) });
const target = (w: number, h: number) => new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), { type: THREE.HalfFloatType, depthBuffer: false });

const LEVELS = 6, SQUEEZE = 5;

/**
 * What happens between the street and the eye. Bright light spreads (bloom), smears sideways (the stretched
 * lenses films are shot on), falls in shafts, and shows up the dust on the visor. The same light then falls
 * on the inside of the helmet, whose picture is stored as four separate lights so it can be relit here.
 */
export function createLens(renderer: THREE.WebGLRenderer, plate: { light: THREE.Texture; tint: THREE.Texture; mask: THREE.Texture }, dirt: THREE.Texture) {
  const quad = new FullScreenQuad(), t = <T,>(value: T) => ({ value });
  let down: THREE.WebGLRenderTarget[] = [], thin: THREE.WebGLRenderTarget[] = [], shaft = target(1, 1), scene = target(1, 1);
  const pick = pass(`uniform sampler2D uMap; uniform vec2 uPx; void main() { vec3 s = vec3(0.); float w = 0.;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec3 c = min(texture2D(uMap, vUv + vec2(x, y) * uPx).rgb, vec3(60.)); float l = max(c.r, max(c.g, c.b)), k = 1. / (1. + l); s += c * smoothstep(.55, 1.6, l) * k; w += k; }
    gl_FragColor = vec4(s / w, 1.); }`, { uMap: t<THREE.Texture | null>(null), uPx: t(new THREE.Vector2()) });
  const shrink = pass(`uniform sampler2D uMap; uniform vec2 uPx; void main() { vec3 s = texture2D(uMap, vUv).rgb * 4.;
    for (int i = 0; i < 4; i++) { vec2 o = vec2(i % 2 == 0 ? -1. : 1., i < 2 ? -1. : 1.) * uPx; s += texture2D(uMap, vUv + o).rgb; } gl_FragColor = vec4(s / 8., 1.); }`, { uMap: t<THREE.Texture | null>(null), uPx: t(new THREE.Vector2()) });
  const grow = pass(`uniform sampler2D uMap; uniform vec2 uPx; uniform float uK; void main() { vec3 s = vec3(0.);
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) s += texture2D(uMap, vUv + vec2(x, y) * uPx).rgb * float((2 - abs(x)) * (2 - abs(y))); gl_FragColor = vec4(s / 16. * uK, 1.); }`, { uMap: t<THREE.Texture | null>(null), uPx: t(new THREE.Vector2()), uK: t(1) }, true);
  // Halving only the width each time stretches a point into a line.
  const squeeze = pass('uniform sampler2D uMap; uniform float uX; void main() { vec3 s = vec3(0.); float a = 0.; for (int i = -3; i <= 3; i++) { float w = 1. - abs(float(i)) / 4.; s += texture2D(uMap, vUv + vec2(float(i) * uX, 0.)).rgb * w; a += w; } gl_FragColor = vec4(s / a, 1.); }', { uMap: t<THREE.Texture | null>(null), uX: t(0) });
  const rays = pass(`uniform sampler2D uMap; uniform vec2 uSun; uniform float uOn; void main() { vec2 d = (uSun - vUv) / 40. * .9, p = vUv + d * fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5); vec3 s = vec3(0.); float k = 1.;
    for (int i = 0; i < 40; i++) { s += min(texture2D(uMap, p).rgb, vec3(3.)) * k; k *= .955; p += d; } gl_FragColor = vec4(s / 40. * uOn, 1.); }`, { uMap: t<THREE.Texture | null>(null), uSun: t(new THREE.Vector2()), uOn: t(0) });

  const uniforms = {
    uScene: t<THREE.Texture | null>(null), uBloom: t<THREE.Texture | null>(null), uWide: t<THREE.Texture | null>(null), uStreak: t<THREE.Texture | null>(null), uShaft: t<THREE.Texture | null>(null),
    uLight: t(plate.light), uTint: t(plate.tint), uMask: t(plate.mask), uDirt: t(dirt), uShift: t(new THREE.Vector2()), uAspect: t(1.6), uTime: t(0), uOpen: t(0), uDim: t(1), uPower: t(0), uBare: t(0), uSide: t(0), uMiddle: t(0), uEdge: t(0.6),
  };
  const finish = pass(`uniform sampler2D uScene, uBloom, uWide, uStreak, uShaft, uLight, uTint, uMask, uDirt; uniform vec2 uShift; uniform float uAspect, uTime, uOpen, uDim, uPower, uBare, uSide, uMiddle, uEdge;
    float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    vec3 film(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
    /** Two armoured lids, cut like the opening itself. */
    float lids(vec2 p) { float y = abs(p.y) + abs(p.x) * .1, edge = uOpen * 1.35; return smoothstep(edge - .004, edge + .004, y + .02 * step(.5, fract(p.x * 5. + .25)) ); }
    void main() {
      vec2 p = vUv * 2. - 1.;
      // The visor is a curved pane: the view bends very slightly near its edge, and colours part there.
      float r2 = dot(p, p); vec2 bend = p * r2 * .006, uv = clamp((p + bend) * .5 + .5, .0005, .9995); vec2 ca = p * r2 * .00075;
      vec3 c = vec3(texture2D(uScene, uv + ca).r, texture2D(uScene, uv).g, texture2D(uScene, uv - ca).b);
      vec3 bloom = texture2D(uBloom, uv).rgb, streak = texture2D(uStreak, uv).rgb, shaft = texture2D(uShaft, uv).rgb, wide = texture2D(uWide, uv).rgb;
      float dust = texture2D(uDirt, uv * .98 + .01 + uShift * .3).r;
      c *= uDim;
      c += bloom * .035 + shaft * .5 + dot(streak, vec3(.4, .4, .2)) * vec3(.3, .5, .95) * .11;
      // Dust on the glass scatters whatever is bright.
      c += (bloom * .05 + wide * .16 + shaft * .4) * pow(dust, 1.8) * 1.5;
      // The pane tints itself where the words are, holding back bright things the most, so they can always be read.
      float side = uAspect < 1. ? smoothstep(.62, .46, vUv.y) : smoothstep(uEdge, uEdge - .12, uSide > 0. ? vUv.x : 1. - vUv.x) * abs(uSide);
      side = max(side, step(1., uAspect) * uMiddle * .94 * smoothstep(1.75, .35, length((vUv - .5) * vec2(2.7, 3.6)))) * (1. - uBare);
      vec3 held = c * .42 / (1. + dot(c, vec3(.3, .55, .15)) * 5.5); held = mix(held, dot(held, vec3(.3, .55, .15)) * vec3(.95, .99, 1.04), .16);
      c = mix(c, held, side);
      c *= 1. - .3 * smoothstep(.5, 1.7, r2);

      vec2 q = (p * .91 + uShift * .5) * .5 + .5; q = clamp(q, .001, .999);
      vec4 mask = texture2D(uMask, q); vec3 l = texture2D(uLight, q).rgb; l = l * l * 2.; float own = mask.r * mask.r * 2.; vec3 tint = texture2D(uTint, q).rgb * 2.6; float solid = mask.g * (1. - uBare);
      // The street itself lights the helmet: glare on the left falls on the right, and the other way round.
      vec3 left = (textureLod(uWide, vec2(.2, .55), 0.).rgb + textureLod(uWide, vec2(.32, .5), 0.).rgb) * 1.5 + .05, rightward = (textureLod(uWide, vec2(.8, .55), 0.).rgb + textureLod(uWide, vec2(.68, .5), 0.).rgb) * 1.5 + .05, ahead = textureLod(uWide, vec2(.5, .6), 0.).rgb * 1.2 + vec3(.05, .075, .095);
      vec3 metal = tint * (l.r * left * 1.5 + l.g * rightward * 1.5 + l.b * ahead * 1.7 + own * vec3(1., .62, .27) * .3 * uPower);
      float shut = lids(p) * (1. - uBare); vec3 lid = vec3(.012, .013, .015) * (1. + 2. * smoothstep(.03, .0, abs(abs(p.y) + abs(p.x) * .1 - uOpen * 1.35 - .012)) * vec3(1.6, 1., .5));
      c = mix(c, lid, shut);
      c = mix(c, metal + bloom * .015, solid);

      c = film(c * 1.05);
      // Grade: cool in the shadows, warm in the light.
      float y = dot(c, vec3(.3, .55, .15)); c = mix(c, c * mix(vec3(.88, 1., 1.1), vec3(1.05, 1., .92), smoothstep(.04, .55, y)), .8); c = mix(vec3(y), c, 1.08);
      c = pow(max(c, 0.), vec3(1. / 2.2));
      c += (rnd(gl_FragCoord.xy + fract(uTime) * 91.) - .5) * .026 * (1. - .6 * y);
      gl_FragColor = vec4(c, 1.);
    }`, uniforms);

  const run = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, clear = true) => { quad.material = m; renderer.setRenderTarget(to); if (clear) renderer.clear(); quad.render(renderer); };
  return {
    uniforms, rays: rays.uniforms, get scene() { return scene; },
    resize(w: number, h: number, samples: number) {
      for (const x of [...down, ...thin, shaft, scene]) x.dispose();
      scene = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples });
      down = Array.from({ length: LEVELS }, (_, i) => target(w / 2 ** (i + 1), h / 2 ** (i + 1)));
      thin = Array.from({ length: SQUEEZE }, (_, i) => target(w / 4 / 2 ** (i + 1), h / 4));
      shaft = target(w / 4, h / 4); uniforms.uAspect.value = w / h;
    },
    render() {
      const auto = renderer.autoClear; renderer.autoClear = false;
      pick.uniforms.uMap.value = scene.texture; pick.uniforms.uPx.value.set(1 / scene.width, 1 / scene.height); run(pick, down[0]);
      for (let i = 1; i < LEVELS; i++) { shrink.uniforms.uMap.value = down[i - 1].texture; shrink.uniforms.uPx.value.set(1 / down[i - 1].width, 1 / down[i - 1].height); run(shrink, down[i]); }
      squeeze.uniforms.uMap.value = down[1].texture;
      for (let i = 0; i < SQUEEZE; i++) { squeeze.uniforms.uX.value = 1 / (i ? thin[i - 1].width : down[1].width); run(squeeze, thin[i]); squeeze.uniforms.uMap.value = thin[i].texture; }
      rays.uniforms.uMap.value = down[2].texture; run(rays, shaft);
      for (let i = LEVELS - 2; i >= 0; i--) { grow.uniforms.uMap.value = down[i + 1].texture; grow.uniforms.uPx.value.set(1 / down[i + 1].width, 1 / down[i + 1].height); run(grow, down[i], false); }
      uniforms.uScene.value = scene.texture; uniforms.uBloom.value = down[0].texture; uniforms.uWide.value = down[LEVELS - 1].texture; uniforms.uStreak.value = thin[SQUEEZE - 1].texture; uniforms.uShaft.value = shaft.texture;
      run(finish, null); renderer.autoClear = auto;
    },
    dispose() { for (const x of [...down, ...thin, shaft, scene]) x.dispose(); for (const m of [pick, shrink, grow, squeeze, rays, finish]) m.dispose(); quad.dispose(); },
  };
}
