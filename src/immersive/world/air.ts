import * as THREE from 'three';

/** Low sun at the far end of the street, a little to the right: nearly everything is seen against the light. */
export const SUN = new THREE.Vector3(0.115, 0.098, -1).normalize();
const v3 = (v: THREE.Vector3) => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;

/**
 * Unevenness for everything out there, worked out once and looked up: red is soft blobs (64 across), green is the same
 * at five sizes added together (16 across). Written as formulas, it took the shaders most of a minute to prepare.
 */
function noiseTexture() {
  const N = 512, data = new Uint8Array(N * N * 4), cells = (n: number) => { const a = Float32Array.from({ length: n * n }, () => Math.random()); return (x: number, y: number) => { const X = (x / N) * n, Y = (y / N) * n, i = Math.floor(X), j = Math.floor(Y), f = X - i, g = Y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), q = (p: number, r: number) => a[(r % n) * n + (p % n)]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; }; };
  const fine = cells(64), sizes = [16, 32, 64, 128, 256].map(cells);
  for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o += 4) { data[o] = fine(x, y) * 255; let sum = 0, a = 0.5; for (const f of sizes) { sum += a * f(x, y); a /= 2; } data[o + 1] = sum * 255; data[o + 3] = 255; }
  const t = new THREE.DataTexture(data, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
const NOISE = { value: noiseTexture() };
export const noise = /* glsl */ `
uniform sampler2D uNoise;
float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float n2(vec2 p) { return textureLod(uNoise, p / 64., 0.).r; }
float fbm(vec2 p) { return textureLod(uNoise, p / 16., 0.).g; }`;

/** Dusk after a fire: teal overhead, copper towards the sun, smoke across it. */
export const sky = /* glsl */ `
const vec3 SUN = ${v3(SUN)};
vec3 haze(vec3 d) {
  float s = max(dot(normalize(vec3(d.x, d.y * .6, d.z)), SUN), 0.);
  return mix(vec3(.048, .082, .1), vec3(.3, .15, .07), pow(s, 7.)) + vec3(1.5, .6, .19) * pow(s, 60.) * .7;
}
vec3 skyAt(vec3 d) {
  float h = max(d.y, 0.), s = max(dot(d, SUN), 0.);
  vec3 c = mix(haze(vec3(d.x, .03, d.z)), vec3(.03, .075, .115), 1. - exp(-h * 4.2));
  c += vec3(1.9, .82, .3) * pow(s, 90.) * .8 + vec3(1.1, .45, .16) * pow(s, 14.) * .22;
  vec2 q = d.xz / (h + .16);
  float w = fbm(q * .9 + vec2(3., 1.)), t = smoothstep(.42, .78, w) * smoothstep(0., .1, h);
  // Smoke is dark in the middle and lit where it thins out towards the sun.
  vec3 smoke = mix(vec3(.035, .045, .055), vec3(1.25, .5, .19), pow(s, 5.) * (1. - smoothstep(.45, .7, w)) + .06);
  c = mix(c, smoke, t * .8);
  c += vec3(90., 52., 24.) * smoothstep(.99972, .99986, dot(d, SUN)) * (1. - t * .6);
  return c;
}`;

/** Everything out there is seen through the same dusty air, brighter towards the sun and thicker near the ground. */
export const AIR = { value: 0.0052 };
export const airPart = /* glsl */ `
uniform float uAir;
vec3 throughAir(vec3 c, vec3 at) {
  vec3 v = at - cameraPosition; float d = length(v); vec3 dir = v / d;
  float k = .05, rise = v.y * k, thick = exp(-max(cameraPosition.y, 0.) * k) * (abs(rise) > .001 ? (1. - exp(-rise)) / rise : 1.);
  return mix(haze(dir), c, exp(-d * uAir * thick));
}`;
/**
 * A sea of cloud under the flight, 0 when you are down in the street. Real 3D cloud costs too much here, so it is a rolling
 * surface that each line of sight walks down into; whatever lies deeper fades away softly. It is worked out for the
 * sky, and again inside the towers' own material, which is why they sink into it with no hard edge.
 */
export const SEA = { value: 1 }, DRIFT = { value: 0 }, CLOUDS = 62;
/** Cloud has no hard top. Just above it the mist thins out with height, near things clearing first, so you never pop out of it. */
const veil = /* glsl */ `
vec3 cloudSea(vec3 c, vec3 at) {
  c = seaOnly(c, at);
  float y = cameraPosition.y, thin = clamp((94. - y) / 28., 0., 1.), thick = .075 * thin * thin * thin * thin * smoothstep(52., 68., y);
  if (thick <= 0.) return c;
  vec3 v = at - cameraPosition; float L = length(v); vec3 d = v / L; float far = min(L, 700.); if (d.y > 0.) far = min(far, (94. - y) / max(d.y, .02));
  return mix(mix(haze(d), vec3(.26, .17, .12), .5), c, exp(-far * thick));
}`;
export const seaPart = /* glsl */ `
uniform float uSea, uDrift;
float swell(vec2 p) { vec2 q = p + vec2(uDrift * .8, uDrift * 1.6); float a = fbm(q / 58.), b = fbm(q / 17. + 7.); return (a - .48) * 46. + (abs(b - .5) * -2. + .3) * 7.; }
vec3 seaOnly(vec3 c, vec3 at) {
  if (uSea <= .001) return c;
  vec3 v = at - cameraPosition; float L = length(v), t = 0.; vec3 d = v / L;
  const float top = ${CLOUDS.toFixed(1)}, tall = 15.;
  float above = cameraPosition.y - top - tall;
  if (above > 0.) { if (d.y > -.004) return c; t = above / -d.y; if (t > L) return c; }
  float calm = exp(-t * .0014), stride = min(2. * tall / max(-d.y, .02), 260.) / 11., last = t, diff = 1., was = 1.;
  vec3 p = cameraPosition + d * t;
  for (int i = 0; i < 12; i++) { p = cameraPosition + d * t; diff = p.y - top - clamp(swell(p.xz) * calm, -tall, tall); if (diff < 0. || t > L) break; was = diff; last = t; t += stride; }
  if (diff < 0. && t > last) t = mix(last, t, was / (was - diff));
  if (t > L) return c;
  p = cameraPosition + d * t;
  float under = L - t; if (d.y > .0) under = min(under, max(0., top + tall - cameraPosition.y) / max(d.y, .02));
  float cover = (1. - exp(-under * .075)) * uSea; if (cover < .004) return c;
  float e = 5. + t * .012, h = swell(p.xz) * calm, hx = swell(p.xz + vec2(e, 0.)) * calm, hz = swell(p.xz + vec2(0., -e)) * calm;
  vec3 n = normalize(vec3(h - hx, e, hz - h)); float s = max(dot(normalize(vec3(d.x, d.y * .35, d.z)), SUN), 0.);
  // Seen against the light: hollows are blue-grey, crests let the sun through and burn at the rim.
  float crest = clamp((p.y - top) / tall * .6 + .45, 0., 1.), lit = clamp(dot(n, normalize(SUN + vec3(0., .16, 0.))) * 1.5 + .12, 0., 1.), rim = pow(crest, 3.) * pow(s, 5.);
  vec3 cloud = mix(vec3(.052, .072, .092), vec3(.115, .118, .125), crest) + vec3(1., .43, .16) * lit * (.16 + .62 * crest * pow(s, 2.)) + vec3(1.5, .74, .32) * rim * .5;
  cloud = mix(haze(normalize(vec3(d.x, .02, d.z))) * 1.05, cloud, exp(-t * .0021));
  // Inside the cloud there is no surface to see, only lit mist.
  cloud = mix(mix(haze(d), vec3(.26, .17, .12), .5), cloud, smoothstep(2., 45., t));
  return mix(c, cloud, cover);
}${veil}`;
/** The same cloud for things that only pass through it: a flat layer, with none of the cost. Shaders with the full version take far longer to prepare. */
const thinSea = /* glsl */ `
uniform float uSea, uDrift;
vec3 seaOnly(vec3 c, vec3 at) {
  if (uSea <= .001) return c;
  vec3 v = at - cameraPosition; float L = length(v), top = ${CLOUDS.toFixed(1)} + (fbm((at.xz + vec2(uDrift * .8, uDrift * 1.6)) / 58.) - .48) * 40., dy = v.y / L;
  float under = at.y < top ? (cameraPosition.y > top ? (top - at.y) / max(-dy, .02) : L) : (cameraPosition.y < top ? (top - cameraPosition.y) / max(dy, .02) : 0.);
  return mix(c, mix(haze(v / L), vec3(.26, .17, .12), .5), (1. - exp(-min(under, L) * .075)) * uSea);
}${veil}`;
type Edit = (shader: THREE.WebGLProgramParametersWithUniforms) => void;
export function air<T extends THREE.Material>(material: T, key = '', edit?: Edit, deep = false): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uAir: AIR, uNoise: NOISE, uSea: SEA, uDrift: DRIFT });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 airAt = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nairAt = instanceMatrix * airAt;\n#endif\nvAt = (modelMatrix * airAt).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt;\n${noise}\n${sky}\n${airPart}\n${deep ? seaPart : thinSea}`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = cloudSea(throughAir(gl_FragColor.rgb, vAt), vAt);');
    edit?.(shader);
  };
  material.customProgramCacheKey = () => `air-${key}`;
  return material;
}

