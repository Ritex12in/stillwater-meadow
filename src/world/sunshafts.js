// Shafts of light in a wood (docs/beauty-and-discovery.md, "light through the trees"): where the sun finds a way down between the crowns,
// the air it falls through is seen, slanting between the trunks; by night the moon does the same, more faintly.
// Each shaft is a strip that stands on the ground along the light's own way and turns its face to you. Its corners ask the sun's shadow
// map (world/lights.js) two things: does the light come down here, and how much lies in shade round about? A place in the sun with shade on all
// sides of it has a shaft; the open meadow and the dark under a thick crown have none, and nothing is drawn there. So the shafts stand
// on the very patches of light you see on the ground, and move with them through the day. All the points along the light's way lie
// in one dot of that map, so one question holds for the whole length of a shaft.
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { BEND_GLSL, bendU } from '../core/bend.js';
import { hash } from '../core/math.js';
import { heightAt } from '../core/shape.js';
import { sun } from './lights.js';
import { CLOUD_LIGHT_GLSL } from './cloudshade.js';

const STEP = 2.8, MOST = 26, ACROSS = 5; // (a place to try every STEP metres, up to MOST of them each way; ACROSS: the strip's corners, so that a gap in the leaves shows as finer rays in it)
const at = new THREE.InstancedBufferAttribute(new Float32Array(MOST * MOST * 4), 4).setUsage(THREE.DynamicDrawUsage), cells = new Int32Array(MOST * MOST * 2);
const F = THREE.UniformsLib.fog, U = { tSun: { value: null }, sunMap: { value: sun.shadow.matrix }, share: { value: 1 }, reach: { value: 1 }, way: { value: new THREE.Vector3(0, 1, 0) }, light: { value: new THREE.Color() }, time: { value: 0 }, cloudAim: F.cloudAim, cloudLook: F.cloudLook, ...bendU };
let mesh = null, side = 0, held = 1;

