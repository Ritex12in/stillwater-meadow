// The clouds' shade on the land (High and Ultra; docs/beauty-and-discovery.md U3): soft patches that slide over hills and
// meadow with the wind. The broad ones belong to the very clouds you see (world/skyclouds.js): from each place on the land the way to the sun
// is followed up through them, so when the sun goes behind a cloud, it is your place that goes dim. Those alone lay 1.5 to 2 km apart in fair
// weather, and one covered a whole valley; so between them go small ones of 100 to 250 m, made of the same stuff, which give a valley its light
// and dark. The graphics card works this out into a small square (SIZE dots across WIDE metres of land), kept in a
// spare corner of the picture that holds the sun's shadow maps (world/lights.js), because the ground's shader has no room for one more
// picture; there every material asks for it together with its shadow. By day only, and gone under a closed sky, whose light is flat anyway.
import * as THREE from 'three';
import { camera } from '../core/render.js';
import { CLOUD_GLSL, cloudU, cloudNoise } from './skyclouds.js';

export const SIZE = 256;
const WIDE = 4096, AHEAD = 1100;
const DARK = 0.8, CLOSE = 0.5; // (the share of the sun's light a thick cloud takes, and how much of that close about you: all of it took the life out of the foreground)
const WIDER = 0.3, SMALL = 5; // (WIDER: how much more cover than the sky's own the shade is made with, as a cloud's thin edges, too faint to see, take light as well; SMALL: how many times smaller the small ones are)
const U = { cloudAim: { value: new Float32Array(8) }, cloudLook: { value: { x: 0, y: 0, z: CLOSE, w: 0 } } }; // (cloudAim: from the view to the square, 0..1; cloudLook: where in the picture the square lies, in dots, how much of the shade counts close about you, and how dark it is)
Object.assign(THREE.UniformsLib.fog, U);
Object.values(THREE.ShaderLib).forEach((s) => { if (s.uniforms && s.uniforms.fogColor) Object.assign(s.uniforms, U); });
/** Where the square lies in the shadow picture and how dark the shade is now (`w`). */
export const cloudLook = U.cloudLook.value;

/** GLSL for the shadow chunk: how much of the sun gets past the clouds to this place (1: all). Four dots, eased between. */
export const CLOUD_LIGHT_GLSL = `uniform vec4 cloudAim[ 2 ]; uniform vec4 cloudLook;
	float cloudLight( sampler2D map ) {
		#if defined( USE_FOG ) && __VERSION__ >= 300
		if ( cloudLook.w <= 0.0 ) return 1.0;
		vec4 v = vec4( vFogPos, 1.0 ); vec2 p = vec2( dot( cloudAim[ 0 ], v ), dot( cloudAim[ 1 ], v ) );
		float edge = min( min( p.x, 1.0 - p.x ), min( p.y, 1.0 - p.y ) );
		if ( edge <= 0.01 ) return 1.0;
		vec2 at = p * ${SIZE.toFixed(1)} - 0.5, f = fract( at ); ivec2 i = ivec2( cloudLook.xy + at - f + 0.5 );
		f *= f * ( 3.0 - 2.0 * f );
		#define CLOUD( x, y ) unpackRGBAToDepth( texelFetch( map, i + ivec2( x, y ), 0 ) )
		return 1.0 - cloudLook.w * mix( cloudLook.z, 1.0, smoothstep( 20.0, 250.0, length( vFogPos ) ) ) * smoothstep( 0.01, 0.1, edge ) * ( 1.0 - mix( mix( CLOUD( 0, 0 ), CLOUD( 1, 0 ), f.x ), mix( CLOUD( 0, 1 ), CLOUD( 1, 1 ), f.x ), f.y ) );
		#else
		return 1.0;
		#endif
	}
	`;