export function createSky(renderer: THREE.WebGLRenderer) {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
    uniforms: { uNoise: NOISE, uSea: SEA, uDrift: DRIFT }, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; ${noise}\n${sky}\n${seaPart}\nvoid main() { vec3 d = normalize(vD); gl_FragColor = vec4(cloudSea(skyAt(d), cameraPosition + d * 5000.), 1.); }`,
  }));
  dome.frustumCulled = false; dome.renderOrder = -10;
  // The same sky, with a dark street under it, is what every surface reflects.
  const room = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer);
  room.add(new THREE.Mesh(new THREE.SphereGeometry(20, 64, 40), new THREE.ShaderMaterial({
    uniforms: { uNoise: NOISE }, side: THREE.BackSide, vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vD; ${noise}\n${sky}\nvoid main() { vec3 d = normalize(vD);
      // Rooflines on both sides of the street, so metal picks up a dark band with a bright one above it.
      float side = abs(d.x) / (abs(d.z) + .12), roof = (.34 + .3 * h21(floor(vec2(atan(d.x, d.z) * 7., 1.)))) * smoothstep(.12, .7, side);
      vec3 c = min(skyAt(d), vec3(14.));
      c = mix(c, haze(vec3(d.x, .05, d.z)) * .24, smoothstep(.02, -.02, d.y - roof));
      c = mix(c, vec3(.018, .02, .022) + haze(vec3(d.x, .05, d.z)) * .1, smoothstep(.02, -.04, d.y));
      gl_FragColor = vec4(c, 1.); }`,
  })));
  const environment = pmrem.fromScene(room, 0, 0.1, 50).texture;
  pmrem.dispose();
  return { dome, environment };
}

