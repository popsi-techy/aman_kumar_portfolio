import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { air } from './air';

const chance = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
type Place = [x: number, y: number, z: number, w: number, h: number, d: number, rx?: number, ry?: number, rz?: number];

function scatter(geometry: THREE.BufferGeometry, material: THREE.Material, places: Place[], shadow = true) {
  const mesh = new THREE.InstancedMesh(geometry, material, places.length), o = new THREE.Object3D();
  places.forEach(([x, y, z, w, h, d, rx = 0, ry = 0, rz = 0], i) => { o.position.set(x, y, z); o.scale.set(w, h, d); o.rotation.set(rx, ry, rz); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); });
  mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.frustumCulled = false;
  return mesh;
}

/** Walls of windows. Each pane sits a hair off true, so reflections break up from one to the next as they do on a real tower. */
function facade() {
  return air(new THREE.MeshStandardMaterial({ color: '#6c6a66', roughness: 0.86 }), 'facade', (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vN2; varying vec2 vId;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvN2 = normalize(mat3(instanceMatrix) * normal); vId = vec2(instanceMatrix[3].x, instanceMatrix[3].z);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vN2; varying vec2 vId; float glassy, litRoom, blind; vec3 roomLight;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        glassy = 0.; litRoom = 0.; blind = 0.; roomLight = vec3(0.);
        float id = h21(vId * .13 + .7);
        if (abs(vN2.y) < .5) {
          float along = abs(vN2.x) > .5 ? vAt.z : vAt.x; vec2 size = vec2(id < .4 ? 1.7 : 3.1, id < .4 ? 3.5 : 3.8), p = vec2(along, vAt.y - 5.) / size, cell = floor(p), f = fract(p);
          vec2 edge = id < .4 ? vec2(.05, .13) : vec2(.17, .2), w = fwidth(p) * .7;
          vec2 in2 = smoothstep(edge - w, edge + w, f) * smoothstep(edge - w, edge + w, 1. - f);
          float wide = max(w.x, w.y), r = h21(cell + vId * 1.7);
          glassy = in2.x * in2.y * step(5., vAt.y); glassy = mix(glassy, (1. - 2. * edge.x) * (1. - 2. * edge.y), smoothstep(.35, .9, wide) * step(5., vAt.y));
          // Each lit window is a small room with depth: a back wall that slides as you pass.
          vec3 eye = normalize(vAt - cameraPosition); float ex = abs(vN2.x) > .5 ? eye.z : eye.x, en = abs(dot(eye, vN2)) + .02; vec2 deep = f - .5 + vec2(ex, eye.y) / en * .75 / size * 1.6;
          float back = step(abs(deep.x), .5) * step(abs(deep.y), .5);
          litRoom = step(.955, r) * glassy; roomLight = mix(vec3(1.5, .8, .33), vec3(.85, 1., 1.15), step(.985, r)) * (.35 + .9 * back) * (.6 + .5 * smoothstep(.5, -.3, deep.y));
          float stain = fbm(vec2(along * .5, vAt.y * .07)); diffuseColor.rgb *= mix(vec3(.52, .5, .47), vec3(.95, .9, .84), id) * (.55 + .75 * stain);
          // Cast panels: open joints, rain streaks under each sill, spalled patches showing darker stone.
          float close = 1. - smoothstep(.02, .2, wide), jointed = (1. - smoothstep(.0, .012 + w.x, min(f.x, 1. - f.x))) + (1. - smoothstep(.0, .012 + w.y, min(f.y, 1. - f.y)));
          float streak = smoothstep(.45, .75, n2(vec2(along * 5.5, vAt.y * .12))) * smoothstep(.0, .5, 1. - f.y), chip = smoothstep(.57, .62, fbm(vec2(along, vAt.y) * .55 + id * 9.));
          diffuseColor.rgb *= (1. - .55 * min(jointed, 1.) * close) * (1. - .38 * streak) * (1. - .45 * chip) * (.82 + .36 * n2(vec2(along, vAt.y) * 13.) * close + .18 * (1. - close));
          // The wall has thickness: the top and one side of each opening shade the glass.
          float drop = smoothstep(.0, .16, 1. - edge.y - f.y) * smoothstep(.0, .06, f.x - edge.x), sill = smoothstep(.0, .03, edge.y - f.y) * smoothstep(.07, .03, edge.y - f.y) * step(edge.x - .03, f.x) * step(f.x, 1.03 - edge.x);
          diffuseColor.rgb *= 1. + .5 * sill * close;
          float bar = step(.4, id) * (1. - smoothstep(.012, .012 + w.x, abs(f.x - .5))) + (1. - smoothstep(.012, .012 + w.y, abs(f.y - .3)));
          blind = step(h21(cell * 2.1 + vId), .34) * smoothstep(.0, .02, f.y - (1. - edge.y) + .62 * h21(cell + 3.)) * (.75 + .25 * step(.5, fract(vAt.y * 9.)));
          if (vAt.y < 5.) { float shop = step(.1, fract(along / 6.2)) * step(.06, fract(vAt.y / 5.)) * step(vAt.y, 3.9); glassy = shop; }
          float gone = step(h21(cell * 1.3 + vId), .05) * glassy; glassy *= 1. - gone; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012), max(gone, glassy)); if (vAt.y > 5.) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05), min(bar, 1.) * glassy * close); glassy *= 1. - min(bar, 1.) * close; }
          // What the glass shows: the sky, cut off by the roofs across the street.
          vec3 out2 = normalize(vN2 + (vec3(h21(cell + 1.), h21(cell + 2.), h21(cell + 3.)) - .5) * .07), R = reflect(eye, out2); float across = max(abs(R.x), .05);
          float roof = .75 + 1.5 * h21(vec2(floor((vAt.z + R.z / across * 34.) / 19.), 4.)), seen = smoothstep(roof - .05, roof + .05, R.y / across + vAt.y / 34.);
          vec3 there = mix(haze(R) * .55, skyAt(normalize(vec3(R.x, abs(R.y), R.z))), seen); float grazing = pow(1. - abs(dot(eye, vN2)), 4.);
          roomLight = litRoom * roomLight * .6 * (1. - .5 * blind) + glassy * mix(.3, 1., drop) * (min(there, vec3(6.)) * (.1 + .85 * grazing) + blind * (1. - litRoom) * vec3(.05, .047, .04));
        } else diffuseColor.rgb *= .5;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .07, glassy);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (glassy > .01) { vec2 k = floor(vec2(abs(vN2.x) > .5 ? vAt.z : vAt.x, vAt.y - 5.) / vec2(1.7, 3.5)); normal = normalize(normal + (viewMatrix * vec4(h21(k) - .5, h21(k + 9.) - .5, h21(k + 5.) - .5, 0.)).xyz * .045 * glassy); }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 = 1.; material.specularColor = mix(material.specularColor, vec3(.12), glassy);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += roomLight;');
  });
}

