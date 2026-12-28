/**
 * Page pixels throughout, y down. The wall is seen from slightly below, so a
 * raised panel slides up the screen and shows its dark underside. Flat cells
 * land exactly on their page position, which keeps the DOM and surface aligned.
 */
const shared = /* glsl */ `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uCells;   // height, icon, heat, quiet
uniform ivec2 uGrid;        // columns, rows held (rows wrap)
uniform vec2 uView;         // viewport, px
uniform float uScroll, uR, uLift;
const float S3 = 1.7320508;
const float TILT = .62;     // bottom edge leans out further than the top
const float SHEAR = .56;    // how far below the wall we stand
vec4 cell(ivec2 rc) {
  int row = ((rc.x % uGrid.y) + uGrid.y) % uGrid.y;
  return texelFetch(uCells, ivec2(clamp(rc.y + 1, 0, uGrid.x - 1), row), 0);
}
vec2 centre(ivec2 rc) { return vec2(S3 * uR * (float(rc.y) + .5 * float(rc.x & 1)), 1.5 * uR * float(rc.x)); }
float shrink(float h) { return 1. - .035 * smoothstep(.05, .3, h); }  // gap that opens round a raised panel
vec2 lean(vec2 page) { return vec2(0., -SHEAR) + .13 * (page - vec2(uView.x * .5, uScroll + uView.y * .5)) / uView.y; }
`;

export const vertex = shared + /* glsl */ `
layout(location = 0) in vec3 aCorner;   // unit hexagon, z: 1 panel, 0 back of the wall
layout(location = 1) in vec3 aFacing;   // side normal, z: 1 when part of the top
uniform int uFirstRow;
uniform vec4 uSweep;                    // where a change of theme started (page), how far it has reached
uniform vec2 uTheme;                    // darkness before and after the sweep
out vec2 vLocal; out vec3 vSurface; out float vHeight, vDepth;
flat out vec3 vFacing; flat out ivec2 vCell; flat out float vIcon, vHeat, vNear, vDark, vOpen;
void main() {
  ivec2 rc = ivec2(uFirstRow + gl_InstanceID / uGrid.x, gl_InstanceID % uGrid.x - 1);
  vec4 c = cell(rc);
  float h = c.r;
  vec2 corner = aCorner.xy * shrink(h);
  vec2 page = centre(rc) + corner * uR;
  float z = mix(-.35 * uR, uLift * h * (1. + TILT * corner.y), aCorner.z);
  vec2 screen = page + z * lean(page) - vec2(0., uScroll);
  gl_Position = vec4(screen.x / uView.x * 2. - 1., 1. - screen.y / uView.y * 2., -(z + SHEAR * (page.y - uScroll)) / (uView.y + 400.), 1.);
  vLocal = corner; vSurface = vec3(page, z); vHeight = h; vDepth = aCorner.z; vFacing = aFacing; vCell = rc; vIcon = c.g; vHeat = c.b; vOpen = smoothstep(.2, 1., c.a);
  // Is anything stirring close by? Quiet cells skip all the expensive light.
  vNear = c.b;
  for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) vNear = max(vNear, cell(rc + ivec2(i, j)).b);
  vDark = mix(uTheme.x, uTheme.y, smoothstep(-uR, uR, uSweep.z - length(centre(rc) - uSweep.xy)));
}`;

