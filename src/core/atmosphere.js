// Haze that glows toward the sun. three's fog fades everything to one colour; here the fog takes
// on the sun's glow when you look toward it, matching the sky dome's horizon, so distant hills
// and trees melt into a warm haze on the sunny side and a cooler one on the other.
// Also a gentle colour grade on every surface (highlights roll off softly, shadows lean warm),
// applied to the sky and lake too so the horizon stays seamless.
// Patches the built-in fog shader code, so it must be imported before anything is first drawn.
import { overLand, horizon } from './bend.js'; // (the world is drawn on a ball: it changes three's shaders too, and before this file does)
import * as THREE from 'three';

// plain objects (not Vector3/Color), so every material shares them instead of copying
const sunView = { x: 0, y: 1, z: 0 }, glow = { x: 0, y: 0, z: 0 }, cool = { x: 0, y: 0, z: 0, w: 0 };
// height haze (docs/beauty-and-discovery.md step 4): x its density at the base, y the most it can come to, z the base's height, w on (1) or off; and what w has over 1 (0..1) is how much of a sea of cloud lies in the valleys (world/cloudsea.js)
const hfog = { x: 0, y: 0.3, z: 0, w: 0 };
// the path lamps: positions in view space, and how brightly they burn (x); y: how high the camera stands, for the height haze
export const MAX_LAMPS = 12;
/** How fast the haze in low ground thins with height (per metre). */
const FALLOFF = '0.07';
/** The height (m) of the top of the sea of cloud (world/cloudsea.js). */
export const CLOUD_SEA = 26;
const lampView = new Float32Array(MAX_LAMPS * 3), lampInfo = { x: 0, y: 0 };
/** Who rolls off the bright end (END_GLSL): x 1, each material for itself; 0, the last pass, once the glow is in (systems/post.js, on Ultra). */
export const brightEnd = { x: 1, y: 0 };
/** x: how much of the ordinary haze the land takes, its waters, and all there is on it: below 1 they show through it far off as pale shapes, 1 in fog, when they are lost (main.js sets it). */
export const landAir = { x: 0.62, y: 0 };
const extra = { brightEnd: { value: brightEnd }, fogSunView: { value: sunView }, fogGlow: { value: glow }, fogCool: { value: cool }, fogHeight: { value: hfog }, landAir: { value: landAir }, lampView: { value: lampView }, lampInfo: { value: lampInfo } };
Object.assign(THREE.UniformsLib.fog, extra);
Object.values(THREE.ShaderLib).forEach((s) => { if (s.uniforms && s.uniforms.fogColor) Object.assign(s.uniforms, extra); });

/**
 * GLSL: the bright end. The screen cuts off all that is over full brightness, and sunlit snow lay there whole: a flat white, without a
 * dune or a shade of blue in it. So it is eased in from 0.8 up, reaching full white at 1.2 (extended Reinhard, bent only above 0.8; the
 * brightest snow comes to 1.17). Keyed halfway between a colour's brightness and its weakest part, so on what is white: the desert's
 * sand, whose red alone is over the limit, keeps its yellow and its ripples, as grass and lamplight keep theirs.
 */
export const END_GLSL = `
vec3 meadowEnd( vec3 g ) {
  float w = 0.5 * ( dot( g, vec3( 0.299, 0.587, 0.114 ) ) + min( g.r, min( g.g, g.b ) ) ), x = ( w - 0.8 ) / 0.2;
  return x <= 0.0 ? g : g * ( 0.8 + 0.2 * x * ( 1.0 + x * 0.25 ) / ( 1.0 + x ) ) / w;
}
`;
/** GLSL: the colour grade. Custom shaders (sky, lake) prepend this, call meadowGrade() last and hold `brightEnd` among their uniforms. */
export const GRADE_GLSL = END_GLSL + `
uniform vec2 brightEnd;
vec3 meadowGrade( vec3 g ) {
  float l = dot( g, vec3( 0.299, 0.587, 0.114 ) );
  g = mix( vec3( l ), g, 1.08 );                         // a touch richer
  g = g / ( 1.0 + 0.3 * g ) * 1.2;                      // soft shoulder on the brightest greens
  g += vec3( 0.018, 0.010, -0.004 ) * ( 1.0 - smoothstep( 0.0, 0.6, l ) ); // warm, lifted shade
  return brightEnd.x > 0.5 ? meadowEnd( g ) : g;
}
`;
/** GLSL: the haze colour toward a direction (world or view space, matching `sunD`). */
export const HAZE_GLSL = `
vec3 meadowHaze( vec3 fogC, vec3 glowC, vec3 dir, vec3 sunD ) {
  float s = max( dot( normalize( dir ), sunD ), 0.0 );
  return fogC + glowC * ( pow( s, 5.0 ) * 0.16 + pow( s, 40.0 ) * 0.3 + pow( s, 2.0 ) * 0.08 );
}
// (at dusk the haze turns cool, lavender and blue, on the side of the sky away from the sun: rgb the colour, w how much)
vec3 meadowHazeCool( vec3 hz, vec3 dir, vec3 sunD, vec4 coolC ) {
  if ( coolC.w < 0.01 ) return hz;
  float away = 0.5 - 0.5 * dot( normalize( dir ), sunD );
  return mix( hz, coolC.rgb, coolC.w * smoothstep( 0.25, 0.95, away ) );
}
`;

