// The world is drawn on a ball. All that is reckoned, walked on, lit and shaded lies on the plane the planet is laid flat in (core/fold.js); only where a point is put
// into the picture is it let down, as far as the ball has curved away under it: 10 m half a kilometre off, 39 m at one kilometre, 156 m at two. So a hill comes up over the
// horizon top first, a sail before its ship, and the higher you climb the further you see: 230 m over level land from the ground, 1600 m from a hundred metres up.
//
// A point `a` round the ball from you (its way along the ground, by the radius) and `y` above the sea is drawn BALL sin a off and (BALL + y) cos a - BALL up. (Strictly it would stand
// (BALL + y) sin a off: left out, for a glider overhead is as wide as it is.) It is done as the camera sees things, in the one line in which three puts a point into the
// picture: `mvPosition`, and with it the haze, the shadows, the snow that lies on a thing and its shine, stays where it was on the plane.
// Imported first of all (by core/atmosphere.js), as it changes three's own shaders before any is made.
import * as THREE from 'three';
import { BALL } from './measures.js';

const K = 1 / BALL, up = { x: 0, y: 0, z: 0, w: 0 }, info = { x: 0, y: 0 }; // (plain objects, not vectors: every material shares them instead of copying)
let on = true;

/** The uniforms a shader of our own needs for BEND_GLSL (those made from UniformsLib.fog have them). */
export const bendU = { bendUp: { value: up }, bendInfo: { value: info } };
/** GLSL: `vec4 bent(vec4 p)`, a place as the camera sees it (what goes into `projectionMatrix * ...`), let down as the ball curves. */
export const BEND_GLSL = `
#ifndef MEADOW_BEND
#define MEADOW_BEND
uniform vec4 bendUp; // (the way up, as the camera sees it, and how high above the sea it stands)
uniform vec2 bendInfo; // (x: one over the ball's radius; 0: nothing sinks)
vec4 bent( vec4 p ) {
	float y = dot( p.xyz, bendUp.xyz ); vec3 h = p.xyz - bendUp.xyz * y;
	float q = dot( h, h ) * bendInfo.x, a = q * bendInfo.x; // (a: the angle round the ball, squared)
	return vec4( h * ( 1.0 - a / 6.0 ) + bendUp.xyz * ( y - ( q + ( y + bendUp.w ) * a ) * ( 0.5 - a / 24.0 ) ), p.w );
}
#endif
`;

const C = THREE.ShaderChunk, LINE = 'gl_Position = projectionMatrix * mvPosition;', BENT = 'gl_Position = projectionMatrix * bent( mvPosition );';
if (!C.project_vertex.includes(LINE) || !THREE.ShaderLib.sprite.vertexShader.includes(LINE)) console.warn('The ball: vertex shader code not as expected; the world is drawn flat.');
C.common += BEND_GLSL; C.fog_pars_vertex = BEND_GLSL + C.fog_pars_vertex; C.fog_pars_fragment = BEND_GLSL + C.fog_pars_fragment; // (the haze asks which way a thing is seen: core/atmosphere.js)
C.project_vertex = C.project_vertex.replace(LINE, BENT); C.sprite_vert = C.sprite_vert.replace(LINE, BENT); THREE.ShaderLib.sprite.vertexShader = C.sprite_vert;
// (not the two that draw shadow maps: those have no such uniforms, which then are 0, and shadows are cast on the plane)
Object.assign(THREE.UniformsLib.fog, bendU); Object.values(THREE.ShaderLib).forEach((s) => { if (s.uniforms && s.uniforms.fogColor) Object.assign(s.uniforms, bendU); });

/** The world is about to be drawn as this camera sees it (null: it has been, and whatever else is drawn is flat). Called by core/render.js. */
export function aimBend(camera) {
  info.x = camera && on && camera.isPerspectiveCamera ? K : 0; if (!info.x) return;
  const e = camera.matrixWorldInverse.elements; up.x = e[4]; up.y = e[5]; up.z = e[6]; up.w = camera.matrixWorld.elements[13];
}
/** Draw it on the ball or flat (the `bend` command). */
export const setBend = (v) => { on = v; };
export const bendOn = () => on;