const concrete = (colour: string, rough = 0.92) => air(new THREE.MeshStandardMaterial({ color: colour, roughness: rough }), 'stone', (s) => {
  s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat grime = fbm(vAt.xz * .9 + vAt.y * .8); diffuseColor.rgb *= (.5 + grime * .95) * (.75 + .5 * n2(vAt.xz * 21. + vAt.y * 17.));');
});

/** Damp asphalt with standing water. What it mirrors is a second drawing of the street from below, blurred where the road is rough. */
export function createRoad() {
  const uniforms = { uMirror: { value: null as THREE.Texture | null }, uMirrorAt: { value: new THREE.Matrix4() } };
  const material = air(new THREE.MeshStandardMaterial({ color: '#26272a', roughness: 0.8, envMapIntensity: 0.25 }), 'road', (s) => {
    Object.assign(s.uniforms, uniforms);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uMirror; uniform mat4 uMirrorAt; float wet; float grit;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 q = vAt.xz; float far = length(vAt - cameraPosition);
        grit = mix(n2(q * 46.) * .6 + n2(q * 110.) * .4, .5, smoothstep(6., 22., far));
        float worn = fbm(q * vec2(.55, .16)), pool = fbm(q * vec2(.21, .1) + 4.);
        wet = smoothstep(.47, .56, pool + (n2(q * 2.4) - .5) * .05) * step(abs(q.x), 11.);
        diffuseColor.rgb *= (.5 + .75 * worn) * (.62 + .76 * grit);
        // Lane paint, worn through to the stones.
        float lane = (smoothstep(.09, .07, abs(abs(q.x) - 3.7)) * step(.42, fract(q.y / 7.)) + smoothstep(.07, .05, abs(abs(q.x) - .16)) + smoothstep(.09, .07, abs(abs(q.x) - 10.3))) * smoothstep(.34, .52, fbm(q * 1.7) + grit * .2);
        diffuseColor.rgb = mix(diffuseColor.rgb, abs(q.x) < 1. ? vec3(.42, .25, .04) : vec3(.4, .39, .36), clamp(lane, 0., 1.) * .8);
        float crack = smoothstep(.022, .0, abs(fbm(q * .42 + 20.) - .5)) * smoothstep(.4, .6, n2(q * .3)) * smoothstep(40., 12., far);
        diffuseColor.rgb *= 1. - .75 * crack; diffuseColor.rgb *= mix(1., .3, wet);`)
      .replace('#include <opaque_fragment>', `
        vec3 eye = normalize(cameraPosition - vAt); vec4 m = uMirrorAt * vec4(vAt, 1.); vec2 uv = m.xy / m.w;
        vec2 bend = vec2(n2(vAt.xz * 7.) - .5, n2(vAt.xz * 7. + 9.) - .5);
        // Water is a mirror with a faint ripple. Damp stone drags reflections out towards you.
        vec3 clear = textureLod(uMirror, uv + bend * .0045, .6).rgb, soft = vec3(0.); float sum = 0.;
        for (int i = 0; i < 6; i++) { float k = float(i) - 1.5, w = exp(-k * k * .16); soft += textureLod(uMirror, uv + vec2(bend.x * .02, k * .021 + bend.y * .03), 2.6 + abs(k) * .4).rgb * w; sum += w; }
        soft /= sum;
        float c = max(eye.y, 0.), F = .02 + .98 * pow(1. - c, 5.);
        outgoingLight = mix(outgoingLight + soft * (.045 + .5 * pow(1. - c, 4.)) * (.45 + .8 * grit), outgoingLight * .6 + clear * min(1., F * 1.6 + .05), wet);
        #include <opaque_fragment>`);
  });
  const road = new THREE.Mesh(new THREE.PlaneGeometry(120, 620).rotateX(-Math.PI / 2), material);
  road.position.set(0, 0, -240); road.receiveShadow = true;
  return { road, uniforms };
}

