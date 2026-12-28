import * as THREE from 'three';

/** The key light's shadow box, in scene units. The filter below needs both numbers. */
export const SHADOW = { half: 2.4, depth: 10 };

/**
 * Shadows that behave: crisp where a thing touches, softer the further the
 * shadow falls. For each point it looks for what is blocking the light, and
 * blurs by the gap between the two (percentage-closer soft shadows).
 *
 * A light's `shadow.radius` is its apparent size, in hundredths. Negative means
 * the light comes in through a window: four tall panes, cut out of the beam
 * itself, so they fall over whatever stands in the way.
 *
 * Fur draws many layers per pixel, so materials that define FUR take fewer samples.
 */
const filter = /* glsl */ `
#if defined( SHADOWMAP_TYPE_BASIC )
  float softBar( float x, float a, float b, float s ) { return smoothstep( a - s, a + s, x ) * ( 1. - smoothstep( b - s, b + s, x ) ); }
  /** The window, seen from the sun. p in scene units from the middle of the beam. */
  float throughWindow( vec2 p ) {
    float s = .045;
    float across = softBar( p.x, -1.62, -.66, s ) + softBar( p.x, -.56, 1.62, s );
    float down = softBar( p.y, -1.60, .99, s ) + softBar( p.y, 1.08, 1.75, s );
    return across * down;
  }
  float getShadow( sampler2D map, vec2 size, float intensity, float bias, float radius, vec4 coord ) {
    vec3 c = coord.xyz / coord.w;
    c.z += bias;
    float lit = 1.;
    #ifdef FUR
      const int LOOK = 2, TAPS = 3; // sixteen layers of fur average out the rest
      vec2 slope = vec2( 0. );
      c.z -= .0045;
    #else
      const int LOOK = 8, TAPS = 13;
      // How the surface itself leans in light space, so a wide blur never shades a flat plane with itself.
      vec3 dx = dFdx( c ), dy = dFdy( c );
      float det = dx.x * dy.y - dx.y * dy.x;
      vec2 slope = abs( det ) < 1e-12 ? vec2( 0. ) : vec2( dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z ) / det;
      slope = clamp( slope, -1.6, 1.6 );
    #endif
    if ( c.x > 0. && c.x < 1. && c.y > 0. && c.y < 1. && c.z < 1. ) {
      const float WIDTH = ${(SHADOW.half * 2).toFixed(1)}, DEPTH = ${SHADOW.depth.toFixed(1)};
      if ( radius < 0. ) lit = throughWindow( ( c.xy - .5 ) * WIDTH );
      float spread = abs( radius ) * .01, turn = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) * 6.2831853;
      float near = 0., found = 0.;
      // Outside the panes there is no sun to block, so nothing to look for.
      if ( lit > .004 ) for ( int i = 0; i < LOOK; i ++ ) {
        float a = float( i ) * 2.3999632 + turn;
        vec2 o = vec2( cos( a ), sin( a ) ) * sqrt( ( float( i ) + .5 ) / float( LOOK ) ) * spread * 1.3 / WIDTH;
        float z = textureLod( map, c.xy + o, 0. ).r;
        if ( z < c.z + dot( o, slope ) - .0004 ) { near += z; found += 1.; }
      }
      if ( found > 0. ) {
        float gap = max( 0., c.z - near / found ) * DEPTH;
        float blur = clamp( gap * spread, .0035, spread * 1.6 ) / WIDTH;
        float clear = 0.;
        for ( int i = 0; i < TAPS; i ++ ) {
          float a = float( i ) * 2.3999632 + turn;
          vec2 o = vec2( cos( a ), sin( a ) ) * sqrt( ( float( i ) + .5 ) / float( TAPS ) ) * blur;
          clear += step( c.z + dot( o, slope ) - .0004, textureLod( map, c.xy + o, 0. ).r );
        }
        lit *= clear / float( TAPS );
      }
    } else if ( radius < 0. ) lit = 0.;
    return mix( 1., lit, intensity );
  }
#elif defined( SHADOWMAP_TYPE_PCF )`;

let done = false;
/** Swap three's fixed blur for the filter above. Before any material compiles. */
export function useSoftShadows(renderer: THREE.WebGLRenderer) {
  renderer.shadowMap.type = THREE.BasicShadowMap; // raw depths, which the filter reads itself
  if (done) return;
  done = true;
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment, mark = /#if defined\( SHADOWMAP_TYPE_PCF \)(\s+float getShadow\()/;
  if (!mark.test(chunk)) {
    console.warn('Soft shadows: three has changed, using its own.');
    renderer.shadowMap.type = THREE.PCFShadowMap;
    return;
  }
  THREE.ShaderChunk.shadowmap_pars_fragment = chunk.replace(mark, (_, rest) => `${filter}${rest}`);
}
