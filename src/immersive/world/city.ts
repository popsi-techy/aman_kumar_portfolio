import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { air } from './air';

const chance = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
export type Place = [x: number, y: number, z: number, w: number, h: number, d: number, rx?: number, ry?: number, rz?: number];

export function scatter(geometry: THREE.BufferGeometry, material: THREE.Material, places: Place[], shadow = true) {
  const mesh = new THREE.InstancedMesh(geometry, material, places.length), o = new THREE.Object3D();
  places.forEach(([x, y, z, w, h, d, rx = 0, ry = 0, rz = 0], i) => { o.position.set(x, y, z); o.scale.set(w, h, d); o.rotation.set(rx, ry, rz); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); });
  mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.frustumCulled = false;
  return mesh;
}

/**
 * Walls, worked out per pixel from where the eye is. Every opening has real depth: you see the side of the wall as you
 * pass, then the frame, then the glass, and behind some glass a lit room. Three builds: cast panels, brick, dressed stone.
 */
function facade() {
  return air(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88 }), 'facade', (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vN2; varying vec3 vId;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvN2 = normalize(mat3(instanceMatrix) * normal); vId = vec3(instanceMatrix[3].x, instanceMatrix[3].z, instanceMatrix[3].y + .5 * length(instanceMatrix[1].xyz));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vN2; varying vec3 vId; float glassy; vec3 roomLight, relief;')
      .replace('void main() {', `
        /** Sky in the glass, cut off by the roofs across the street. */
        vec3 mirrored(vec3 eye, vec2 cell, float high) {
          vec3 n = normalize(vN2 + (vec3(h21(cell + 1.), h21(cell + 2.), h21(cell + 3.)) - .5) * .06), R = reflect(eye, n); float across = max(abs(R.x), .05);
          float at = vAt.z + R.z / across * 34., bay = floor(at / 19.), roof = .6 + 1.7 * h21(vec2(bay, 4.)), up = R.y / across + high / 34.;
          vec3 wall = haze(R) * .5 + vec3(.012, .011, .01) * step(.4, fract(at / 3.1)) * step(.35, fract(up * 9.));
          return mix(wall, skyAt(normalize(vec3(R.x, abs(R.y), R.z))), smoothstep(roof - .04, roof + .04, up));
        }
        void main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        glassy = 0.; roomLight = vec3(0.); relief = vec3(0.); vec3 eye = normalize(vAt - cameraPosition);
        float id = h21(vId.xy * .13 + .7), id2 = h21(vId.yx * .31 + 2.3); bool sideways = abs(vN2.x) > .5; vec3 alongDir = sideways ? vec3(0., 0., 1.) : vec3(1., 0., 0.);
        if (abs(vN2.y) < .5) {
          float along = sideways ? vAt.z : vAt.x, high = vAt.y, ex = dot(eye, alongDir), en = abs(dot(eye, vN2)) + .03, far = length(vAt - cameraPosition); vec2 slope = vec2(ex, eye.y) / en;
          bool panels = id < .36, brick = id >= .36 && id < .74, street = high < 5.;
          vec2 size = street ? vec2(6.2, 5.) : panels ? vec2(1.75, 3.5) : brick ? vec2(2.7, 3.7) : vec2(3.3, 3.9), p = street ? vec2(along / 6.2, high / 5.) : vec2(along, high - 5.) / size, cell = floor(p), f = fract(p);
          vec4 hole = street ? vec4(.07, .07, .93, .76) : panels ? vec4(.055, .2, .945, .93) : brick ? vec4(.24, .22, .76, .8) : vec4(.2, .16, .8, .86);
          vec2 w = fwidth(p) * .8 + 1e-4; float near = 1. - smoothstep(.12, .5, max(w.x, w.y)), fine = 1. - smoothstep(14., 40., far), r = h21(cell + vId.xy * 1.7), r2 = h21(cell * 1.3 + vId.xy + 5.);

          // The wall itself.
          vec2 m = vec2(along, high); float stain = fbm(m * vec2(.42, .1) + id * 7.), grain = n2(m * 17.), run = smoothstep(.5, .8, n2(vec2(along * 4.7, high * .1 + id * 9.))) * smoothstep(.1, .9, 1. - f.y);
          vec3 stone = panels ? mix(vec3(.17, .165, .155), vec3(.3, .285, .26), id2) : mix(vec3(.24, .2, .155), vec3(.34, .31, .27), id2);
          if (brick) {
            vec2 b = m / vec2(.25, .083); b.x += .5 * mod(floor(b.y), 2.); vec2 bc = floor(b), bf = fract(b), bw = fwidth(b); float shown = 1. - smoothstep(.35, 1.1, max(bw.x, bw.y));
            float mortar = 1. - (smoothstep(.0, .06 + bw.x, min(bf.x, 1. - bf.x)) * smoothstep(.02, .15 + bw.y, min(bf.y, 1. - bf.y))), hue = h21(bc + 3.);
            vec3 fired = mix(vec3(.15, .06, .04), vec3(.27, .115, .068), hue) * mix(.75, 1.15, id2); stone = mix(mix(vec3(.21, .088, .056), vec3(.2, .17, .14), .16), mix(fired, vec3(.2, .185, .165), mortar), shown);
            relief += (alongDir * (smoothstep(.12, 0., bf.x) - smoothstep(.88, 1., bf.x)) + vec3(0., 1., 0.) * (smoothstep(.2, 0., bf.y) * -1. + smoothstep(.8, 1., bf.y))) * .2 * shown * fine;
          } else {
            vec2 jw = panels ? size : vec2(1.65, .65), j = m / jw; j.x += panels ? 0. : .5 * mod(floor(j.y), 2.); vec2 jf = fract(j), jp = fwidth(j); float joint = 1. - smoothstep(.0, .012 / jw.x + jp.x, min(jf.x, 1. - jf.x)) * smoothstep(.0, .012 / jw.y + jp.y, min(jf.y, 1. - jf.y));
            stone *= (1. - .6 * joint * near) * mix(.86, 1.1, h21(floor(j) + 8.)); relief += (alongDir * (smoothstep(.02, 0., jf.x) - smoothstep(.98, 1., jf.x)) + vec3(0., 1., 0.) * (smoothstep(.98, 1., jf.y) - smoothstep(.04, 0., jf.y))) * .22 * near * fine;
          }
          relief += (vec3(n2(m * 23.), n2(m * 23. + 7.), n2(m * 23. + 15.)) - .5) * .28 * fine;
          stone *= (.45 + .95 * stain) * (.8 + .4 * grain) * (1. - .45 * run) * (1. - .45 * smoothstep(1.6, 0., high));
          // Render blown away in patches, with the darker core and its rough lip showing.
          float shot = fbm(m * .5 + id * 13.) + .06 * (n2(m * 6.) - .5), core = smoothstep(.605, .615, shot); stone = mix(stone, vec3(.1, .088, .075) * (.6 + .8 * n2(m * 9.)), core * .85); relief += vec3(0., 1., 0.) * smoothstep(.02, 0., abs(shot - .61)) * .3 * fine;
          // A pale sill under each window, and a lintel over it.
          float sill = step(hole.x - .03, f.x) * step(f.x, hole.z + .03) * (smoothstep(hole.y - .045, hole.y - .04, f.y) * step(f.y, hole.y) + .7 * step(hole.w, f.y) * smoothstep(hole.w + .05, hole.w + .045, f.y)); if (!street) stone = mix(stone, vec3(.27, .25, .22) * (.6 + .6 * stain), sill * near * .8);
          diffuseColor.rgb = stone;

          // The opening. Follow the eye in as far as the glass sits.
          vec2 q = f + slope * (street ? .55 : panels ? .13 : .3) / size * near; vec2 inside = smoothstep(hole.xy - w, hole.xy + w, f) * smoothstep(-hole.zw - w, -hole.zw + w, -f); float open = inside.x * inside.y;
          vec2 past = max(hole.xy - q, q - hole.zw); bool jamb = max(past.x, past.y) > 0.;
          if (open > .01) {
            vec3 seen; float shiny = 0.; vec3 lamp = vec3(0.);
            if (jamb) { bool flank = past.x > past.y; seen = stone * (flank ? .62 : eye.y > 0. ? .22 : .8); }
            else {
              vec2 g = (q - hole.xy) / (hole.zw - hole.xy), dim = size * (hole.zw - hole.xy), e = min(g, 1. - g) * dim; float edge = min(e.x, e.y);
              float shade = smoothstep(0., .5, (1. - g.y) * dim.y) * .7 + .3;
              if (street && r < .36) { // steel shutter, down
                float rib = fract(g.y * dim.y / .11), rw = clamp(fwidth(g.y * dim.y / .11), 0., 1.); seen = mix(vec3(.12, .125, .13), vec3(.16, .1, .06), smoothstep(.45, .7, fbm(m * 1.7 + r * 9.))) * mix(.45 + .75 * smoothstep(0., .5, rib) * smoothstep(1., .75, rib), .8, smoothstep(.3, .9, rw)) * shade;
              } else if (street && r < .52) { // boarded over
                float b = g.x * dim.x / .3, k = h21(vec2(floor(b), cell.x)); seen = mix(vec3(.17, .115, .065), vec3(.26, .185, .11), k) * (.75 + .5 * n2(vec2(b * 3.1, high * .7))) * smoothstep(0., .05, min(fract(b), 1. - fract(b)) + fwidth(b)) * shade * step(g.y, .82 + .18 * k); shiny = 0.;
              } else {
                // Frame and glazing bars.
                float t = street ? .07 : .055, bars = street ? min(abs(fract(g.x * 3. + .5) - .5) * dim.x / 3., abs(g.y - .74) * dim.y) : panels ? abs(g.y - .3) * dim.y : min(abs(g.x - .5) * dim.x, abs(g.y - .52) * dim.y), pw = max(w.x * size.x, w.y * size.y) + 1e-4;
                float frame = max(1. - smoothstep(t, t + pw, edge), 1. - smoothstep(t * .45, t * .45 + pw, bars)); frame = mix(.18, frame, near);
                bool broken = r2 < .17; float shard = n2(g * vec2(5., 7.) + r * 50.) + .35 * (.5 - min(g.x, 1. - g.x)) + .3 * (.5 - min(g.y, 1. - g.y)); bool empty = broken && shard < .62;
                bool on = !street && r > .955 || street && r > .93;
                // Behind: a room 3 m deep, seen in true perspective.
                vec2 s2 = slope / size; vec2 back = q + s2 * 3.; float reach = 3.; if (back.y > 1.02) reach = min(reach, (1.02 - q.y) / s2.y); if (back.y < .02) reach = min(reach, (.02 - q.y) / s2.y); if (back.x > 1.) reach = min(reach, (1. - q.x) / s2.x); if (back.x < 0.) reach = min(reach, -q.x / s2.x);
                vec2 spot = q + s2 * reach; bool top = spot.y > 1.01, floor_ = spot.y < .03; vec3 warm = mix(vec3(1.35, .72, .3), vec3(.7, .85, 1.), step(.985, r));
                float fall = exp(-1.5 * distance(vec3(spot, reach / 3.), vec3(.5, .95, .5))), things = floor_ || top ? 1. : .35 + .65 * step(.42 + .22 * h21(vec2(floor(spot.x * 5.), r * 9.)), spot.y);
                vec3 room = on ? warm * (.12 + 1.5 * fall) * things * (top ? 1.3 : floor_ ? .5 : 1.) * .8 : vec3(.012, .012, .013) * (1.3 - reach * .25);
                float blind = !street && r2 > .62 ? smoothstep(.0, .02, g.y - (1. - .85 * h21(cell + 3.))) * (.7 + .3 * smoothstep(.35, .5, abs(fract(high * 12.) - .5)) * fine) : 0.;
                seen = mix(vec3(.01), vec3(.13, .12, .1) * shade, blind); lamp = mix(room, on ? warm * .22 : room * .2, blind); shiny = empty ? 0. : 1.;
                if (shiny > .5) {
                  float slant = 1. - abs(dot(eye, vN2)), F = .06 + .94 * slant * slant * slant * slant * slant, film3 = .35 * smoothstep(.35, .75, fbm(m * 1.1 + r * 4.));
                  lamp += min(mirrored(eye, cell, high), vec3(5.)) * F * shade * (1. - film3 * .6) * 1.25; seen = mix(seen, vec3(.09, .08, .068) * shade, film3 * .55);
                }
                if (broken && !empty) lamp += vec3(.05, .045, .038) * smoothstep(.02, .0, shard - .62) * fine;
                seen = mix(seen, brick ? vec3(.12, .115, .1) : vec3(.035, .036, .038), frame); lamp *= 1. - frame; shiny *= 1. - frame;
              }
            }
            diffuseColor.rgb = mix(stone, seen, open); glassy = shiny * open; roomLight = lamp * open; relief *= 1. - open;
          }
          if (street && f.y > .79 && f.y < .955 && r2 > .3) { diffuseColor.rgb = mix(vec3(.05, .07, .09), r > .5 ? vec3(.13, .035, .025) : vec3(.045, .09, .075), step(.55, r2)) * (.5 + .8 * stain) * smoothstep(.0, .02, min(f.y - .79, .955 - f.y)); relief *= .3; }

          // Whole bays torn open: broken floors, bent steel and the dark behind.
          float torn = fbm(m * .085 + id2 * 23.) + .07 * (fbm(m * .6) - .5) + .03 * (n2(m * 3.) - .5), hit = high > 9. ? smoothstep(.635, .64, torn) : 0.;
          if (hit > .01) {
            float deep = 2.2, level = (high - 5. + slope.y * deep) / size.y, storey = (high - 5.) / size.y, slab = step(.88, fract(storey)), under = step(.86, fract(level)); vec2 post = vec2(along + ex / en * deep, 0.) / 5.; float column = step(.86, fract(post.x));
            vec3 gut = vec3(.05, .043, .036) * (.4 + .6 * under + .5 * column) * (.6 + .8 * n2(m * 2.)); gut = mix(gut, vec3(.23, .205, .175) * (.55 + .7 * grain), slab);
            float rod = smoothstep(.05, .02, abs(fract(along * 2.3 + .2 * sin(high * 5.)) - .5)) * smoothstep(.62, .88, fract(storey)) * smoothstep(.67, .645, torn); gut = mix(gut, vec3(.1, .05, .03), rod * near);
            diffuseColor.rgb = mix(diffuseColor.rgb, gut, hit); roomLight *= 1. - hit; glassy *= 1. - hit; relief *= 1. - hit;
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .35, smoothstep(.605, .635, torn) * step(9., high) * (1. - hit) * .8); // scorched round the edge
        } else diffuseColor.rgb = vec3(.1, .095, .09) * (.6 + .8 * fbm(vAt.xz * .4));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .12, glassy);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(relief, 0.)).xyz * .55);')
      // What glass reflects is worked out above, so the soft surroundings are not counted twice.
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= 1. - glassy; material.specularF90 *= 1. - glassy;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += roomLight;');
  }, true);
}

export const concrete = (colour: string, rough = 0.92, tall = false) => air(new THREE.MeshStandardMaterial({ color: colour, roughness: rough }), `stone-${tall}`, (s) => {
  s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat grime = fbm(vAt.xz * .9 + vAt.y * .8); diffuseColor.rgb *= (.5 + grime * .95) * (.75 + .5 * n2(vAt.xz * 21. + vAt.y * 17.));');
}, tall);

/** Shop awnings: striped canvas, faded and torn, that glows a little with the sun behind it. */
const cloth = () => air(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, side: THREE.DoubleSide }), 'awning', (s) => {
  s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    float shop = h21(floor(vAt.zz / 7.)), band = smoothstep(.0, .05, abs(fract(vAt.z / .52) - .5) - .25); if (fbm(vAt.zx * vec2(1.1, .8)) > .64) discard;
    diffuseColor.rgb = mix(shop > .5 ? vec3(.22, .05, .035) : vec3(.05, .1, .11), vec3(.4, .36, .29), band) * (.45 + .8 * fbm(vAt.zx * 1.7));`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(.55, .3, .14);');
});

