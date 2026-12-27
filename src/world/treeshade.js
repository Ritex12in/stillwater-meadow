// The shade of the trees too far off for the sun's own shadow map (High). That map covers 60 m to each side of you; past it every tree stood on ground as bright as open grass and seemed to
// float over it, from the air most of all. On Ultra a second map sees to that (world/lights.js). Here, for a small part of what it costs: the pictures of the trees (world/farforest.js) laid on
// a picture of the land, away from the light, each as long as the light makes it, the land taken as level. It is painted anew only when trees have come or gone, you have moved on or the sun has,
// and it is kept, as the clouds' shade is, in the spare corner of the picture that holds the shadow map: the ground's shader has no room for one more picture, and asks for this one with its shadow.
// Where there is none (on Low and Medium, past the last tree that is grown, and from an aeroplane) a wood's floor is as much in the shade as trees stand there.
import * as THREE from 'three';
import { camera } from '../core/render.js';
import { SIZE as CLOUDS, cloudLook } from './cloudshade.js';

/** The square of land it covers: how many dots along each side, and how many metres. */
const DOTS = 512, WIDE = 480;
/** Where the square begins (x, z), one over its width, and whether there is one. */
export const treeShadeU = { value: new THREE.Vector4() };
/** GLSL for the shadow chunk (world/lights.js), for the one material that says where it asks (`TREE_SHADE`: the place on the land, how much of the ground there lies in a wood's shade, and how far off it is; the ground: world/terrain.js): how much of the sun comes past the trees. `near`: how far the sun's own map holds there; in that the trees cast up to some 50 m from you (core/materials.js lodSet), and from up in the air it lies elsewhere. Four dots, eased between. */
export const TREE_LIGHT_GLSL = `#ifdef TREE_SHADE
	uniform vec4 uTreeShade;
	float treeLight( sampler2D map, vec2 land, float wood, float off, float near ) {
		float there = max( 1.0 - near, smoothstep( 42.0, 58.0, off ) ); if ( there <= 0.0 ) return 1.0;
		#if __VERSION__ >= 300
		if ( uTreeShade.w > 0.0 ) {
			vec2 p = ( land - uTreeShade.xy ) * uTreeShade.z; float edge = smoothstep( 0.0, 0.07, min( min( p.x, 1.0 - p.x ), min( p.y, 1.0 - p.y ) ) );
			if ( edge > 0.0 ) {
				vec2 at = p * ${DOTS.toFixed(1)} - 0.5, f = fract( at ); ivec2 i = ivec2( at - f + 0.5 ), o = ivec2( cloudLook.xy + 0.5 ) + ivec2( 0, ${CLOUDS} );
				#define TREES( u, v ) unpackRGBAToDepth( texelFetch( map, o + ivec2( ( i.x + u ) & ${CLOUDS - 1}, i.y + v + ( ( i.x + u ) / ${CLOUDS} ) * ${DOTS} ), 0 ) )
				wood = mix( wood, mix( mix( TREES( 0, 0 ), TREES( 1, 0 ), f.x ), mix( TREES( 0, 1 ), TREES( 1, 1 ), f.x ), f.y ), edge );
			}
		}
		#endif
		return 1.0 - wood * there;
	}
	#endif
	`;

/** What paints it: `mesh`, the trees' cards laid on the land (world/farforest.js: its uniforms uSquare and uSun are set here); `stale`: other trees stand there now. */
export const treeShade = { mesh: null, stale: true, uSquare: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector4() } };
let picture = null, scene = null, painted = false; const lens = new THREE.Camera(), lit = new THREE.Vector3(), last = { x: 0, z: 0 }, part = new THREE.Vector4(), was = new THREE.Color();
/** Once a frame, before the picture is drawn: paint it anew if it is no longer true. `light`: the way to the sun. */
export function aimTreeShade(renderer, light, on) {
  const m = treeShade.mesh; if (!on || !m || !m.geometry.instanceCount) { painted = false; treeShadeU.value.w = 0; return; }
  const { x, z } = camera.position;
  if (painted && !treeShade.stale && Math.hypot(x - last.x, z - last.z) < 14 && light.dot(lit) > 0.9999985) return; // (a tenth of a degree: at the pace of a day three times a second)
  if (!picture) { picture = new THREE.WebGLRenderTarget(DOTS, DOTS, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false }); copy.material.uniforms.map.value = picture.texture; scene = new THREE.Scene(); scene.add(m); }
  if (!painted || Math.hypot(x - last.x, z - last.z) >= 14) { const dot = WIDE / DOTS; last.x = Math.round(x / dot) * dot; last.z = Math.round(z / dot) * dot; } // (on a whole dot, so that the dots do not crawl)
  lit.copy(light); treeShade.stale = false; painted = true; treeShade.uSquare.value.set(last.x, last.z, 2 / WIDE);
  const flat = Math.hypot(light.x, light.z) || 1, up = Math.max(light.y, 0.2); treeShade.uSun.value.set(light.x / flat, light.z / flat, up, Math.sqrt(1 - Math.min(1, up * up))); // (a low sun is taken as standing 11° up: longer shades would be drawn out over the next hill)
  const target = renderer.getRenderTarget(), alpha = renderer.getClearAlpha(), auto = renderer.autoClear; renderer.getClearColor(was);
  renderer.setRenderTarget(picture); renderer.setClearColor(0x000000, 0); renderer.autoClear = true; renderer.render(scene, lens);
  renderer.setRenderTarget(target); renderer.setClearColor(was, alpha); renderer.autoClear = auto;
}
// (it lies there in two halves, one above the other: the corner is only half as wide)
const copy = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.ShaderMaterial({
  uniforms: { map: { value: null } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  vertexShader: 'varying vec2 vAt; void main() { vec2 p = vec2( float( ( gl_VertexID << 1 ) & 2 ), float( gl_VertexID & 2 ) ); vAt = p; gl_Position = vec4( p * 2.0 - 1.0, 0.0, 1.0 ); }',
  fragmentShader: `#include <packing>
    uniform sampler2D map; varying vec2 vAt; void main() { ivec2 p = ivec2( vAt * vec2( ${CLOUDS.toFixed(1)}, ${(DOTS * 2).toFixed(1)} ) ); gl_FragColor = packDepthToRGBA( texelFetch( map, ivec2( p.x + ${CLOUDS} * ( p.y / ${DOTS} ), p.y % ${DOTS} ), 0 ).r ); }`,
}));
copy.frustumCulled = false;
/** Put it into the shadow picture, which is being drawn, under the clouds' square. */
export function drawTreeShade(renderer) {
  if (!painted) return;
  treeShadeU.value.set(last.x - WIDE / 2, last.z - WIDE / 2, 1 / WIDE, 1); // (the square that is there from now on)
  renderer.state.viewport(part.set(cloudLook.x, cloudLook.y + CLOUDS, CLOUDS, DOTS * 2)); renderer.renderBufferDirect(lens, null, copy.geometry, copy.material, copy, null);
}