/** Embers and dust, drifting up the street and wrapping round the eye. */
export function createEmbers(count: number) {
  const g = new THREE.BufferGeometry(), at = new Float32Array(count * 3), seed = new Float32Array(count);
  for (let i = 0; i < count; i++) { at[i * 3] = Math.random() * 40; at[i * 3 + 1] = Math.random() * 14; at[i * 3 + 2] = Math.random() * 60; seed[i] = Math.random(); }
  g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const uniforms = { uTime: { value: 0 }, uScale: { value: 1 } };
  const points = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float seed; uniform float uTime, uScale; varying vec3 vC; varying float vS;
      void main() { vec3 p = position; float hot = step(.78, seed);
        p += vec3(sin(uTime * .5 + seed * 40.) * .9 + uTime * .35, uTime * (.12 + hot * .7 * seed), uTime * .5 + cos(uTime * .4 + seed * 60.) * .8);
        vec3 box = vec3(40., 14., 60.), base = cameraPosition - vec3(20., 4., 56.); p = base + mod(p - base, box);
        vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v;
        float d = -v.z; gl_PointSize = uScale * (hot > .5 ? .035 + .04 * fract(seed * 91.) : .022) / d;
        float near = smoothstep(.6, 2.5, d) * smoothstep(56., 30., d);
        vS = near * min(1., gl_PointSize * gl_PointSize); gl_PointSize = max(gl_PointSize, 1.);
        vC = hot > .5 ? vec3(9., 3., .7) * (.5 + .5 * sin(uTime * (3. + seed * 5.) + seed * 99.)) : vec3(.5, .33, .2); }`,
    fragmentShader: 'varying vec3 vC; varying float vS; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * vS * smoothstep(1., .1, d), 1.); }',
  }));
  points.frustumCulled = false;
  return { points, uniforms };
}

/** Columns of smoke behind the rooftops, lit along the side facing the sun. */
export function createSmoke(list: [x: number, y: number, z: number, w: number, h: number][]) {
  const uniforms = { uTime: { value: 0 }, uAir: AIR, uNoise: NOISE, uSea: SEA, uDrift: DRIFT }, group = new THREE.Group();
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; varying vec3 vAt; void main() { vUv = uv; vec4 p = modelMatrix * vec4(position, 1.); vAt = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec3 vAt; ${noise}\n${sky}\n${airPart}\n${thinSea}
      float cloud(vec2 q) { float lean = q.y * q.y * .5; float spread = .1 + q.y * .32; float x = (q.x - .3 - lean) / spread; vec2 p = vec2(q.x * 3.4 - lean * 3., q.y * 5. - uTime * .035) + floor(vAt.z);
        return smoothstep(.28, .72, fbm(p + fbm(p * 1.7) * .9) * 1.25 * exp(-x * x * 1.2)) * smoothstep(0., .08, q.y) * smoothstep(1., .6, q.y); }
      void main() { float a = cloud(vUv); if (a < .004) discard; float toward = cloud(vUv + vec2(.05, .02));
        vec3 dir = normalize(vAt - cameraPosition); float s = pow(max(dot(dir, SUN), 0.), 6.);
        vec3 c = mix(vec3(.028, .034, .04), vec3(1.1, .46, .18), clamp((a - toward) * 1.6 + .08, 0., 1.) * (.35 + s));
        gl_FragColor = vec4(cloudSea(throughAir(c, vAt), vAt), a * .94); }`,
  });
  for (const [x, y, z, w, h] of list) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material); m.position.set(x, y + h / 2, z); m.renderOrder = -5; group.add(m); }
  return { group, uniforms };
}