export const fragment = (steps: number) => shared + /* glsl */ `
in vec2 vLocal; in vec3 vSurface; in float vHeight, vDepth;
flat in vec3 vFacing; flat in ivec2 vCell; flat in float vIcon, vHeat, vNear, vDark, vOpen;
uniform vec3 uCursor;       // page x, y, presence
uniform float uPixel;       // one device pixel in page px
uniform float uTime;        // lava time, seconds
uniform sampler2D uIcons;
out vec4 color;

const vec3 LIGHT = normalize(vec3(-.26, -.80, .62));

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }

ivec2 cellAt(vec2 p) {
  float q = (S3 / 3. * p.x - p.y / 3.) / uR, r = (2. / 3. * p.y) / uR, s = -q - r;
  float rq = round(q), rr = round(r), rs = round(s);
  vec3 d = abs(vec3(rq - q, rr - r, rs - s));
  if (d.x > d.y && d.x > d.z) rq = -rr - rs; else if (d.y > d.z) rr = -rq - rs;
  int row = int(rr);
  return ivec2(row, int(rq) + (row - (row & 1)) / 2);
}
float heightAt(vec2 p) {
  ivec2 rc = cellAt(p); float h = cell(rc).r;
  return uLift * h * (1. + TILT * (p.y - centre(rc).y) / uR);
}
/** Laid by hand: every tile sits a hair high or low, and a hair off true. */
float level(ivec2 rc) { return hash(vec2(rc) + 17.); }
/** Distance outside a unit hexagon, 0 at its edge. */
float outside(vec2 p) { p = abs(p); return max(p.x, dot(p, vec2(.5, .8660254))) - .8660254; }

/** Hot rock by temperature: dull red, orange, gold, and yellow only in the hottest veins. Linear. */
vec3 lava(float t) { t = clamp(t, 0., 1.25); return vec3(2.0 * pow(t, 1.7), .95 * t * t * t, .10 * pow(t, 5.)); }

/** Slow, folded flow. x: thickness of the melt, y: veins where the crust has split. */
vec2 molten(vec2 p) {
  vec2 q = p / uR * 1.25;
  vec2 w = vec2(noise(q + vec2(3.1, uTime * .32)), noise(q * 1.1 + vec2(uTime * -.26, 8.7)));
  vec2 f = q * 1.5 + w * 2.6 + vec2(uTime * .10, uTime * .16);
  float n = noise(f) * .66 + noise(f * 2.3 + w * 1.5) * .34;
  return vec2(n, pow(1. - abs(2. * n - 1.), 3.));
}

/** What the wall faces, as brightness: a dim ceiling, and one tall window with stepped edges up on the right. */
vec2 studio(vec3 r, float rough) {
  float up = -r.y, s = .012 + rough * .35, high = atan(up, r.z);
  float sky = smoothstep(-.2, 1., up + .3 * r.x) + .8 * smoothstep(-.02 - rough, .02 + rough, dot(vec2(r.x, up), vec2(.80, .60)) - .56);
  float edge = 1.17 - .10 * smoothstep(-s, s, r.x + .04) - .10 * smoothstep(-s, s, r.x - .09) - .09 * smoothstep(-s, s, r.x - .21);
  return vec2(sky, smoothstep(-s, s, edge - high) * smoothstep(-s, s, high - edge + .30) * smoothstep(-.16, .20, r.x));
}

vec3 encode(vec3 c) {
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  return c + (hash(gl_FragCoord.xy + 7.) + hash(gl_FragCoord.xy + 31.) - 1.) / 255.;  // hides banding in the near-black
}
/** Film-like shoulder, so bright light rolls off instead of clipping. */
vec3 expose(vec3 c) { return 1. - exp(-c); }

void main() {
  vec2 page = vSurface.xy, screen = gl_FragCoord.xy;
  vec2 uv = (page - vec2(0., uScroll)) / uView;
  float roomy = smoothstep(760., 1340., uView.x);
  float lifted = smoothstep(.0, .22, vHeight);

  // --- Sides: lit from the bed of light behind the wall, so hottest at the foot.
  if (vFacing.z < .5) {
    float toward = max(0., dot(vFacing.xy, LIGHT.xy));
    float along = dot(vLocal, vec2(-vFacing.y, vFacing.x));
    // Molten rock wells up the side: white-gold at the foot, skinning over into dark plates towards the rim.
    vec2 flowAt = vec2(page.x, page.y - vSurface.z * 1.4), m = molten(flowAt);
    float grit = noise(flowAt * .26 + m.x * 5.), hot = smoothstep(.0, .55, vHeat);
    float crust = smoothstep(.30, .72, vDepth * .62 + .42 * grit + .30 * (1. - m.y) - .28 * hot);
    float e = hot * (1.20 - .55 * vDepth) * (.52 + .62 * m.y + .22 * m.x) * (1. - .52 * crust);
    vec3 rock = vec3(.020, .014, .011) * (.35 + grit) * (.4 + toward + .5 * vDepth);
    vec3 night = vec3(.005, .005, .006) + rock * crust * hot + vec3(.03, .031, .034) * pow(vDepth, 9.) * (1. - .6 * hot) + lava(e);
    vec3 day = mix(vec3(.33, .42, .56), vec3(.60, .69, .80), vDepth * .7 + toward * .4);
    day = mix(vec3(.72, .79, .87), day, smoothstep(.02, .16, vHeight));
    day = mix(day, expose(lava(.40 + e * .74)), smoothstep(.12, .5, vHeat));
    color = vec4(encode(mix(day, expose(night), vDark)), 1.);
    return;
  }

  // --- Orientation: awning tilt, a slight crown, a bevel, brushed texture.
  vec2 a = abs(vLocal);
  float rim = .8660254 * shrink(vHeight) - max(a.x, dot(a, vec2(.5, .8660254)));
  vec2 outward = a.x > dot(a, vec2(.5, .8660254)) ? vec2(sign(vLocal.x), 0.) : vec2(.5, .8660254) * sign(vLocal);
  vec2 lamp = normalize(LIGHT.xy);
  // Edges are ground round, so they turn away gradually. Resting tiles have a finer edge than raised ones.
  float turn = clamp(1. - rim / mix(.055, .085, lifted), 0., 1.), bevel = turn * turn * mix(mix(.22, .55, vOpen), 1., lifted);
  float slope = uLift * vHeight * TILT / uR;
  vec3 n = vec3(0., -slope, 1.);
  n.xy += vLocal * mix(.022, .13, lifted);
  vec2 lay = vec2(hash(vec2(vCell) + 3.), hash(vec2(vCell) + 9.)) - .5;
  n.xy += lay * .07 * (1. - .6 * lifted);
  // The surface itself: slow unevenness from polishing, then fine stone grain and the odd open pore.
  float cloud = noise(page * .021 + lay * 40.), fine = noise(page * .62), grain = hash(floor(screen)) - .5;
  float pore = smoothstep(.80, .93, noise(page * .47 + 40.)) * smoothstep(.45, .8, noise(page * .06 + 9.));
  n.xy += (vec2(noise(page * .05), noise(page * .05 + 31.)) - .5) * .009 + (vec2(fine, noise(page * .62 + 13.)) - .5) * mix(.006, .012, vDark);
  // Where one tile stands above the next, the light catches one side and leaves a thread of shade on the other.
  float drop = level(cellAt(page + outward * (rim + .25) * uR)) - level(vCell), faces = dot(outward, lamp);
  float ledge = max(0., drop) * max(0., faces) * exp(-rim * 13.) * (1. - lifted) * mix(.35, 1., vOpen);
  float catching = max(0., -drop) * max(0., faces) * turn * (1. - lifted) * mix(.35, 1., vOpen);

  // --- Engraved icon, all but invisible until its cell rises and light fills the cut.
  float groove = 0., lip = 0.;
  if (vIcon > .5 && vHeat > .01) {
    vec2 q = vLocal / 1.05 + .5;
    if (all(greaterThan(q, vec2(0.))) && all(lessThan(q, vec2(1.)))) {
      float i = vIcon - 1.;
      groove = texture(uIcons, vec2((q.x + i) * .25, q.y)).r;
      lip = max(0., texture(uIcons, vec2((q.x + i) * .25, q.y - 1.6 / uR)).r - groove);
    }
    groove *= smoothstep(.1, .6, vHeat);
    lip *= smoothstep(.1, .6, vHeat);
  }
  // The bevel turns the light but is too narrow to hold a picture of the room.
  vec3 polished = normalize(n);
  n = normalize(n + vec3(outward * bevel * .85, 0.));
  float rough = .016 + .022 * cloud + .012 * fine;

  // --- What the neighbours do to this point: hide the lamp above, and let light out below.
  float ao = 0., shade = 0., spill = 0., edge = 0.; vec2 from = vec2(0.);
  if (vNear > .004) {
    for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) {
      if (i == 0 && j == 0) continue;
      ivec2 rc = vCell + ivec2(i, j);
      vec4 c = cell(rc);
      if (c.b < .004 && c.r < .004) continue;
      float d = max(0., outside((page - centre(rc)) / uR));
      ao += clamp(uLift * (c.r - vHeight) / uR, 0., 1.) * exp(-d * 3.4);
      // Light escapes from under a cell only onto what lies lower than it.
      float open = smoothstep(.0, .6, c.b) * smoothstep(.02, .32, c.b - vHeight);
      if (open <= 0. || d > 2.2) continue;
      spill += open * exp(-d * 1.5) / (1. + 9. * d * d);
      edge += open * exp(-d * 15.);
      from += open * exp(-d * 5.) * normalize(centre(rc) - page);
    }
    float reach = uR * 2.1, jitter = fract(52.9829 * fract(dot(screen, vec2(.06711, .00584))));
    if (ao > .001) for (int i = 0; i < ${steps}; i++) {  // nothing near stands higher, so nothing can cast a shadow
      float t = reach * (float(i) + .5 + .5 * jitter) / float(${steps});
      float over = heightAt(page + LIGHT.xy * t) - (vSurface.z + LIGHT.z * t);
      shade = max(shade, smoothstep(-1., 4. + t * .7, over) * (1. - .55 * t / reach));
    }
  }

  vec3 view = normalize(vec3(-lean(page), 1.));
  view = normalize(view + vec3((uv.x - .5) * -.55 * mix(.15, 1., roomy), (uv.y - .5) * -.75, 0.));
  float light = max(0., dot(n, LIGHT)), facingLight = faces;
  vec3 r = reflect(-view, polished);
  r.y -= uScroll / uView.y * .10;   // scrolling moves the reflection, never the wall
  vec2 room = studio(normalize(r), rough);
  float fresnel = pow(1. - max(0., dot(polished, view)), 4.);

  // --- Seams: ticks at the corners that grow into outlines.
  float px = uPixel / uR;
  float awake = max(uCursor.z * exp(-pow(length(page - uCursor.xy) / (uR * 4.6), 2.)), clamp(vNear * 1.2, 0., 1.) * .5);
  vec2 v0 = vec2(0., sign(vLocal.y)), v1 = vec2(sign(vLocal.x) * .8660254, sign(vLocal.y) * .5);
  float corner = min(length(vLocal - v0), length(vLocal - v1));
  // A joint runs all the way round. It is faint behind words, and opens up near the pointer.
  float trace = max(mix(.16, .62, vOpen) + .25 * (1. - smoothstep(.05, .30, corner)), smoothstep(.06, .62, awake));
  float width = .55 / uR + .006;
  float seam = (1. - smoothstep(width, width + px * 1.2, rim)) * min(1., trace);
  float under = smoothstep(width, width + px, rim) * (1. - smoothstep(width + px * 1.5, width + px * 3.5, rim)) * min(1., trace) * (1. - lifted) * max(0., -faces);

  vec3 night = vec3(0.), day = vec3(0.);
  // --- The lava stays in the gaps. Cells beside it only catch a faint warm reflection.
  // It is firelight, so it breathes a little, and the rounded edges turned towards it catch the most.
  float breath = spill > .001 ? .82 + .36 * noise(vec2(page.x / uR * .5, uTime * .9 + page.y / uR * .3)) : 1.;
  float glow = min(1., spill * .55 + edge * .45) * breath, warmEdge = turn * clamp(dot(outward, from), 0., 1.) * breath;

  if (vDark > .001) {
    // --- Honed black stone: almost no colour of its own, shaped by one cool window.
    float tone = .86 + .28 * hash(vec2(vCell) + 5.);
    vec3 c = vec3(.00115, .00112, .00115) * tone * (.45 + 1.2 * light * (1. - .85 * shade)) * (.78 + .44 * cloud) * (1. - .45 * pore);
    c += vec3(.95, .97, 1.) * (room.x * .0011 + room.y * .0068) * (1. + lifted * .9 + fresnel * 3.) * (1. - .65 * shade) * (.80 + .40 * fine) * (1.12 - .35 * cloud) * (1. - .6 * pore);
    c += vec3(.9, .95, 1.) * smoothstep(.9, 1., noise(page * 1.35 + 70.)) * .0022 * light * (1. - shade) * vOpen;   // mineral flecks
    c += (bevel * mix(.012, .10, lifted) + catching * .010) * vec3(1., 1.05, 1.2) * max(0., facingLight) * (1. - shade);
    c *= 1. - .62 * ledge;
    c *= (1. - .5 * lifted * smoothstep(.35, -.80, vLocal.y)) * (1. - .6 * clamp(ao, 0., 1.));
    c = mix(c, vec3(.0003), seam * mix(.72, .95, awake));
    c += under * vec3(.010, .0105, .012);
    // The gold: a bright line where it leaves the gap, then a quick fall across the stone.
    c += vec3(1., .36, .045) * (glow * .046 * (.72 + .56 * fine) * (1. - .5 * pore) + warmEdge * .10);
    // Cooling light left in the joints after a cell has closed.
    c += lava(vHeat * (1. - smoothstep(width, width + .07, rim)) * 1.05 * (1. - lifted));
    c += lava(groove * .72) + lip * vec3(.02);
    night = expose(c * 1.15);
  }
  if (vDark < .999) {
    // --- Porcelain: white glaze under a blue sky.
    float tone = .985 + .03 * hash(vec2(vCell) + 5.);
    vec3 c = vec3(.875, .897, .925) * tone * (.74 + .46 * light * (1. - .5 * shade)) * (.988 + .024 * cloud);
    vec3 sky = mix(vec3(.40, .60, .90), vec3(.62, .77, .97), clamp(room.x * .6, 0., 1.));
    c = mix(c, sky, (.10 + .17 * lifted + .4 * fresnel) * (1. - .5 * shade));
    c += vec3(.085, .078, .062) * room.y * (1. - .5 * shade);
    // Shade is the sky's light alone, so it is blue, and deepest where a tile meets the wall.
    c *= mix(vec3(1.), vec3(.60, .71, .88), shade * .58);
    c += (bevel * mix(.16, .30, lifted) + catching * .10) * max(0., facingLight) * (1. - shade);
    c *= mix(vec3(1.), vec3(.74, .81, .91), bevel * max(0., -facingLight));
    c *= mix(vec3(1.), vec3(.78, .85, .94), ledge);
    c *= mix(vec3(1.), vec3(.86, .90, .96), lifted * smoothstep(.35, -.80, vLocal.y));
    c *= mix(vec3(1.), vec3(.58, .67, .80), clamp(ao, 0., 1.) * .85);
    c *= 1. + grain * .010 - .035 * pore * vOpen;
    c = mix(c, c * vec3(.50, .60, .74), seam * mix(.42, .8, awake) * (1. - .75 * lifted));
    c += under * vec3(.08);
    // Sunlight from behind: a tint, since white cannot get brighter.
    float e = min(1., glow * .26 + warmEdge * .40);
    c = mix(c, min(vec3(1.), c * vec3(1.16, .95, .42) + vec3(.10, .05, 0.)), e * .9);
    c = mix(c, vec3(.93, .60, .10), groove * .9);
    day = c;
  }
  color = vec4(encode(mix(day, night, vDark)), 1.);
}`;
