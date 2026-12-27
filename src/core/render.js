// Renderer, scene and camera. Created once at import; everything else adds to `scene`.
import * as THREE from 'three';
import { aimBend } from './bend.js';
import { spare } from './sparing.js';

export const canvas = document.getElementById('world');

/** The one that draws it all; null until createRenderer (main.js), first of all. */
export let renderer = null;
export function createRenderer() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  spare(renderer.getContext());
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // the quality system decides when shadows refresh
  floatDepths(renderer);
  // (what there are none of just now, as footprints or the flowers of another country, is left out: three makes all ready to draw it, and then draws nothing)
  const draw = renderer.renderBufferDirect; renderer.renderBufferDirect = (cam, sc, geometry, material, o, group) => { if (o.count !== 0 || !o.isInstancedMesh) draw(cam, sc, geometry, material, o, group); };
  return renderer;
}

/** Are the shadow maps one float channel (world/lights.js makes them so)? */
export let floatShadows = false;
/**
 * three packs a shadow map's depths into the four bytes of a colour. As one float they need no unpacking, and, what counts more, an Intel Iris Xe
 * wipes such a picture in a tenth of the time (4096 square: 0.4 ms, not 3.9; it is wiped each time it is drawn). Where float pictures cannot be
 * drawn into, three's way stays. (Before the first material is made: it changes the two functions every one of them writes and reads depths with.)
 */
function floatDepths(renderer) {
  if (!renderer.capabilities.isWebGL2 || !renderer.extensions.get('EXT_color_buffer_float')) return;
  const C = THREE.ShaderChunk, was = C.packing, put = /vec4 packDepthToRGBA\( const in float v \) \{[^}]*\}/, get = /return dot\( v, UnpackFactors \);/;
  if (!put.test(was) || !get.test(was)) { console.warn('Shadow depths: shader code not as expected.'); return; }
  C.packing = was.replace(put, 'vec4 packDepthToRGBA( const in float v ) { return vec4( v, 0.0, 0.0, 1.0 ); }').replace(get, 'return v.x;');
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.split('sampler2D ').join('highp sampler2D ');
  floatShadows = true;
}

export const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfe5f2, 50, 220);
scene.onBeforeRender = (_r, _s, cam) => aimBend(cam); scene.onAfterRender = () => aimBend(null); // (the world, and nothing else that three draws, sinks away with distance as on a ball)
export const camera = new THREE.PerspectiveCamera(58, /* (wider: 55 until 2026-12-06, step D) */ window.innerWidth / window.innerHeight, 0.1, 3200); // (far enough for mountains two kilometres off)
camera.layers.enable(1); // layer 1: small plants (kept apart so a second view of the scene can leave them out)