/** Loose tufts of cloud close to the flight path. They stream past the eye, which is what makes height and speed felt. */
export function createWisps(list: [x: number, y: number, z: number, size: number][]) {
  const uniforms = { uTime: { value: 0 }, uAir: AIR, uNoise: NOISE, uSea: SEA, uDrift: DRIFT };
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; varying vec3 vAt; varying float vId; void main() { vUv = uv; vec3 c = instanceMatrix[3].xyz; float s = length(instanceMatrix[0].xyz); vId = c.z; vec4 v = viewMatrix * vec4(c, 1.); v.xy += position.xy * vec2(s, s * .55); vAt = (inverse(viewMatrix) * v).xyz; gl_Position = projectionMatrix * v; }',
    fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec3 vAt; varying float vId; ${noise}\n${sky}
      float puff(vec2 q) { vec2 p = q * 2. - 1.; float r = dot(p, p); return smoothstep(.36, .8, fbm(q * vec2(2.2, 1.5) + vId * .37 + uTime * .01) * 1.25 * (1. - r) + .12 * (1. - r)) * smoothstep(1., .5, r); }
      void main() { float d = length(vAt - cameraPosition), a = puff(vUv) * smoothstep(5., 24., d) * smoothstep(330., 160., d); if (a < .004) discard;
        vec3 dir = normalize(vAt - cameraPosition); float s = max(dot(dir, SUN), 0.), thin = 1. - a, up = clamp((a - puff(vUv + vec2(.03, .06))) * 2.4 + .1, 0., 1.);
        vec3 c = mix(vec3(.06, .08, .1), vec3(.16, .155, .155), vUv.y) + vec3(1.1, .5, .2) * (up * (.2 + pow(s, 3.)) + thin * pow(s, 8.) * .9 * (1. - .85 * smoothstep(48., 60., cameraPosition.y) * smoothstep(92., 74., cameraPosition.y))); // no bright rims while inside the cloud
        gl_FragColor = vec4(mix(haze(dir), c, exp(-d * .004)), a * .62); }`,
  }), list.length);
  const m = new THREE.Matrix4(); list.forEach(([x, y, z, k], i) => mesh.setMatrixAt(i, m.makeScale(k, k, k).setPosition(x, y, z))); mesh.frustumCulled = false; mesh.renderOrder = 3;
  return { mesh, uniforms };
}