/** Make the strips (once). */
export function buildSunShafts() {
  const g = new THREE.InstancedBufferGeometry(), pos = [], idx = [];
  for (let i = 0; i < ACROSS; i++) for (let j = 0; j < 2; j++) pos.push((i / (ACROSS - 1)) * 2 - 1, j, 0);
  for (let i = 0; i + 1 < ACROSS; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('at', at); g.setIndex(idx); g.instanceCount = 0;
  mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, // (added, but where many stand one behind the other they never burn out)
    vertexShader: `#define USE_FOG
      #include <packing>
      ${BEND_GLSL}
      uniform highp sampler2D tSun; uniform mat4 sunMap; uniform float share; uniform float reach; uniform vec3 way; uniform float time;
      attribute vec4 at; varying vec3 vAt; vec3 vFogPos; // (vAt: how far across the strip and along it, and how much light)
      ${CLOUD_LIGHT_GLSL.replace('sampler2D map', 'highp sampler2D map')}
      float lit(vec3 p) {
        vec3 q = (sunMap * vec4(p, 1.0)).xyz;
        return step(q.z, unpackRGBAToDepth(textureLod(tSun, vec2(q.x * share, q.y), 0.0)));
      }
      void main() {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vAt = vec3(position.xy, 0.0);
        vec3 foot = at.xyz + vec3(0.0, 0.7, 0.0), to = foot - cameraPosition; float far = length(to);
        if (far > reach) return;
        float wide = 0.32 + 0.46 * fract(at.w * 17.3), tall = min(16.0, 9.0 / max(way.y, 0.3)) * (0.75 + 0.5 * fract(at.w * 31.7));
        vec4 p = projectionMatrix * viewMatrix * vec4(foot, 1.0), q = p + projectionMatrix * viewMatrix * vec4(way * tall, 0.0); // (its two ends in the picture: those out of it ask nothing)
        if (max(p.w, q.w) < 0.1 || max(p.x + p.w, q.x + q.w) < -1.5 || max(p.w - p.x, q.w - q.x) < -1.5) return;
        if (lit(foot + vec3(0.12, 0.0, 0.08)) + lit(foot - vec3(0.12, 0.0, 0.08)) < 0.5) return;
        vec3 a = normalize(cross(way, vec3(0.0, 1.0, 0.0))), b = cross(a, way); float dark = 0.0; // (two ways across the light)
        for (int i = 0; i < 7; i++) { float t = float(i) * 0.8976 + at.w * 6.28; dark += 1.0 - lit(foot + (a * cos(t) + b * sin(t)) * ((i & 1) == 0 ? 2.8 : 1.5)); }
        dark = smoothstep(0.35, 0.8, dark / 7.0);
        if (dark <= 0.0) return;
        vec3 view = to / far, side = cross(way, view); float open = length(side); side /= max(open, 0.001);
        float k = dark * smoothstep(0.1, 0.5, open) * smoothstep(0.7, 3.2, length(cross(to, way))) * (1.0 - smoothstep(0.6 * reach, reach, far)) * (0.4 + 0.6 * smoothstep(-0.3, 0.8, dot(view, way))); // (seen toward the sun more than from the side)
        if (k < 0.1) return; // (too faint to be worth the drawing)
        vec3 here = foot + side * position.x * wide; float sum = 0.0;
        for (int i = 0; i < 3; i++) sum += lit(here + side * (float(i) - 1.0) * 0.1 + b * (float(i & 1) - 0.5) * 0.12);
        vFogPos = (viewMatrix * vec4(foot, 1.0)).xyz;
        vAt.z = sum / 3.0 * k * cloudLight(tSun) * (0.8 + 0.35 * sin(position.x * 5.0 + at.w * 40.0 + time * 0.25)); // (finer rays within it, that slowly change)
        gl_Position = projectionMatrix * bent(viewMatrix * vec4(at.xyz + side * position.x * wide + way * (position.y * tall - 0.4), 1.0));
      }`,
    fragmentShader: `uniform vec3 light; varying vec3 vAt;
      void main() { float y = vAt.y, up = 1.0 - y; gl_FragColor = vec4(min(light * (vAt.z * (1.0 - vAt.x * vAt.x) * 6.75 * y * up * up), vec3(0.9)), 1.0); } // (soft at the sides, fading into the crowns above and the grass below)`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.visible = false; mesh.userData.castsFar = false;
  mesh.onBeforeRender = () => { const s = sun.shadow; U.tSun.value = s.map ? s.map.texture : null; U.share.value = s.map ? s.mapSize.x / s.map.width : 1; };
  scene.add(mesh);
}
/** How far they reach: `n` places each way (0: none; with the shadows off there is nothing to ask). */
export function setSunShafts(n) {
  if (n === side) return;
  side = Math.min(n, MOST); cells.fill(0x7fffffff); U.reach.value = (side / 2) * STEP; mesh.geometry.instanceCount = side * side; if (!side) mesh.visible = false;
}
/** Once a frame: how strongly they show (0: not at all), the light's colour, and the way to the sun or moon. */
export function updateSunShafts(t, x, z, amount, tint, way) {
  if (!mesh) return;
  amount *= held; mesh.visible = side > 0 && amount > 0.01 && !!sun.shadow.map; if (!mesh.visible) return;
  const ci = Math.round(x / STEP), cj = Math.round(z / STEP), half = side / 2; let moved = false;
  for (let j = cj - half; j < cj + half; j++) for (let i = ci - half; i < ci + half; i++) {
    const k = (((j % side) + side) % side) * side + (((i % side) + side) % side);
    if (cells[k * 2] === i && cells[k * 2 + 1] === j) continue;
    const px = (i + hash(i * 3 + 1, j) - 0.5) * STEP, pz = (j + hash(i, j * 3 - 2) - 0.5) * STEP;
    cells[k * 2] = i; cells[k * 2 + 1] = j; at.setXYZW(k, px, heightAt(px, pz), pz, hash(i * 7, j * 5)); moved = true;
  }
  if (moved) at.needsUpdate = true;
  U.way.value.copy(way); U.light.value.copy(tint).multiplyScalar(amount * 0.55); U.time.value = t; // (0.55: the woods of the round land stand thicker, with more gaps to fall through, and the shafts came out twice as strong as they had been, like searchlights)
}
/** For tests: how many places are tried, are they drawn, and how strongly; with `k`, so many times as strong from now on (0: none). */
export const sunShaftsView = (k) => { if (k !== undefined) held = k; return { places: side * side, shown: !!mesh && mesh.visible, light: U.light.value.toArray() }; };
