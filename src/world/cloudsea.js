// A sea of cloud in the valleys below the windy cliffs (core/shape.js cliffsAt): a soft layer at a
// fixed height, drifting slowly, seen when you stand high above it in that country. One wide plane
// that follows the camera, faded in and out by where you are.
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { BEND_GLSL, bendU } from '../core/bend.js';
import { CLOUD_SEA } from '../core/atmosphere.js';
import { cliffsAt } from '../core/shape.js';
import { hooks } from '../core/state.js';
import { cur, sunDir } from '../systems/time.js';
import { quality } from '../systems/quality.js';

const SEA = CLOUD_SEA;
/** How much of it there is just now (0..1): the haze softens where the land rises out of it (core/atmosphere.js setHeightHaze). */
export const cloudSea = { amt: 0 };
export function initCloudSea() {
  const u = { uTime: { value: 0 }, uAmt: { value: 0 }, uLight: { value: 1 }, uTint: { value: new THREE.Color('#ffffff') }, uSun: { value: new THREE.Vector2() }, uFine: { value: 1 }, ...bendU }, white = new THREE.Color('#ffffff');
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: BEND_GLSL + 'varying vec2 vP; varying float vOut; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz; vOut = length(position.xz); gl_Position = projectionMatrix * bent(viewMatrix * w); }',
    fragmentShader: `uniform float uTime; uniform float uAmt; uniform float uLight; uniform float uFine; uniform vec3 uTint; uniform vec2 uSun; varying vec2 vP; varying float vOut;
      float h(vec2 p) { vec3 a = fract(vec3(mod(p, 1024.0).xyx) * 0.1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
      // billows: every layer turned its own way, and the small ones carried along by the large (three smooth layers laid straight were spilt milk on the sea)
      float billows(vec2 p) {
        const mat2 T = mat2(0.8, 0.6, -0.6, 0.8);
        float a = n(p), b = n(T * p * 2.07 + 3.1 + a * 0.8); if (uFine < 0.5) return a * 0.62 + b * 0.38;
        float c = n(T * T * p * 4.6 + 7.7 + b * 0.9), d = n(T * T * T * p * 10.3 + 1.3 + c), e = n(T * T * T * T * p * 23.0 + 5.9);
        return a * 0.42 + b * 0.26 + c * 0.17 + d * 0.1 + e * 0.05;
      }
      void main() {
        vec2 p = vP * 0.012 + vec2(uTime * 0.01, uTime * 0.004);
        float c = billows(p), lit = uFine < 0.5 ? 0.6 : clamp(0.5 + (c - billows(p + uSun * 0.16)) * 3.4, 0.0, 1.0); // (lit on the side toward the sun)
        // (it thins out before its rim, and it parts round you: near by, a flat sheet of cloud drew a hard line across every rock that stood up through it)
        float a = smoothstep(0.36, 0.6, c) * uAmt * smoothstep(120.0, 460.0, vOut) * (1.0 - smoothstep(850.0, 1190.0, vOut));
        gl_FragColor = vec4(uTint * uLight * mix(vec3(0.8, 0.86, 0.95), vec3(1.0, 0.99, 0.965), lit) * (0.9 + 0.1 * c), a * 0.94);
      }`,
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400, 40, 40).rotateX(-Math.PI / 2), mat);
  sea.position.y = SEA; sea.renderOrder = 2; sea.frustumCulled = false; sea.visible = false;
  scene.add(sea);
  let lookIn = 0, want = 0;
  hooks.frame.push((dt, t, camera) => {
    lookIn -= dt;
    if (lookIn <= 0) { lookIn = 1; want = cliffsAt(camera.position.x, camera.position.z) > 0.35 && camera.position.y > SEA + 12 ? 1 : 0; }
    u.uAmt.value += (want - u.uAmt.value) * Math.min(1, dt * 0.5); cloudSea.amt = u.uAmt.value > 0.01 ? u.uAmt.value : 0;
    sea.visible = u.uAmt.value > 0.01;
    if (!sea.visible) return;
    sea.position.x = camera.position.x; sea.position.z = camera.position.z;
    u.uTime.value = t;
    u.uLight.value = 0.35 + 0.65 * Math.max(cur.day, 0.15);
    u.uTint.value.copy(scene.fog.color).lerp(white, 0.55); // (rosy at evening, blue at night, as the haze is)
    u.uSun.value.set(sunDir.x, sunDir.z); u.uFine.value = quality.level === 'low' ? 0 : 1;
  });
}
