/**
 * Page pixels throughout, y down. The wall is seen from slightly below, so a
 * raised panel slides up the screen and shows its dark underside. Flat cells
 * land exactly on their page position, which keeps the DOM and surface aligned.
 */
const shared = /* glsl */ `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uCells;   // height, icon, -, -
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
out vec2 vLocal; out vec3 vSurface; out float vHeight, vDepth; flat out vec3 vFacing; flat out ivec2 vCell; flat out float vIcon;
void main() {
  ivec2 rc = ivec2(uFirstRow + gl_InstanceID / uGrid.x, gl_InstanceID % uGrid.x - 1);
  vec4 c = cell(rc);
  float h = c.r;
  vec2 corner = aCorner.xy * shrink(h);
  vec2 page = centre(rc) + corner * uR;
  float z = mix(-.35 * uR, uLift * h * (1. + TILT * corner.y), aCorner.z);
  vec2 screen = page + z * lean(page) - vec2(0., uScroll);
  gl_Position = vec4(screen.x / uView.x * 2. - 1., 1. - screen.y / uView.y * 2., -(z + SHEAR * (page.y - uScroll)) / (uView.y + 400.), 1.);
  vLocal = corner; vSurface = vec3(page, z); vHeight = h; vDepth = aCorner.z; vFacing = aFacing; vCell = rc; vIcon = c.g;
}`;