/** Damp asphalt with standing water, and the grounds of the university beside it: lawn, a stone forecourt, a path to the gate. What it mirrors is a second drawing of the street from below, blurred where the road is rough. */
export function createRoad(campus: { x: number; z: number; turn: number; from: number; to: number }) {
  const uniforms = { uCampus: { value: new THREE.Vector4(campus.x, campus.z, Math.sin(campus.turn), Math.cos(campus.turn)) }, uGrounds: { value: new THREE.Vector2(campus.z + campus.to, campus.z + campus.from) }, uMirror: { value: null as THREE.Texture | null }, uMirrorAt: { value: new THREE.Matrix4() } };
  const material = air(new THREE.MeshStandardMaterial({ color: '#26272a', roughness: 0.8, envMapIntensity: 0.25 }), 'road', (s) => {
    Object.assign(s.uniforms, uniforms);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uMirror; uniform mat4 uMirrorAt; uniform vec4 uCampus; uniform vec2 uGrounds; float wet; float grit;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 q = vAt.xz; float far = length(vAt - cameraPosition);
        grit = mix(n2(q * 46.) * .6 + n2(q * 110.) * .4, .5, smoothstep(6., 22., far));
        float worn = fbm(q * vec2(.55, .16)), pool = fbm(q * vec2(.21, .1) + 4.);
        wet = smoothstep(.47, .56, pool + (n2(q * 2.4) - .5) * .05) * step(abs(q.x), 11.);
        diffuseColor.rgb *= (.5 + .75 * worn) * (.62 + .76 * grit);
        // Lane paint, worn through to the stones.
        float lane = (smoothstep(.09, .07, abs(abs(q.x) - 3.7)) * step(.42, fract(q.y / 7.)) + smoothstep(.07, .05, abs(abs(q.x) - .16)) + smoothstep(.09, .07, abs(abs(q.x) - 10.3))) * smoothstep(.34, .52, fbm(q * 1.7) + grit * .2);
        if (q.x < -17.3 && q.y > uGrounds.x && q.y < uGrounds.y) {
          vec2 d = q - uCampus.xy, l = vec2(d.x * uCampus.w - d.y * uCampus.z, d.x * uCampus.z + d.y * uCampus.w); lane = 0.;
          float ragged = (n2(q * 1.3) - .5) * .5, laid = max(smoothstep(.2, -.2, max(abs(l.x) - 19., l.y - 17.)), smoothstep(.2, -.2, abs(l.x) - 5.4 + ragged * .3));
          vec2 slab = l / vec2(2.4, 1.6); slab.x += .5 * mod(floor(slab.y), 2.); vec2 e = fract(slab), fw = fwidth(l / vec2(2.4, 1.6)); float joint = 1. - smoothstep(.0, .012 + fw.x, min(e.x, 1. - e.x)) * smoothstep(.0, .016 + fw.y, min(e.y, 1. - e.y));
          vec3 paved = mix(vec3(.11, .1, .088), vec3(.17, .155, .135), h21(floor(slab))) * (.5 + .75 * worn) * (.7 + .6 * grit) * (1. - .6 * joint * smoothstep(70., 30., far));
          // Grass, gone yellow in patches, with fallen leaves.
          float tuft = mix(n2(q * vec2(31., 19.)) * n2(q * 7.) * 1.7, .45, smoothstep(12., 45., far)), leaf = step(.8, n2(q * 9.)) * smoothstep(.45, .6, fbm(q * .35 + 7.)) * smoothstep(60., 20., far);
          vec3 lawn = mix(vec3(.052, .068, .02), vec3(.13, .1, .038), smoothstep(.4, .68, fbm(q * .3))) * (.45 + 1.1 * tuft); lawn = mix(lawn, vec3(.26, .13, .03), leaf * .8);
          wet = laid * smoothstep(.47, .56, pool + (n2(q * 2.4) - .5) * .05); diffuseColor.rgb = mix(lawn, paved, laid); }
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
  const road = new THREE.Mesh(new THREE.PlaneGeometry(460, 620).rotateX(-Math.PI / 2), material);
  road.position.set(0, 0, -240); road.receiveShadow = true;
  return { road, uniforms };
}

/** Ground kept free for a building of its own: which side, and from where to where along the street. */
export interface Plot { side: number; from: number; to: number }
export interface Plan { plots: Plot[]; towers: Place[]; bridge: number; campus: number; grounds: { from: number; to: number } }

/** `near` is what you only see from the street; it is left out while you are up in the sky. */
export function createCity({ plots, towers: built, bridge, campus, grounds }: Plan) {
  const end = grounds.to - 10, open = grounds.from; // how far the street is dressed, and where the university's railings begin
  const g = new THREE.Group(), near = new THREE.Group(), r = chance(77), box = new THREE.BoxGeometry(1, 1, 1);
  const towers: Place[] = [...built], ledges: Place[] = [], fins: Place[] = [], roofs: Place[] = [], kerbs: Place[] = [], ironwork: Place[] = [], units: Place[] = [], pipes: Place[] = [], awnings: Place[] = [];
  const stone = concrete('#74716b'), dark = concrete('#33353a', 0.7), crown = concrete('#33353a', 0.7, true), steel = air(new THREE.MeshStandardMaterial({ color: '#4c5056', roughness: 0.42, metalness: 0.85 }));
  for (const side of [-1, 1]) {
    for (let z = 34; z > -400;) {
      let w = 15 + r() * 13; const plot = plots.find((p) => p.side === side && z > p.to && z - w < p.from);
      if (plot) { if (z <= plot.from + 0.5) { z = plot.to; continue; } w = z - plot.from; if (w < 5) { z = plot.from; continue; } }
      const d = 20 + r() * 10, luck = r(), h = z < campus + 10 ? 24 + luck * 24 : 24 + luck * luck * 62, x = side * (17.5 + d / 2 + (r() < 0.2 ? 4 : 0)), at = z - w / 2, face = x - (side * d) / 2;
      const gap = z < bridge + 13 && z > bridge - 13; // where the bridge crosses
      if (!gap) {
        towers.push([x, h / 2, at, d, h, w - 0.6]);
        if (r() < 0.55) { const k = 0.35 + r() * 0.4; towers.push([x + side * 2, h + (h * k) / 2, at, d * 0.66, h * k, w * 0.62]); }
        ledges.push([face - side * 0.35, 5.1, at, 1, 0.5, w - 0.3], [face - side * 0.3, h, at, 1.1, 0.9, w - 0.2]);
        for (let y = 5 + 3.6 * 4; y < h - 4; y += 3.6 * (3 + Math.floor(r() * 3))) ledges.push([face - side * 0.12, y, at, 0.5, 0.32, w - 0.5]);
        const n = Math.round(w / 3.1); if (r() < 0.6) for (let i = 0; i <= n; i++) fins.push([face - side * 0.16, 5 + (h - 5) / 2, at - w / 2 + 0.3 + ((w - 0.6) * i) / n, 0.55, h - 5, 0.42]);
        for (let i = 0; i < 4; i++) roofs.push([x + (r() - 0.5) * d * 0.6, h + 1.2, at + (r() - 0.5) * w * 0.6, 2 + r() * 3, 2.4 + r() * 3, 2 + r() * 3]);
        // Things people fix to buildings. They catch the low sun and throw long shadows down the wall.
        if (z > end) {
          const wall = face - side * 0.02, out = -side, left = at - w / 2 + 1.5, right = at + w / 2 - 1.5;
          for (let i = 0; i < 7; i++) if (r() < 0.75) { const y = 5 + 3.7 * (1 + Math.floor(r() * Math.max(1, (Math.min(h, 34) - 9) / 3.7))) + 0.35; units.push([wall + out * 0.3, y, left + r() * (right - left), 0.55, 0.46, 0.82]); }
          const drain = r() < 0.5 ? left - 0.9 : right + 0.9; pipes.push([wall + out * 0.12, h / 2, drain, 0.13, h, 0.13]);
          for (let y = 3; y < h; y += 4) pipes.push([wall + out * 0.1, y, drain, 0.2, 0.06, 0.2]);
          if (r() < 0.62) for (let i = 0, n = 1 + Math.floor(r() * 3); i < n; i++) awnings.push([wall + out * 0.85, 3.75, left + 1.6 + r() * Math.max(0.1, right - left - 3.2), 1.75, 0.05, 2.9, 0, 0, side * -0.36]);
          if (r() < 0.5 && h > 22) {
            const c = left + 3 + r() * Math.max(0.1, right - left - 6), floors = Math.min(7, Math.floor((h - 9) / 3.7));
            for (let k = 0; k < floors; k++) {
              const y = 8.6 + k * 3.7, X = wall + out * 0.62; ironwork.push([X, y, c, 1.2, 0.06, 4.6]);
              for (const [a, b] of [[0.59, 0]] as const) for (const up of [0.5, 1]) ironwork.push([X + out * a, y + up, c + b, 0.035, 0.035, 4.6]);
              for (const e of [-2.3, 2.3]) for (const up of [0.5, 1]) ironwork.push([X, y + up, c + e, 1.2, 0.035, 0.035]);
              for (let q = 0; q <= 8; q++) ironwork.push([X + out * 0.59, y + 0.5, c - 2.3 + q * 0.575, 0.028, 1, 0.028]);
              if (k) { const dir = k % 2 ? 1 : -1, tilt = Math.atan2(3.7, 3.1); for (const e of [0.12, 0.5]) ironwork.push([X + out * e, y - 1.85, c, 0.04, 0.14, 4.83, dir * tilt]); for (let q = 1; q < 11; q++) ironwork.push([X + out * 0.31, y - 3.7 + (q / 11) * 3.7, c - dir * 1.55 + dir * (q / 11) * 3.1, 0.42, 0.03, 0.2]); }
              for (const e of [-1.9, 1.9]) ironwork.push([X - out * 0.05, y - 0.45, c + e, 1.3, 0.05, 0.05, 0, 0, side * 0.62]);
            }
          }
        }
        if (r() < 0.5) roofs.push([x, h + 8, at, 0.25, 16, 0.25]);
      }
      z -= w;
    }
    kerbs.push([side * 14.2, 0.09, (end + 40) / 2, 6.2, 0.18, 40 - end]);
    // Blocks behind the street and under the flight. From above only their heads show; from the street they are hidden.
    for (let z = 430; z > -400; z -= 27) for (const x of z > 36 ? [31, 66, 104, 150] : side < 0 && z > campus - 140 && z < campus + 140 ? [] : [66, 104, 150]) { const luck = r(), h = (x > 60 ? 38 : 30) + luck * luck * (x > 60 ? 88 : 46), w = 16 + r() * 8; towers.push([side * (x + r() * 7), h / 2, z - 13, 18 + r() * 8, h, w]); if (r() < 0.4) towers.push([side * (x + 2), h + 5, z - 13, 9, 10, 9]); for (let i = 0; i < 4; i++) roofs.push([side * (x + 4) + (r() - 0.5) * 11, h + 0.9, z - 13 + (r() - 0.5) * 11, 1.6 + r() * 3.4, 1.8 + r() * 2.6, 1.6 + r() * 3]); for (const e of [-1, 1]) roofs.push([side * (x + 4), h + 0.4, z - 13 + e * w * 0.46, 20, 1.1, 0.5]); if (r() < 0.45) roofs.push([side * (x + 5), h + 8, z - 11, 0.3, 17, 0.3]); }
  }
  // The skyline beyond, only shapes in the haze. A clear slot is left for the sun.
  for (let i = 0; i < 46; i++) { const x = (r() - 0.5) * 520, h = 40 + r() * 130, w = 18 + r() * 26; if (Math.abs(x - 35) > 48) towers.push([x, h / 2, -430 - r() * 150, w, h, 24]); }
  g.add(scatter(box, facade(), towers), scatter(box, crown, roofs)); near.add(scatter(box, stone, ledges), scatter(box, concrete('#6b5444'), fins), scatter(box, air(new THREE.MeshStandardMaterial({ color: '#2a1c15', roughness: 0.7, metalness: 0.5 })), ironwork), scatter(new RoundedBoxGeometry(1, 1, 1, 1, 0.06), concrete('#8d8c86', 0.6), units), scatter(new THREE.CylinderGeometry(0.5, 0.5, 1, 10), concrete('#3c3a37', 0.6), pipes), scatter(box, cloth(), awnings), scatter(box, concrete('#4d4e50', 0.7), kerbs, false));

  // One tower has come down against the next: floors, columns and torn edges, seen against the sun.
  const wreck = new THREE.Group(), slabs: Place[] = [], posts: Place[] = [];
  for (let f = 0; f < 30; f++) { const cut = f > 21 ? (f - 21) * 1.7 : 0; slabs.push([cut / 2 + (r() - 0.5) * 0.4, f * 3.8, 0, 22 - cut, 0.5, 18]); for (let a = 0; a < 5; a++) for (let b = 0; b < 3; b++) if (a * 5 - 10 > cut - 11 && r() > 0.08) posts.push([a * 5 - 10, f * 3.8 + 1.9, b * 8 - 8, 0.8, 3.8, 0.8]); if (r() > 0.45) slabs.push([(r() - 0.5) * 12, f * 3.8 + 1.9, 9, 5 + r() * 7, 3.6, 0.25]); }
  wreck.add(scatter(box, crown, slabs), scatter(box, crown, posts)); wreck.position.set(-104, -4, campus - 215); wreck.rotation.set(0.05, 0.3, -0.36); g.add(wreck);

  // A road bridge overhead, broken off at one side.
  const deck: Place[] = [[-9, 9.6, bridge, 62, 1.5, 11], [-9, 10.8, bridge + 5.3, 62, 1, 0.3], [-9, 10.8, bridge - 5.3, 62, 1, 0.3], [27, 8.2, bridge, 13, 1.4, 11, 0, 0, -0.42]];
  for (const x of [-12.6, 12.6]) for (const z of [bridge + 3.5, bridge - 3.5]) deck.push([x, 4.4, z, 1.5, 8.9, 1.5]);
  for (let i = 0; i < 9; i++) deck.push([-38 + i * 7, 8.6, bridge, 0.7, 0.9, 10.6]);
  near.add(scatter(box, concrete('#5b5b5a'), deck));

  // Street furniture: lamps, signals, sagging cables. Close things that pass the eye give the rest its distance.
  const poles: Place[] = [], heads: Place[] = [], glow: Place[] = [], cables: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 13; i++) { const s = i % 2 ? 1 : -1, z = 8 - i * 27; if (z < end || plots.some((p) => p.side === s && z < p.from + 4 && z > p.to)) continue; const lean = i === 4 || i === 9 ? s * -0.24 : (r() - 0.5) * 0.04; poles.push([s * 11.9, 4.2, z, 0.17, 8.4, 0.17, 0, 0, lean]); poles.push([s * 10.7 + lean * -8, 8.35, z, 2.6, 0.11, 0.11, 0, 0, lean]); heads.push([s * 9.5 + lean * -8, 8.3, z, 0.95, 0.15, 0.36]); if (i % 3) glow.push([s * 9.5 + lean * -8, 8.215, z, 0.72, 0.02, 0.24]); }
  for (const [i, z] of [-44, bridge + 26, bridge - 41, bridge - 87, bridge - 127].entries()) { if (z < open + 4) continue;
    const from = new THREE.Vector3(-17, 9 + r() * 5, z), to = new THREE.Vector3(17, 8 + r() * 6, z - 6 + r() * 12), mid = from.clone().lerp(to, 0.5); mid.y -= 1.6 + r() * 1.6;
    for (let k = 0; k < 3; k++) cables.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from.clone().add(new THREE.Vector3(0, k * 0.5, 0)), mid.clone().add(new THREE.Vector3(0, k * 0.8, k)), to.clone().add(new THREE.Vector3(0, k * 0.4, 0))), 30, 0.028, 5));
    for (const x of [-5.5, 5.5]) if (i < 4) { heads.push([x, 6.7, z, 0.42, 1.25, 0.36, 0, 0, (r() - 0.5) * 0.12]); poles.push([x, 7.7, z, 0.05, 1.4, 0.05]); }
  }
  const lamp = air(new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 5.4, 2.4) }));
  near.add(scatter(box, steel, poles), scatter(new RoundedBoxGeometry(1, 1, 1, 2, 0.08), steel, heads), scatter(box, lamp, glow, false), new THREE.Mesh(mergeGeometries(cables), dark));

  // Rubble, thickest along the kerbs and under the broken bridge.
  const rock = (detail: number) => { const shape = new THREE.IcosahedronGeometry(0.5, detail), p = shape.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.72 + 0.5 * Math.abs(Math.sin(p.getX(i) * 9.1 + p.getY(i) * 7.3 + p.getZ(i) * 5.7)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } shape.computeVertexNormals(); return shape; };
  const stones: Place[] = [], slabs2: Place[] = [];
  for (let i = 0; i < 1500; i++) { const s = r() < 0.5 ? -1 : 1, heap = i < 420, z = heap ? bridge + (r() - 0.5) * 20 : 20 - r() * (16 - open), x = heap ? 12 + r() * 9 : s * (8.4 + Math.pow(r(), 0.6) * 8), k = 0.08 + Math.pow(r(), 5) * (heap ? 2.2 : .7); stones.push([x, heap ? (1 - Math.abs(z - bridge) / 11) * 1.8 * r() : k * 0.2, z, k * (1 + r()), k * (0.6 + r() * 0.5), k * (1 + r()), r() * 6, r() * 6, r() * 6]); }
  for (let i = 0; i < 60; i++) { const s = r() < 0.5 ? -1 : 1, z = 6 - r() * (2 - open); if (plots.some((p) => p.side === s && z < p.from + 14 && z > p.to)) continue; slabs2.push([s * (11 + r() * 4), 0.35 + r() * 0.5, z, 1 + r() * 2.4, 0.22, 0.8 + r() * 1.7, r() * 0.7, r() * 3, r() * 0.8]); }
  // Traffic barriers.
  const profile = new THREE.Shape([[-0.32, 0], [0.32, 0], [0.32, 0.09], [0.14, 0.34], [0.09, 0.9], [-0.09, 0.9], [-0.14, 0.34], [-0.32, 0.09]].map(([x, y]) => new THREE.Vector2(x, y)));
  const barrier = new THREE.ExtrudeGeometry(profile, { depth: 3, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 }), blocks: Place[] = [];
  for (const [x, z, a] of [[-9.4, 20, 0.1], [-9.1, 16.4, -0.08], [8.6, -52, 0.4], [-9.4, bridge + 21, 0.05], [-9.3, bridge - 19, 0.1], [-8.4, bridge - 22.6, 0.7]] as const) blocks.push([x, 0, z, 1, 1, 1, 0, a, 0]);
  near.add(scatter(rock(2), concrete('#66645f'), stones.filter((s) => s[3] > 0.5)), scatter(rock(0), concrete('#66645f'), stones.filter((s) => s[3] <= 0.5), false), scatter(box, concrete('#6b6964'), slabs2), scatter(barrier, concrete('#8a8780'), blocks));
  g.add(near);
  return { group: g, near };
}