const cover = { value: 0 }, square = new THREE.Vector2(), lean = new THREE.Vector2(), quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.ShaderMaterial({ // (square: its corner on the land; lean: how far the way to the sun goes aside for each metre up)
  uniforms: Object.assign({ square: { value: square }, lean: { value: lean } }, cloudU, { cCover: cover }),
  defines: { CLOUDS: 2, CSTEPS: 1, CLSTEPS: 1 },
  depthTest: false, depthWrite: false,
  vertexShader: 'varying vec2 vAt; void main() { vec2 p = vec2( float( ( gl_VertexID << 1 ) & 2 ), float( gl_VertexID & 2 ) ); vAt = p; gl_Position = vec4( p * 2.0 - 1.0, 0.0, 1.0 ); }', // (one triangle over all of it)
  fragmentShader: `#include <packing>
    uniform vec2 square; uniform vec2 lean; varying vec2 vAt;
    ${CLOUD_GLSL}
    void main() {
      vec2 at = square + vAt * ${WIDE.toFixed(1)}; cOver(at);
      #if CLOUDS >= 2
      float k = 0.0; // (six steps through the lower three quarters of the clouds' height, where they are thick; the small ones as much lower as they are narrower)
      for (int i = 0; i < 6; i++) {
        float y = mix(cKind.x, cKind.y, 0.05 + 0.7 * (float(i) + 0.5) / 6.0);
        k += cDensAt(cAt(at + lean * y), y, true) + 1.2 * cDensAt(cAt(at + lean * mix(0.5 * (cKind.x + cKind.y), y, 1.0 / ${SMALL.toFixed(1)})) * ${SMALL.toFixed(1)} + 900.0, y, true);
      }
      float light = exp(-k / 6.0 * 0.7 * (cKind.y - cKind.x) * 0.012);
      #else
      vec2 c = cAt(at + lean * (cKind.x + 500.0));
      float light = (1.0 - smoothstep(0.0, 0.3, cFlat(c) - 0.1)) * (1.0 - smoothstep(0.0, 0.3, cFlat(c * ${SMALL.toFixed(1)} + 900.0) - 0.1));
      #endif
      gl_FragColor = packDepthToRGBA(light);
    }`,
}));
quad.frustumCulled = false;
const lens = new THREE.Camera(), part = new THREE.Vector4(), next = { x: 0, z: 0, lx: 0, lz: 0 }, aim = U.cloudAim.value, e = camera.matrixWorld.elements;
let kind = 0; // (the sky's way of drawing clouds: 0 none, 1 painted, 2 and more volumetric)

/** The sky's clouds are drawn in this way from now on (the graphics setting: main.js). */
export function setCloudShade(level) {
  kind = level; if (!level) return;
  cloudU.cNoise.value = cloudNoise();
  const D = quad.material.defines, want = Math.min(level, 2); if (D.CLOUDS !== want) { D.CLOUDS = want; quad.material.needsUpdate = true; }
}
/** Where in the shadow picture the square lies: its corner, in dots. */
export function placeCloudShade(x, y) { cloudLook.x = x; cloudLook.y = y; }
/** Where the square last drawn lies, as the camera sees it. */
function aimCloudShade() {
  for (let j = 0; j < 4; j++) { const last = j === 3 ? 1 : 0; aim[j] = (e[j * 4] - lean.x * e[j * 4 + 1] - last * square.x) / WIDE; aim[4 + j] = (e[j * 4 + 2] - lean.y * e[j * 4 + 1] - last * square.y) / WIDE; }
}
/**
 * Once a frame, before the picture: how dark it is now (`day` 0..1), and which square of land is wanted when next drawn: the one about you and
 * ahead. A low sun is taken as standing 17° up: its true shades would be drawn out over miles.
 */
export function wantCloudShade(light, day) {
  cover.value = THREE.MathUtils.lerp(cloudU.cCover.value, 1, WIDER);
  cloudLook.w = kind ? DARK * day * (1 - THREE.MathUtils.smoothstep(cloudU.cCover.value, 0.6, 0.95)) : 0;
  const up = Math.max(light.y, 0.3 * Math.hypot(light.x, light.z)), flat = Math.hypot(e[8], e[10]) || 1, dot = WIDE / SIZE;
  next.lx = light.x / up; next.lz = light.z / up;
  const corner = (at, l, ahead) => Math.round((at - l * e[13] - (ahead / flat) * AHEAD) / dot) * dot - WIDE / 2; // (on a whole dot, so that the dots do not crawl as you walk)
  next.x = corner(e[12], next.lx, e[8]); next.z = corner(e[14], next.lz, e[10]);
  aimCloudShade();
}
/** Draw it into the shadow picture, which is being drawn. */
export function drawCloudShade(renderer) {
  if (cloudLook.w <= 0) return;
  square.set(next.x, next.z); lean.set(next.lx, next.lz); aimCloudShade();
  renderer.state.viewport(part.set(cloudLook.x, cloudLook.y, SIZE, SIZE));
  renderer.renderBufferDirect(lens, null, quad.geometry, quad.material, quad, null);
}
