// Trees in winter. A broadleaf tree that has lost its leaves (features/seasons.js) stands bare: some of the cards that carried its leaves show twigs instead, the rest are gone,
// so its trunk and its branches stand in a haze of fine wood you can see the sky through. The pictures of the trees far off (world/farforest.js) are taken twice, in leaf and bare.
//
// How bare a tree is travels with its colour, in the red of it: a colour is 0..1, and 2 is added for each eighth of its leaves that has gone. So a tree loses them card by
// card, and nothing more has to be written for it than its colour, which the seasons write anyway.
import * as THREE from 'three';
import { mulberry32 } from './math.js';

/** The red of a tree's colour with how bare the tree is (0..1) put in. */
export const redOf = (r, bare) => r + 2 * Math.round(8 * (bare || 0));
/** Whether any tree near you is bare (0 or 1): while none is, its twigs are not looked up. */
export const bareU = { value: 0 };
/** How thick a bare crown is with twigs (their cards together, in times its own outline), the most of its leaf cards that show any, and how far from the wood one may have its foot (in times its own width). */
const THICK = 6.5, MOST = 0.55, REACH = 0.4;

let picture = null;
/** Four sprays of bare twigs, each growing up its quarter of the picture from the middle of the lower edge (where a leaf card has its foot). */
export function twigPicture() {
  if (picture) return picture;
  const S = 512, C = S / 2, cv = document.createElement('canvas'), x = cv.getContext('2d'), r = mulberry32(90210); cv.width = cv.height = S;
  x.strokeStyle = '#fff'; x.lineCap = 'round';
  const shoot = (px, py, a, len, w, more) => {
    const n = Math.max(3, Math.round(len / 11)); let side = r() < 0.5 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      a += (r() - 0.5) * 0.3 - a * 0.04; const qx = px + Math.sin(a) * len / n, qy = py - Math.cos(a) * len / n, k = i / n;
      x.lineWidth = Math.max(1.3, w * (1 - 0.7 * k)); x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke(); px = qx; py = qy;
      if (more && i && r() < 0.62) { shoot(px, py, a + side * (0.45 + 0.5 * r()), len * (1 - 0.6 * k) * (0.3 + 0.28 * r()), w * 0.6 * (1 - 0.4 * k), more - 1); side = -side; }
    }
  };
  for (let q = 0; q < 4; q++) {
    const ox = (q % 2) * C, oy = (q >> 1) * C;
    x.save(); x.beginPath(); x.rect(ox + 3, oy + 3, C - 6, C - 6); x.clip(); shoot(ox + C / 2, oy + C - 2, (r() - 0.5) * 0.3, C * 0.92, 6, 3); x.restore();
  }
  picture = new THREE.CanvasTexture(cv); picture.flipY = false; picture.anisotropy = 4;
  return picture;
}

const cornersOf = (geo) => (geo.index ? geo.index.array : Uint32Array.from({ length: geo.attributes.position.count }, (_, i) => i));
/** Places on the wood higher than `low`, one in each small cell `s` wide: x, y, z one after another. */
function woodPlaces(wood, low, s) {
  const p = wood.attributes.position, idx = cornersOf(wood), seen = new Set(), out = [];
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 2; e++) {
    const a = idx[t + e], b = idx[t + e + 1], x0 = p.getX(a), y0 = p.getY(a), z0 = p.getZ(a), dx = p.getX(b) - x0, dy = p.getY(b) - y0, dz = p.getZ(b) - z0, n = Math.min(40, Math.ceil(Math.hypot(dx, dy, dz) / s));
    for (let i = 0; i < n; i++) {
      const x = x0 + dx * i / n, y = y0 + dy * i / n, z = z0 + dz * i / n, c = ((Math.round(x / s) + 512) * 1024 + Math.round(y / s) + 512) * 1024 + Math.round(z / s) + 512;
      if (y > low && !seen.has(c)) { seen.add(c); out.push(x, y, z); }
    }
  }
  return out;
}
/**
 * Where each corner of a leaf card lies on its spray of twigs (across, and from the tip down to the foot), a number of the card's own (0..1), and whether it shows twigs at all
 * (1, or 0: gone with its leaves), as the attribute `aTwig`. Every card is a piece of its own. A spray has its foot at that side of its card that lies nearest to the wood (`wood`,
 * the shape of the trunk and the boughs), so it grows out of a branch; cards no branch comes near show none, or they hung in the air. A crown of many small cards keeps fewer
 * of them than one of few large ones, or it would be a ball of brown wool.
 */