/**
 * GLSL: how much of the haze's colour lies before a point `far` metres off and `up` above the eye (0..1). One sum for the land, its waters, the trees' cards and all that stands or walks about: near you things fade into the ordinary haze
 * (`f`: how far), but never all the way, and beyond that it thickens only slowly, so hills, woods and mountains kilometres off still stand as pale shapes against the sky. To that comes what pools in low ground (Quílez's height fog): denser
 * the lower the line of sight runs, but a veil and never more (setHeightHaze). (Until 2026-12-27 the land took only the first, and what stood on it both, and no limit: from a hilltop the trees of a valley were white cut-outs on green grass.)
 * Shaders of our own prepend it, hold `landAir` and `fogHeight` among their uniforms (HAZE_U) and say how high the `eye` is.
 */
export const LAND_HAZE_GLSL = `
uniform vec2 landAir;
uniform vec4 fogHeight;
float landHaze( float f, float far, float up, float eye ) {
  f = f * landAir.x + ( 1.0 - landAir.x ) * ( 1.0 - exp( - far / 3500.0 ) );
  if ( fogHeight.w < 0.5 ) return f;
  float ry = up / max( far, 0.001 ), ro = eye - fogHeight.z;
  float much = max( 0.0, fogHeight.x / ${FALLOFF} * ( abs( ry ) > 0.0005 ? ( exp( - ro * ${FALLOFF} ) - exp( - ( ro + up ) * ${FALLOFF} ) ) / ry : far * ${FALLOFF} * exp( - ro * ${FALLOFF} ) ) ); // (written as one share of the other it was, from more than a kilometre up, nothing times infinity)
  return 1.0 - ( 1.0 - f ) * exp( - fogHeight.y * ( 1.0 - exp( - much / fogHeight.y ) ) );
}
`;
export const HAZE_U = { landAir: extra.landAir, fogHeight: extra.fogHeight };

/** GLSL, in a fragment shader with haze: `seen`, the way in which this point is seen. vFogPos is where it lies on the plane (its haze, its shade and its shadow are reckoned there); it is drawn as far below that as the ball has curved away (core/bend.js), and the sun's glow in the haze has to meet the glow in the sky behind it. */
export const SEEN_GLSL = 'vec3 seen = vFogPos - bendUp.xyz * ( dot( vFogPos, vFogPos ) * bendInfo.x * 0.5 );\n\t';