export function createCity() {
  const g = new THREE.Group(), r = chance(77), box = new THREE.BoxGeometry(1, 1, 1);
  const towers: Place[] = [], ledges: Place[] = [], fins: Place[] = [], roofs: Place[] = [], kerbs: Place[] = [];
  const stone = concrete('#74716b'), dark = concrete('#33353a', 0.7), steel = air(new THREE.MeshStandardMaterial({ color: '#4c5056', roughness: 0.42, metalness: 0.85 }));
  for (const side of [-1, 1]) {
    for (let z = 34; z > -400;) {
      const w = 15 + r() * 13, d = 20 + r() * 10, near = r(), h = 24 + near * near * 62 + (z < -250 ? 24 : 0), x = side * (17.5 + d / 2 + (r() < 0.2 ? 4 : 0)), at = z - w / 2, face = x - (side * d) / 2;
      const gap = z < -96 && z > -122; // where the bridge crosses
      if (!gap) {
        towers.push([x, h / 2, at, d, h, w - 0.6]);
        if (r() < 0.55) { const k = 0.35 + r() * 0.4; towers.push([x + side * 2, h + (h * k) / 2, at, d * 0.66, h * k, w * 0.62]); }
        ledges.push([face - side * 0.35, 5.1, at, 1, 0.5, w - 0.3], [face - side * 0.3, h, at, 1.1, 0.9, w - 0.2]);
        for (let y = 5 + 3.6 * 4; y < h - 4; y += 3.6 * (3 + Math.floor(r() * 3))) ledges.push([face - side * 0.12, y, at, 0.5, 0.32, w - 0.5]);
        const n = Math.round(w / 3.1); if (r() < 0.6) for (let i = 0; i <= n; i++) fins.push([face - side * 0.16, 5 + (h - 5) / 2, at - w / 2 + 0.3 + ((w - 0.6) * i) / n, 0.55, h - 5, 0.42]);
        for (let i = 0; i < 4; i++) roofs.push([x + (r() - 0.5) * d * 0.6, h + 1.2, at + (r() - 0.5) * w * 0.6, 2 + r() * 3, 2.4 + r() * 3, 2 + r() * 3]);
        if (r() < 0.5) roofs.push([x, h + 8, at, 0.25, 16, 0.25]);
      }
      z -= w;
    }
    kerbs.push([side * 14.2, 0.09, -200, 6.2, 0.18, 480]);
  }
  // The skyline beyond, only shapes in the haze. A clear slot is left for the sun.
  for (let i = 0; i < 46; i++) { const x = (r() - 0.5) * 520, h = 40 + r() * 130, w = 18 + r() * 26; if (Math.abs(x - 52) > 34) towers.push([x, h / 2, -430 - r() * 150, w, h, 24]); }
  g.add(scatter(box, facade(), towers), scatter(box, stone, ledges), scatter(box, stone, fins), scatter(box, dark, roofs), scatter(box, concrete('#4d4e50', 0.7), kerbs, false));

  // One tower has come down against the next: floors, columns and torn edges, seen against the sun.
  const wreck = new THREE.Group(), slabs: Place[] = [], posts: Place[] = [];
  for (let f = 0; f < 30; f++) { const cut = f > 21 ? (f - 21) * 1.7 : 0; slabs.push([cut / 2 + (r() - 0.5) * 0.4, f * 3.8, 0, 22 - cut, 0.5, 18]); for (let a = 0; a < 5; a++) for (let b = 0; b < 3; b++) if (a * 5 - 10 > cut - 11 && r() > 0.08) posts.push([a * 5 - 10, f * 3.8 + 1.9, b * 8 - 8, 0.8, 3.8, 0.8]); if (r() > 0.45) slabs.push([(r() - 0.5) * 12, f * 3.8 + 1.9, 9, 5 + r() * 7, 3.6, 0.25]); }
  wreck.add(scatter(box, dark, slabs), scatter(box, dark, posts)); wreck.position.set(-41, -4, -292); wreck.rotation.set(0.05, 0.3, -0.36); g.add(wreck);
  const shell = wreck.clone(); shell.position.set(39, -2, -170); shell.rotation.set(0, 0.1, 0.03); shell.scale.set(0.9, 0.62, 0.9); g.add(shell);

  // A road bridge overhead, broken off at one side.
  const deck: Place[] = [[-9, 9.6, -109, 62, 1.5, 11], [-9, 10.8, -103.7, 62, 1, 0.3], [-9, 10.8, -114.3, 62, 1, 0.3], [27, 8.2, -109, 13, 1.4, 11, 0, 0, -0.42]];
  for (const x of [-12.6, 12.6]) for (const z of [-105.5, -112.5]) deck.push([x, 4.4, z, 1.5, 8.9, 1.5]);
  for (let i = 0; i < 9; i++) deck.push([-38 + i * 7, 8.6, -109, 0.7, 0.9, 10.6]);
  g.add(scatter(box, concrete('#5b5b5a'), deck));

  // Street furniture: lamps, signals, sagging cables. Close things that pass the eye give the rest its distance.
  const poles: Place[] = [], heads: Place[] = [], glow: Place[] = [], cables: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 13; i++) { const s = i % 2 ? 1 : -1, z = 8 - i * 27, lean = i === 4 || i === 9 ? s * -0.24 : (r() - 0.5) * 0.04; poles.push([s * 11.9, 4.2, z, 0.17, 8.4, 0.17, 0, 0, lean]); poles.push([s * 10.7 + lean * -8, 8.35, z, 2.6, 0.11, 0.11, 0, 0, lean]); heads.push([s * 9.5 + lean * -8, 8.3, z, 0.95, 0.15, 0.36]); if (i % 3) glow.push([s * 9.5 + lean * -8, 8.215, z, 0.72, 0.02, 0.24]); }
  for (const [i, z] of [-44, -83, -150, -196, -236].entries()) {
    const from = new THREE.Vector3(-17, 9 + r() * 5, z), to = new THREE.Vector3(17, 8 + r() * 6, z - 6 + r() * 12), mid = from.clone().lerp(to, 0.5); mid.y -= 1.6 + r() * 1.6;
    for (let k = 0; k < 3; k++) cables.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from.clone().add(new THREE.Vector3(0, k * 0.5, 0)), mid.clone().add(new THREE.Vector3(0, k * 0.8, k)), to.clone().add(new THREE.Vector3(0, k * 0.4, 0))), 30, 0.028, 5));
    for (const x of [-5.5, 5.5]) if (i < 4) { heads.push([x, 6.7, z, 0.42, 1.25, 0.36, 0, 0, (r() - 0.5) * 0.12]); poles.push([x, 7.7, z, 0.05, 1.4, 0.05]); }
  }
  const lamp = air(new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 5.4, 2.4) }));
  g.add(scatter(box, steel, poles), scatter(new RoundedBoxGeometry(1, 1, 1, 2, 0.08), steel, heads), scatter(box, lamp, glow, false), new THREE.Mesh(mergeGeometries(cables), dark));

  // Rubble, thickest along the kerbs and under the broken bridge.
  const rock = (detail: number) => { const shape = new THREE.IcosahedronGeometry(0.5, detail), p = shape.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.72 + 0.5 * Math.abs(Math.sin(p.getX(i) * 9.1 + p.getY(i) * 7.3 + p.getZ(i) * 5.7)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } shape.computeVertexNormals(); return shape; };
  const stones: Place[] = [], slabs2: Place[] = [];
  for (let i = 0; i < 1500; i++) { const s = r() < 0.5 ? -1 : 1, heap = i < 420, z = heap ? -109 + (r() - 0.5) * 20 : 20 - r() * 330, x = heap ? 12 + r() * 9 : s * (8.4 + Math.pow(r(), 0.6) * 8), k = 0.08 + Math.pow(r(), 5) * (heap ? 2.2 : .7); stones.push([x, heap ? (1 - Math.abs(z + 109) / 11) * 1.8 * r() : k * 0.2, z, k * (1 + r()), k * (0.6 + r() * 0.5), k * (1 + r()), r() * 6, r() * 6, r() * 6]); }
  for (let i = 0; i < 60; i++) { const s = r() < 0.5 ? -1 : 1, z = 6 - r() * 300; slabs2.push([s * (11 + r() * 4), 0.35 + r() * 0.5, z, 1 + r() * 2.4, 0.22, 0.8 + r() * 1.7, r() * 0.7, r() * 3, r() * 0.8]); }
  // Traffic barriers.
  const profile = new THREE.Shape([[-0.32, 0], [0.32, 0], [0.32, 0.09], [0.14, 0.34], [0.09, 0.9], [-0.09, 0.9], [-0.14, 0.34], [-0.32, 0.09]].map(([x, y]) => new THREE.Vector2(x, y)));
  const barrier = new THREE.ExtrudeGeometry(profile, { depth: 3, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 }), blocks: Place[] = [];
  for (const [x, z, a] of [[-9.4, -6, 0.1], [-9.1, -9.6, -0.08], [8.6, -52, 0.4], [9.4, -88, 0.05], [-9.3, -128, 0.1], [-8.4, -131.6, 0.7], [8.8, -166, -0.2], [-9.2, -204, 0]] as const) blocks.push([x, 0, z, 1, 1, 1, 0, a, 0]);
  g.add(scatter(rock(2), concrete('#66645f'), stones.filter((s) => s[3] > 0.5)), scatter(rock(0), concrete('#66645f'), stones.filter((s) => s[3] <= 0.5), false), scatter(box, concrete('#6b6964'), slabs2), scatter(barrier, concrete('#8a8780'), blocks));
  return g;
}
