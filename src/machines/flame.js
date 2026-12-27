// Fire out of a machine: the balloon's burner, the engines of the jets. A turned shape, soft at its edge from wherever you see it (from a jet's tail you look right along it), that
// licks to and fro and breaks up toward its tip.
import * as THREE from 'three';
import { BEND_GLSL, bendU } from '../core/bend.js';
import { timeU } from '../core/materials.js';

const VERT = `
  uniform float uTime, uWild; varying vec3 vN, vTo; varying vec3 vP;
  ${BEND_GLSL}
  void main() {
    vP = position; vec3 p = position; float t = uTime * 8.0, y = position.y;
    p.xz += uWild * y * y * vec2(sin(t - y * 5.0) + 0.5 * sin(t * 2.3 - y * 9.0), cos(t * 1.27 - y * 4.0));
    vec4 w = modelViewMatrix * vec4(p, 1.0); vN = normalMatrix * normal; vTo = -w.xyz; gl_Position = projectionMatrix * bent(w);
  }`;
const FRAG = `
  uniform float uTime, uKnots, uBlue; varying vec3 vN, vTo; varying vec3 vP;
  float h1(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }
  void main() {
    float y = vP.y, t = uTime, soft = abs(dot(normalize(vN), normalize(vTo)));
    float n = vn(vP.xz * 1.7 + vec2(y * 5.0 - t * 9.0, y * 2.0)) * 0.6 + vn(vP.xz * 3.7 + vec2(y * 3.0, y * 11.0 - t * 17.0)) * 0.4;
    float a = smoothstep(0.04, 0.62, soft) * (1.0 - smoothstep(0.42, 0.98, y + (n - 0.5) * 0.62)) * smoothstep(0.0, 0.03, y), heart = clamp(soft * 1.15 - y * 0.62 + (n - 0.5) * 0.35, 0.0, 1.0);
    if (a < 0.01) discard;
    vec3 c = mix(vec3(1.0, 0.34, 0.06), vec3(1.0, 0.66, 0.2), smoothstep(0.08, 0.45, heart)); c = mix(c, vec3(1.0, 0.95, 0.76), smoothstep(0.4, 0.85, heart) * (1.0 - uKnots * (0.4 + 0.4 * cos(y * 31.0))));
    c = mix(c, vec3(0.32, 0.58, 1.0), uBlue * (1.0 - smoothstep(0.03, 0.22, y)));
    gl_FragColor = vec4(c * a, a * 0.62);
  }`;
let shape = null;
/** One within the other, each 1 long: a hot heart in a wide soft one. */
function fireShape() {
  if (shape) return shape; const pos = [], nrm = [], idx = [];
  const out = [[0.5, 0], [0.8, 0.06], [0.97, 0.16], [1, 0.27], [0.9, 0.42], [0.7, 0.58], [0.46, 0.74], [0.22, 0.89], [0.02, 1]];
  for (const [w, l] of [[0.5, 0.62], [1, 1]]) {
    const g = new THREE.LatheGeometry(out.map(([r, y]) => new THREE.Vector2(r * w, y * l)), 14), from = pos.length / 3; g.computeVertexNormals();
    pos.push(...g.attributes.position.array); nrm.push(...g.attributes.normal.array); for (const i of g.index.array) idx.push(i + from); g.dispose();
  }
  shape = new THREE.BufferGeometry(); shape.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); shape.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); shape.setIndex(idx); return shape;
}
const mats = new Map();
/** A fire along +y of its own, 1 long and 1 from its middle to its edge: scale it. `wild`: how much it wanders; `blue`: how blue it is at its root; `knots`: bright beads along it, as faster than sound. */
export function fire({ wild = 0.25, blue = 0.8, knots = 0 } = {}) {
  const key = `${wild} ${blue} ${knots}`; if (!mats.has(key)) mats.set(key, new THREE.ShaderMaterial({ uniforms: Object.assign({ uTime: timeU, uWild: { value: wild }, uBlue: { value: blue }, uKnots: { value: knots } }, bendU), vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  const m = new THREE.Mesh(fireShape(), mats.get(key)); m.renderOrder = 3; return m;
}