export function twigCards(geo, wood) {
  if (geo.attributes.aTwig) return geo;
  const uv = geo.attributes.uv, n = uv.count, idx = cornersOf(geo), of = new Int32Array(n).map((_, i) => i), out = new Float32Array(n * 4), box = new Map(), p = geo.attributes.position;
  const find = (v) => { while (of[v] !== v) v = of[v] = of[of[v]]; return v; };
  for (let t = 0; t < idx.length; t += 3) { const a = find(idx[t]); of[find(idx[t + 1])] = a; of[find(idx[t + 2])] = a; }
  for (let v = 0; v < n; v++) {
    const k = find(v), a = uv.getX(v), b = uv.getY(v); let q = box.get(k); if (!q) box.set(k, q = { u0: a, u1: a, v0: b, v1: b, own: (box.size * 0.61803399 + 0.37) % 1, size: 0, turn: 0, far: 0, keep: 0, sides: new Float32Array(16) });
    q.u0 = Math.min(q.u0, a); q.u1 = Math.max(q.u1, a); q.v0 = Math.min(q.v0, b); q.v1 = Math.max(q.v1, b);
  }
  const place = (v, q) => [(uv.getX(v) - q.u0) / Math.max(1e-6, q.u1 - q.u0), (uv.getY(v) - q.v0) / Math.max(1e-6, q.v1 - q.v0)];
  // (of each card: its size, and the middle of each of its four sides: below, above, left, right)
  const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = lo.clone().negate(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let all = 0;
  for (let t = 0; t < idx.length; t += 3) {
    a.fromBufferAttribute(p, idx[t]); b.fromBufferAttribute(p, idx[t + 1]); c.fromBufferAttribute(p, idx[t + 2]); lo.min(a).min(b).min(c); hi.max(a).max(b).max(c);
    const size = b.sub(a).cross(c.sub(a)).length() / 2; box.get(find(idx[t])).size += size; all += size;
  }
  for (let v = 0; v < n; v++) {
    const q = box.get(find(v)), [x, y] = place(v, q), S = q.sides;
    for (const side of [y > 0.6 ? 0 : y < 0.4 ? 1 : -1, x < 0.4 ? 2 : x > 0.6 ? 3 : -1]) if (side >= 0) { S[side * 4] += p.getX(v); S[side * 4 + 1] += p.getY(v); S[side * 4 + 2] += p.getZ(v); S[side * 4 + 3]++; }
  }
  const half = hi.clone().sub(lo).multiplyScalar(0.5), wide = Math.max(1e-6, (half.x + half.z) / 2), near = wood ? woodPlaces(wood, lo.y, wide * 0.12) : null, cards = [];
  for (const q of box.values()) {
    if (!q.size) continue;
    if (near && near.length) {
      let best = Infinity;
      for (let s = 0; s < 4; s++) { const m = q.sides[s * 4 + 3]; if (!m) continue; const x = q.sides[s * 4] / m, y = q.sides[s * 4 + 1] / m, z = q.sides[s * 4 + 2] / m; for (let i = 0; i < near.length; i += 3) { const d = (near[i] - x) ** 2 + (near[i + 1] - y) ** 2 + (near[i + 2] - z) ** 2; if (d < best) { best = d; q.turn = s; } } }
      q.far = Math.sqrt(best); if (q.far > REACH * Math.sqrt(q.size)) continue;
    }
    cards.push(q);
  }
  const keep = Math.round(box.size * Math.min(MOST, THICK * Math.PI * wide * half.y / Math.max(all, 1e-6)));
  cards.sort((q, w) => q.far / wide * 3 + q.own - w.far / wide * 3 - w.own).forEach((q, i) => { q.keep = i < keep ? 1 : 0; });
  for (let v = 0; v < n; v++) {
    const q = box.get(find(v)), [x, y] = place(v, q), s = q.turn;
    out[v * 4] = s < 2 ? x : y; out[v * 4 + 1] = s === 0 ? y : s === 1 ? 1 - y : s === 2 ? 1 - x : x; out[v * 4 + 2] = q.own; out[v * 4 + 3] = q.keep;
  }
  geo.setAttribute('aTwig', new THREE.BufferAttribute(out, 4));
  return geo;
}
/** The quarter of the picture a card takes, by its own number. */
const cellOf = (own) => { const k = Math.floor((own * 41.7) % 1 * 4); return [(k % 2) * 0.5, (k >> 1) * 0.5]; };
/** The crown of a bare tree as it is photographed for its card far off: only the cards with twigs, laid on the twigs' picture. */
export function bareCrown(geo, wood) {
  twigCards(geo, wood); const T = geo.attributes.aTwig, uv = new Float32Array(T.count * 2), idx = cornersOf(geo), keep = [], out = new THREE.BufferGeometry();
  for (let v = 0; v < T.count; v++) { const c = cellOf(T.getZ(v)); uv[v * 2] = c[0] + 0.5 * T.getX(v); uv[v * 2 + 1] = c[1] + 0.5 * T.getY(v); }
  for (let t = 0; t < idx.length; t += 3) if (T.getW(idx[t]) > 0.5) keep.push(idx[t], idx[t + 1], idx[t + 2]);
  out.setAttribute('position', geo.attributes.position); out.setAttribute('normal', geo.attributes.normal); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setIndex(keep);
  return out;
}

const HEAD = 'attribute vec4 aTwig;\nvarying vec3 vTwig;\n', FRAG = 'varying vec3 vTwig;\nuniform sampler2D uTwigs;\nuniform float uBare;\n';
/** (vTwig.z: 0 a card in leaf, 1 one with twigs) */
const READ = `vTwig = vec3(0.0); float cardGone = 0.0, eighths = 0.0;
      #ifdef USE_INSTANCING_COLOR
      {
        eighths = floor(instanceColor.r * 0.5 + 0.001); // (see redOf)
        if (eighths > 0.5 && aTwig.z < eighths / 8.0) {
          float k = floor(fract(aTwig.z * 41.7) * 4.0);
          vTwig = vec3(vec2(mod(k, 2.0), floor(k * 0.5)) * 0.5 + 0.5 * aTwig.xy, 1.0); cardGone = 1.0 - aTwig.w;
        }
      }
      #endif`, DROP = 'if (cardGone > 0.5) transformed = vec3(0.0); // (no card there at all)\n#include <project_vertex>';
/** How much of a pixel the twigs cover: thin as they are, they would be gone a little way off, so they thicken as they shrink. */
const COVER = `float twigs = 0.0;
      if (uBare > 0.5) {
        twigs = texture2D(uTwigs, vTwig.xy).a;
        #if __VERSION__ >= 300
        vec2 tw = fwidth(vTwig.xy) * 512.0; twigs *= mix(1.3, 2.0, smoothstep(1.0, 9.0, max(tw.x, tw.y)));
        #else
        twigs *= 2.0;
        #endif
      }`;

/** A crown's leaf material whose trees can stand bare (their geometry has been through `twigCards`). */
export function bareInWinter(mat) {
  const prev = mat.onBeforeCompile, baseKey = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.uniforms.uTwigs = { value: twigPicture() }; sh.uniforms.uBare = bareU;
    sh.vertexShader = HEAD + sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      ${READ}
      #ifdef USE_INSTANCING_COLOR
      vColor.r *= (instanceColor.r - 2.0 * eighths) / max(instanceColor.r, 0.001);
      if (vTwig.z > 0.5) vColor.rgb = mix(vec3(dot(vColor.rgb, vec3(0.3333))), vColor.rgb, 0.65); // (grey-brown wood)
      #endif`).replace('#include <project_vertex>', DROP);
    sh.fragmentShader = FRAG + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      ${COVER}
      if (vTwig.z > 0.5) diffuseColor = vec4(diffuse * 0.8, 1.0);`).replace('#include <roughnessmap_fragment>', `if (vTwig.z > 0.5) { diffuseColor.a = min(1.0, twigs); if (twigs < 0.06) discard; }
      #include <roughnessmap_fragment>`).replace('if (uNeon > 0.001) {', 'if (uNeon > 0.001 && vTwig.z < 0.5) {'); // (petals glow by night: core/materials.js blossomGlow. Twigs do not)
  };
  mat.customProgramCacheKey = () => baseKey + '|bare';
  return mat;
}
/** The same for the material its shadow is drawn with. */
export function bareShade(mat) {
  const prev = mat.onBeforeCompile, baseKey = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.uniforms.uTwigs = { value: twigPicture() }; sh.uniforms.uBare = bareU;
    sh.vertexShader = HEAD + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      ${READ}`).replace('#include <project_vertex>', DROP);
    sh.fragmentShader = FRAG + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      ${COVER}
      if (vTwig.z > 0.5) { if (twigs < 0.4) discard; diffuseColor.a = 1.0; }`);
  };
  mat.customProgramCacheKey = () => baseKey + '|bareshade';
  return mat;
}