export const fragment = (steps: number) => shared + /* glsl */ `
in vec2 vLocal; in vec3 vSurface; in float vHeight, vDepth; flat in vec3 vFacing; flat in ivec2 vCell; flat in float vIcon;
uniform vec3 uCursor;       // page x, y, presence
uniform vec4 uClusters[6];  // centre, half length, strength
uniform vec4 uShade;        // something resting on the wall: centre, radii
uniform float uPixel;       // one device pixel in page px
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

/** How awake the wall is here: draws the seams out from ticks to full outlines. */
float presence(vec2 p) {
  float a = uCursor.z * exp(-pow(length(p - uCursor.xy) / (uR * 4.6), 2.));
  for (int i = 0; i < 6; i++) {
    vec4 c = uClusters[i];
    vec2 d = p - c.xy; d.y -= clamp(d.y, -c.z, c.z);
    a = max(a, c.w * exp(-pow(max(0., length(d) - uR * 1.4) / (uR * 3.4), 2.)));
  }
  return a;
}

/** The world opposite the wall: evening-blue sky, a bright quarter upper right, and a lit facade with stepped edges. */
vec3 surroundings(vec3 r, float rough) {
  float up = -r.y;
  vec3 sky = mix(vec3(.075, .165, .325), vec3(.225, .405, .585), smoothstep(-.2, 1., up + .3 * r.x));
  sky = mix(sky, vec3(.44, .62, .74), .55 * smoothstep(-.02 - rough, .02 + rough, dot(vec2(r.x, up), vec2(.80, .60)) - .56));
  float s = .012 + rough * .35;
  float high = atan(up, r.z);
  float edge = 1.17 - .10 * smoothstep(-s, s, r.x + .04) - .10 * smoothstep(-s, s, r.x - .09) - .09 * smoothstep(-s, s, r.x - .21);
  float facade = smoothstep(-s, s, edge - high) * smoothstep(-s, s, high - edge + .30);
  return sky + vec3(.50, .52, .50) * facade * smoothstep(-.16, .20, r.x);
}

void main() {
  vec2 page = vSurface.xy, screen = gl_FragCoord.xy;
  vec2 uv = (page - vec2(0., uScroll)) / uView;
  float roomy = smoothstep(760., 1340., uView.x);  // on narrow screens text spans the full width
  float awake = presence(page);
  float lifted = smoothstep(.0, .22, vHeight);

  // --- Sides: nearly black, with a little sky caught near the lip.
  if (vFacing.z < .5) {
    float toward = max(0., dot(vFacing.xy, LIGHT.xy));
    vec3 side = mix(vec3(.006, .010, .019), vec3(.034, .056, .092), pow(vDepth, 3.) * .7 + toward * .5);
    // A panel that has barely moved shows a sliver too thin to be dark.
    side = mix(vec3(.075, .155, .29), side, smoothstep(.02, .16, vHeight));
    color = vec4(pow(side, vec3(1. / 2.2)), 1.);
    return;
  }

  // --- Orientation: awning tilt, a slight crown, a bevel, brushed texture.
  vec2 a = abs(vLocal);
  float rim = .8660254 * shrink(vHeight) - max(a.x, dot(a, vec2(.5, .8660254)));
  vec2 outward = a.x > dot(a, vec2(.5, .8660254)) ? vec2(sign(vLocal.x), 0.) : vec2(.5, .8660254) * sign(vLocal);
  float bevel = (1. - smoothstep(.0, .075, rim)) * lifted;
  float slope = uLift * vHeight * TILT / uR;
  vec3 n = vec3(0., -slope, 1.);
  n.xy += vLocal * .13 * lifted;
  float brush = noise(page * vec2(.9, .055)) - .5, grain = hash(floor(screen)) - .5;
  n.xy += vec2(brush * .003 + grain * .007, grain * .007 + (noise(page * .012) - .5) * .008);

  // --- Engraved icon: a groove with a lit lower lip.
  float groove = 0., lip = 0.;
  if (vIcon > .5) {
    vec2 q = vLocal / 1.05 + .5;
    if (all(greaterThan(q, vec2(0.))) && all(lessThan(q, vec2(1.)))) {
      float i = vIcon - 1.;
      groove = texture(uIcons, vec2((q.x + i) * .25, q.y)).r;
      lip = max(0., texture(uIcons, vec2((q.x + i) * .25, q.y - 1.6 / uR)).r - groove);
    }
  }
  // The bevel turns the light but is too narrow to hold a picture of the world.
  vec3 polished = normalize(n);
  n = normalize(n + vec3(outward * bevel * .85, 0.));

  // --- Occlusion and cast shadow, read from the same heights that move the panels.
  float ao = 0., shade = 0.;
  if (awake > .015) {
    bool odd = (vCell.x & 1) == 1;
    int k = odd ? 1 : 0;
    ivec2 step6[6] = ivec2[6](ivec2(0,1), ivec2(1,k), ivec2(1,k-1), ivec2(0,-1), ivec2(-1,k-1), ivec2(-1,k));
    vec2 dir6[6] = vec2[6](vec2(1,0), vec2(.5,.8660254), vec2(-.5,.8660254), vec2(-1,0), vec2(-.5,-.8660254), vec2(.5,-.8660254));
    for (int i = 0; i < 6; i++) {
      float rise = uLift * cell(vCell + step6[i]).r - vSurface.z;
      float gap = .8660254 - dot(vLocal, dir6[i]);
      ao += clamp(rise / uR, 0., 1.) * exp(-gap * 3.4);
    }
    float reach = uR * 2.1, jitter = fract(52.9829 * fract(dot(screen, vec2(.06711, .00584))));
    for (int i = 0; i < ${steps}; i++) {
      float t = reach * (float(i) + .25 + .75 * jitter) / float(${steps});
      vec2 q = page + LIGHT.xy * t;
      float over = heightAt(q) - (vSurface.z + LIGHT.z * t);
      shade = max(shade, smoothstep(0., 3. + t * .22, over) * (1. - .45 * t / reach));
    }
  }
  vec2 rest = (page - uShade.xy) / max(uShade.zw, vec2(1.));
  shade = max(shade, .55 * step(1.5, uShade.z) * exp(-dot(rest, rest) * 1.6));

  // --- Blue satin: pigment lit by one light, under a soft reflection.
  vec3 view = normalize(vec3(-lean(page) + vec2(0., .0), 1.));
  view = normalize(view + vec3((uv.x - .5) * -.55 * mix(.15, 1., roomy), (uv.y - .5) * -.75, 0.));
  float light = max(0., dot(n, LIGHT));
  vec3 pigment = mix(vec3(.085, .195, .375), vec3(.105, .180, .365), smoothstep(.35, 1.1, uv.y));
  pigment *= mix(1., .62, lifted);
  vec3 body = pigment * (.50 + 1.02 * light * (1. - .82 * shade));
  vec3 r = reflect(-view, polished);
  r.y -= uScroll / uView.y * .10;   // scrolling moves the reflection, never the wall
  vec3 mirror = surroundings(normalize(r), .035);
  float gloss = mix(.36, .54, lifted) + .25 * pow(1. - max(0., dot(polished, view)), 4.);
  vec3 c = mix(body, mirror, gloss * (1. - .55 * shade));
  // Upper bevels catch the light, lower ones lose it.
  float facingLight = dot(outward, normalize(LIGHT.xy));
  c += bevel * lifted * vec3(.62, .74, .84) * max(0., facingLight) * .42 * (1. - shade);
  c *= 1. - bevel * max(0., -facingLight) * .35;
  // The panel above keeps light off the top of the one below it.
  c *= 1. - .50 * lifted * smoothstep(.35, -.80, vLocal.y);
  c *= 1. - .58 * clamp(ao, 0., 1.);
  c *= 1. + brush * .05 + grain * .028;

  // --- Seams: ticks at the corners that grow into outlines.
  float px = uPixel / uR;
  vec2 v0 = vec2(0., sign(vLocal.y)), v1 = vec2(sign(vLocal.x) * .8660254, sign(vLocal.y) * .5);
  float corner = min(length(vLocal - v0), length(vLocal - v1));
  float reachOut = mix(.13, .60, smoothstep(.06, .62, awake));
  float width = .55 / uR + .006;
  float seam = (1. - smoothstep(width, width + px * 1.2, rim)) * (1. - smoothstep(reachOut - .05, reachOut, corner));
  c = mix(c, vec3(.018, .035, .065), seam * mix(.24, .88, smoothstep(.02, .6, awake)));
  // Hairline of light under each seam, so it reads as a cut and not a drawn line.
  float under = smoothstep(width, width + px, rim) * (1. - smoothstep(width + px * 1.5, width + px * 3., rim)) * (1. - smoothstep(reachOut - .05, reachOut, corner));
  c += under * (1. - lifted) * max(0., -vLocal.y) * vec3(.05, .07, .08);
  c = mix(c, c * .42, groove * .85) + lip * vec3(.12, .15, .17);

  // Reading side of the page: dark enough for white text at 4.5:1.
  c *= mix(vec3(.46, .63, .84), vec3(.86, .92, .97), smoothstep(.36, .85, uv.x * roomy)) * mix(.83, .95, roomy);

  color = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1.);
}`;