let land = 0;
/** How high the land lies about you, by and large (the sea as 0): world/terrain.js says so now and then. At once, or by degrees. */
export const setLand = (h, now) => { land += (h - land) * (now ? 1 : 0.12); };
/** How high above the land about you something `y` above the sea is. */
export const overLand = (y) => Math.max(0, y - land);
/** How far below the level of a camera's eyes the horizon lies (its sine): a degree as you walk, seven from a hundred metres above the land about. */
export const dipFrom = (y) => (on ? Math.sqrt(1 - (BALL / (BALL + Math.max(1.5, overLand(y)))) ** 2) : 0);
/** How far off the horizon is, over the sea or level land, seen from `h` metres above it. */
export const horizon = (h) => Math.sqrt(2 * BALL * Math.max(0, h));
/** How high a point `d` metres off and `y` above the sea is drawn. */
export const sunk = (d, y = 0) => (on ? (BALL + y) * Math.cos(d * K) - BALL : y);
/** A place in the world, moved to where the camera's picture shows it: for whatever is laid over the picture (`v.project(camera)` after it). */
export function bentPoint(v, camera) {
  if (!on) return v;
  const e = camera.matrixWorld.elements, x = v.x - e[12], z = v.z - e[14], d = Math.hypot(x, z), a = d * K, s = a > 1e-6 ? Math.sin(a) / a : 1;
  v.x = e[12] + x * s; v.z = e[14] + z * s; v.y = sunk(d, v.y); return v;
}

// ── what is in the picture ──
// three leaves out what lies beside the picture by the ball about it on the plane. Here that ball is let down as the thing is; and what lies wholly behind the curve is left out as well.
const F = THREE.Frustum.prototype, aim = F.setFromProjectionMatrix, S = new THREE.Sphere();
/** The eye is found from the picture's own matrix: the one place that has neither a side, a height nor a depth in it. (A shadow map's has none: its lines of sight run side by side.) */
F.setFromProjectionMatrix = function (m) {
  aim.call(this, m); this.eye = null;
  const e = m.elements; if (!e[3] && !e[7] && !e[11]) return this;
  const px = e[5] * e[11] - e[9] * e[7], py = e[9] * e[3] - e[1] * e[11], pz = e[1] * e[7] - e[5] * e[3], D = e[0] * px + e[4] * py + e[8] * pz; if (!D) return this;
  const qx = e[7] * e[8] - e[11] * e[4], qy = e[11] * e[0] - e[3] * e[8], qz = e[3] * e[4] - e[7] * e[0], rx = e[4] * e[9] - e[8] * e[5], ry = e[8] * e[1] - e[0] * e[9], rz = e[0] * e[5] - e[4] * e[1];
  this.eye = { x: -(e[12] * px + e[13] * qx + e[15] * rx) / D, y: -(e[12] * py + e[13] * qy + e[15] * ry) / D, z: -(e[12] * pz + e[13] * qz + e[15] * rz) / D, far: 0 };
  this.eye.far = horizon(this.eye.y + 1); return this; // (reckoned on a ball a metre smaller, as the sea's bed near the shore may show)
};
/** `top`: how high what is in the sphere reaches, if known to be less than the sphere does. */
function inPicture(f, s, top) {
  const c = s.center, e = f.eye; let r = s.radius, y = c.y;
  if (e && on) {
    const d = Math.hypot(c.x - e.x, c.z - e.z), near = Math.max(0, d - r), far = d + r;
    if (near > e.far && near > e.far + horizon((top === undefined ? y + r : top) + 1)) return false;
    const a = near * near * K * 0.5, b = far * far * K * 0.5; y -= (a + b) / 2; r += (b - a) / 2 + b * K * (far / 3 + Math.abs(c.y)); // (its near side has sunk by a, its far side by b)
  }
  for (const p of f.planes) { const n = p.normal; if (n.x * c.x + n.y * y + n.z * c.z + p.constant < -r) return false; }
  return true;
}
F.intersectsSphere = function (s) { return inPicture(this, s); };
/** (A shape's own `boundingSphere.top`: how high it reaches in the world, for wide low things such as a square of ground, world/terrain.js.) */
F.intersectsObject = function (o) { const g = o.geometry; if (g.boundingSphere === null) g.computeBoundingSphere(); return inPicture(this, S.copy(g.boundingSphere).applyMatrix4(o.matrixWorld), g.boundingSphere.top); };