const C = THREE.ShaderChunk;
C.fog_pars_vertex = C.fog_pars_vertex.replace('varying float fogDepth;', 'varying float fogDepth;\n\tvarying vec3 vFogPos;');
C.fog_vertex = C.fog_vertex.replace('fogDepth = - mvPosition.z;', 'fogDepth = - mvPosition.z;\n\tvFogPos = mvPosition.xyz;');
C.fog_pars_fragment = GRADE_GLSL + HAZE_GLSL + LAND_HAZE_GLSL + C.fog_pars_fragment.replace('varying float fogDepth;', `varying float fogDepth;
\tvarying vec3 vFogPos;
\tuniform vec3 fogSunView;
\tuniform vec3 fogGlow;
\tuniform vec4 fogCool;
\tuniform vec3 lampView[ ${MAX_LAMPS} ];
\tuniform vec2 lampInfo;
\tfloat seaMist() {
\t\tif ( fogHeight.w < 1.01 ) return 0.0;
\t\tfloat up = lampInfo.y + dot( viewMatrix[ 1 ].xyz, vFogPos ) - ${CLOUD_SEA}.0;
\t\treturn ( fogHeight.w - 1.0 ) * 0.85 * smoothstep( 10.0, 0.0, up ) * smoothstep( - 14.0, - 1.0, up ) * smoothstep( 120.0, 460.0, length( vFogPos ) );
\t}
\tvec3 meadowLamps( vec3 p ) {
\t\tvec3 l = vec3( 0.0 );
\t\tif ( lampInfo.x < 0.01 ) return l;
\t\tfor ( int i = 0; i < ${MAX_LAMPS}; i ++ ) {
\t\t\tfloat d = distance( p, lampView[ i ] );
\t\t\tfloat k = clamp( 1.0 - d / 9.0, 0.0, 1.0 );
\t\t\tl += k * k * ( 0.35 + 0.65 * k );
\t\t}
\t\treturn l * vec3( 1.0, 0.68, 0.36 ) * lampInfo.x;
\t}`);
// warm light from the lamps on everything near them (lit materials, after their own lighting)
C.aomap_fragment = C.aomap_fragment + `
#ifdef USE_FOG
\treflectedLight.directDiffuse += diffuseColor.rgb * meadowLamps( vFogPos ) * 1.4;
#endif
`;
// the haze itself (landHaze, above), in its sun-tinted colour. The camera's height comes in lampInfo.y, not from cameraPosition: three hands that to
// Standard materials and to shaders of our own, but not to Lambert ones, where it read 0. So until 2026-12-25 grass, flowers, leaves and animals on
// high ground were hazed as if seen from the bottom of the sea of haze, and stood white on a green hill.
C.fog_fragment = C.fog_fragment.replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', `fogFactor = max( landHaze( fogFactor, length( vFogPos ), dot( viewMatrix[ 1 ].xyz, vFogPos ), lampInfo.y ), seaMist() );
	` + SEEN_GLSL + 'gl_FragColor.rgb = mix( gl_FragColor.rgb, meadowHazeCool( meadowHaze( fogColor, fogGlow, seen, fogSunView ), seen, fogSunView, fogCool ), fogFactor );') + '\ngl_FragColor.rgb = meadowGrade( gl_FragColor.rgb );\n';
if (!C.fog_fragment.includes('meadowHaze')) console.warn('Sun haze: fog shader code not as expected; plain fog used.');

/**
 * The air grows clear with height: `air`'s `fogNear` and `fogFar`, the distances between which the haze closes, are changed for a camera `y` above the sea (main.js, once a frame, before anything
 * is given them). The haze lies low, and it is what you look through on the way down that counts. Within 25 m of the land about you nothing changes; above that the haze draws back, until from
 * 225 m up the land has its own colours for two kilometres and more, and only the last stretch before the horizon fades. (Until 2026-12-26 it closed a third of a kilometre off however high you
 * were, and the whole country under an aeroplane lay beneath a milky veil.) A heavy air, a swamp's or an evening's, stays a little heavier. `thick` (0..1): fog, and half of rain and snow, which
 * you do not see through from above either. `reach`: how far out there is land in the picture (world/terrain.js landEnd): it must be gone in the haze by there, not end at an edge. (Seen from
 * very high up that is further off than along the ground, and what lies straight below you is not to fade.)
 */
export function clearAir(air, y, thick = 0, reach = Infinity) {
  const h = overLand(y), t = Math.min(1, Math.max(0, (h - 25) / 200)), w = t * t * (3 - 2 * t) * (1 - thick); if (w <= 0) return;
  const far = Math.hypot(Math.min(horizon(h), reach), h) * (air.fogFar / 380) ** 0.25; air.fogNear += Math.max(0, Math.max(far * 0.4, h * 0.75) - air.fogNear) * w; air.fogFar += Math.max(0, far * 1.1 - air.fogFar) * w;
}

const v = new THREE.Vector3();
/** Once a frame, after the camera has its final place: the sun as seen by the camera, its glow, and the lamps. */
let last = null;
/** The same again for another camera (the lake's mirrored one), with this frame's sun and lamps. */
export function atmosphereFor(camera) { if (last) updateAtmosphere(camera, ...last); }
/**
 * The haze in low ground: `density` at the base (per metre; it falls off with height by FALLOFF), `most` it can come to however far or deep one looks (0.3: a quarter of the haze's own colour), the base's height `base`, `on` (Medium and up).
 * `sea` (0..1): a sea of cloud lies in the valleys; what rises out of it has mist about its foot, where its flat top drew a line across the rock.
 */
export function setHeightHaze(density, most, base, on, sea = 0) { hfog.x = density; hfog.y = most; hfog.z = base; hfog.w = on ? 1 + sea : 0; }
/** For tests: the height haze as set. */
export const heightHazeView = () => Object.assign({}, hfog);
/** The cool haze away from the sun at dusk (`c` a colour, `k` how much), for the frames that follow. */
export function setCoolHaze(c, k) { cool.x = c.r; cool.y = c.g; cool.z = c.b; cool.w = k; }
export function updateAtmosphere(camera, sunDir, glowColor, amount, lamps = [], lampAmt = 0) {
  last = [sunDir, glowColor, amount, lamps, lampAmt];
  for (let i = 0; i < MAX_LAMPS; i++) {
    if (lamps[i]) v.copy(lamps[i]).applyMatrix4(camera.matrixWorldInverse); else v.set(0, 0, 1e5);
    lampView[i * 3] = v.x; lampView[i * 3 + 1] = v.y; lampView[i * 3 + 2] = v.z;
  }
  lampInfo.x = lampAmt; lampInfo.y = camera.matrixWorld.elements[13];
  v.copy(sunDir).transformDirection(camera.matrixWorldInverse);
  sunView.x = v.x; sunView.y = v.y; sunView.z = v.z;
  glow.x = glowColor.r * amount; glow.y = glowColor.g * amount; glow.z = glowColor.b * amount;
}
