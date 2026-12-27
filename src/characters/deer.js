// Deer, made in code (the owner: "life, but existing one are not detailed"; step 6 of the meadow shot,
// docs/endless-world.md). A doe, a stag with branching antlers, a fawn: a sculpted body (a deep chest, a tucked belly, a
// round rump) with its coat painted in code (darker along the back, cream beneath, a white rump, pale spots on a fawn or
// a grove's deer), a curving neck, a head that narrows to a dark nose with big dark eyes and great cupped ears, slender
// jointed legs (the hind leg's hock bending back) on small dark hooves, and a tail that flicks.
// `poseDeer` moves one: grazing (head down, an ear flicking, a step now and then), standing alert (head up, ears
// forward), walking (a four-beat walk), bounding (all four legs together, the white tail up).
import * as THREE from 'three';
import { mulberry32, TAU, lerp, damp } from '../core/math.js';
import { std, enableShadows, mergeLimbs } from '../core/materials.js';

const coats = new Map();
/** The body's coat, painted in code over the body's own wrap (u round it: 0.25 the chest, 0.75 the rump; v top to belly). */
function coatTexture(spotted, tone) {
  const key = (spotted ? 's' : 'p') + tone;
  if (coats.has(key)) return coats.get(key);
  const W = 256, H = 128, cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = cv.getContext('2d'), r = mulberry32(spotted ? 811 : 337);
  const [back, side, belly] = tone === 'grey' ? ['#6d5a48', '#8f7a63', '#e6ddcf'] : tone === 'white' ? ['#dfe0e2', '#f1f0ee', '#ffffff'] : ['#74492b', '#a8703f', '#eedfc6'];
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, back); grad.addColorStop(0.3, side); grad.addColorStop(0.56, side); grad.addColorStop(0.7, belly); grad.addColorStop(1, belly);
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  // a darker line down the spine
  g.fillStyle = tone === 'white' ? 'rgba(170, 176, 190, 0.4)' : 'rgba(60, 36, 20, 0.45)'; g.fillRect(0, 0, W, H * 0.06);
  // the white rump, round the tail
  const blot = (x, y, rx, ry, col) => { for (const dx of [-W, 0, W]) { const rg = g.createRadialGradient(x + dx, y, 0, x + dx, y, Math.max(rx, ry)); rg.addColorStop(0, col); rg.addColorStop(0.7, col); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.save(); g.translate(x + dx, y); g.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry)); g.translate(-(x + dx), -y); g.fillStyle = rg; g.beginPath(); g.arc(x + dx, y, Math.max(rx, ry), 0, TAU); g.fill(); g.restore(); } };
  blot(W * 0.75, H * 0.42, W * 0.07, H * 0.24, 'rgba(250, 246, 238, 0.95)');
  // a paler throat and chest
  blot(W * 0.25, H * 0.62, W * 0.06, H * 0.2, 'rgba(236, 222, 200, 0.7)');
  if (spotted) {
    // pale spots in loose rows along each flank, thickest along the back
    for (const [u0, u1] of [[0.3, 0.7], [0.8, 1.2]]) {
      for (let row = 0; row < 4; row++) {
        const y = H * (0.13 + row * 0.085);
        for (let u = u0 + r() * 0.03; u < u1; u += 0.028 + r() * 0.02) {
          const x = ((u % 1) + 1) % 1 * W, rad = 2.2 + r() * 1.6 - row * 0.2;
          g.fillStyle = `rgba(252, 246, 234, ${0.75 + r() * 0.2})`;
          for (const dx of [-W, 0, W]) { g.beginPath(); g.ellipse(x + dx + (r() - 0.5) * 3, y + (r() - 0.5) * 5, rad * 1.3, rad, 0, 0, TAU); g.fill(); }
        }
      }
    }
  }
  const t = new THREE.CanvasTexture(cv);
  coats.set(key, t);
  return t;
}

/** A sphere pushed into shape: `f(v, n)` moves each point `v` (with its place on the unit sphere `n`). */
function sculpt(f, ws = 18, hs = 12) {
  const geo = new THREE.SphereGeometry(1, ws, hs), p = geo.attributes.position, v = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); n.copy(v).normalize(); f(v, n); p.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals();
  return geo;
}
/** Colours a geometry's points: `f(v)` gives each its colour. */
function paint(geo, f) {
  const p = geo.attributes.position, c = new Float32Array(p.count * 3), v = new THREE.Vector3(), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); col.set(f(v)); c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}
const tapered = (r0, r1, len, seg = 8) => new THREE.CylinderGeometry(r1, r0, len, seg, 1).translate(0, -len / 2, 0); // (hangs down from its top)

/**
 * A deer. `kind`: 'doe', 'stag' or 'fawn'; `spotted`: a dappled coat (a fawn always is). Facing +z, standing on y = 0.
 * `pieces`: leave its materials its own, for one that changes them (features/whitestag.js); else what hangs together is drawn as one.
 * Returns the rig: `g` (the whole), `neck`, `head`, `ears`, `tail`, `legs` (each { hip, knee, hind }), `spots`
 * (`spots.visible` dapples the coat), and the state `poseDeer` keeps.
 */
export function makeDeer({ kind = 'doe', spotted = false, tone = 'brown', pieces = false } = {}) {
  const fawn = kind === 'fawn', stag = kind === 'stag';
  const g = new THREE.Group(), root = new THREE.Group(); g.add(root);
  const coatMat = std('#ffffff', { map: coatTexture(spotted || fawn, tone), flatShading: false, roughness: 0.9 });
  const fur = std('#ffffff', { vertexColors: true, flatShading: false, roughness: 0.9 });
  const dark = std('#24180f', { flatShading: false, roughness: 0.6 }), eyeMat = std('#120c08', { flatShading: false, roughness: 0.2, metalness: 0.1 });
  const shine = std('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.4, flatShading: false });
  const white = tone === 'white', side = tone === 'grey' ? '#8f7a63' : white ? '#efeeec' : '#a8703f', backC = tone === 'grey' ? '#6d5a48' : white ? '#dcdde0' : '#7a4c2c', pale = white ? '#ffffff' : '#eedfc6', hoofC = white ? '#5d5a58' : '#2a1d14';

  // the body: deep at the chest, tucked at the belly, round at the rump, a little hump at the withers
  const body = new THREE.Mesh(sculpt((v, n) => {
    v.x *= 0.19; v.z *= 0.5; v.y *= 0.23;
    if (n.y < 0) v.y *= 1 + 0.2 * Math.max(0, n.z) - 0.12 * (1 - Math.abs(n.z)); // (deep chest, tucked belly)
    if (n.y > 0.3) v.y += 0.025 * Math.max(0, n.z + 0.2); // (the withers)
    v.x *= 1 + 0.12 * Math.max(0, -n.z) * (n.y > -0.4 ? 1 : 0); // (the haunches)
  }, 20, 14), coatMat);
  body.position.set(0, 0.97, 0);
  body.rotation.y = 0; // (the coat's wrap: u 0.25 at the chest, +z)
  root.add(body);

  // the neck: from the chest up and forward, slimmer at the head; cream at the throat
  const neck = new THREE.Group(); neck.position.set(0, 0.98, 0.37); root.add(neck);
  const neckGeo = paint(new THREE.CylinderGeometry(0.062, 0.115, 0.52, 12, 4).translate(0, 0.26, 0), (v) => (v.z > 0.04 && v.y < 0.42 ? pale : side));
  const neckMesh = new THREE.Mesh(neckGeo, fur); neckMesh.rotation.x = 0.42; neck.add(neckMesh);
  const neckEnd = new THREE.Group(); neckEnd.position.set(0, Math.cos(0.42) * 0.5, Math.sin(0.42) * 0.5); neck.add(neckEnd);

  // the head: narrowing to the muzzle, a dark nose, a pale chin and eye ring, big dark eyes, great cupped ears
  const head = new THREE.Group(); neckEnd.add(head); head.rotation.x = -0.42;
  const headGeo = paint(sculpt((v, n) => {
    v.x *= 0.075; v.y *= 0.082; v.z *= 0.165;
    const f = Math.max(0, n.z); v.x *= 1 - 0.42 * f; v.y *= 1 - 0.3 * f; v.y -= 0.02 * f; // (the muzzle)
    v.z += 0.08;
  }), (v) => (v.z > 0.21 ? (white ? '#8f8a8a' : '#3a2a1f') : v.y < -0.035 ? pale : v.y > 0.05 ? backC : side));
  head.add(new THREE.Mesh(headGeo, fur));
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8).scale(1.25, 0.9, 0.8), dark); nose.position.set(0, -0.012, 0.243); head.add(nose);
  for (const s of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.006, 6, 12), std(pale, { flatShading: false })); ring.position.set(s * 0.058, 0.028, 0.06); ring.rotation.y = s * 1.2; head.add(ring);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.019, 12, 10), eyeMat); eye.position.set(s * 0.06, 0.028, 0.06); head.add(eye);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.005, 6, 5), shine); glint.position.set(s * 0.074, 0.036, 0.068); head.add(glint);
  }
  const ears = [-1, 1].map((s) => {
    const ear = new THREE.Group(); ear.position.set(s * 0.05, 0.06, 0.0); head.add(ear);
    const outer = new THREE.Mesh(sculpt((v, n) => { v.x *= 0.05; v.y *= 0.105; v.z *= 0.018; if (n.z > 0) v.z -= 0.022 * (1 - n.y * n.y); v.y += 0.09; }, 12, 10), std(side, { flatShading: false }));
    const inner = new THREE.Mesh(sculpt((v) => { v.x *= 0.036; v.y *= 0.08; v.z *= 0.008; v.y += 0.09; v.z += 0.006; }, 10, 8), std('#e9d2bf', { flatShading: false }));
    ear.add(outer, inner);
    ear.rotation.set(-0.25, 0, s * -1.05); // (out to the side and a little back)
    return ear;
  });

  // antlers: a beam out, up and forward each side, with tines
  if (stag) {
    const bone = std('#d9c7a2', { flatShading: false, roughness: 0.8 });
    for (const s of [-1, 1]) {
      const beam = new THREE.Group(); beam.position.set(s * 0.035, 0.075, -0.01); head.add(beam);
      let at = beam; const segs = [[0.11, -0.5 * s, 0.3], [0.1, -0.15 * s, 0.15], [0.09, 0.05 * s, -0.25], [0.07, 0.1 * s, -0.35]];
      segs.forEach(([len, rz, rx], i) => {
        const seg = new THREE.Group(); seg.rotation.set(rx, 0, rz); at.add(seg);
        seg.add(new THREE.Mesh(new THREE.CylinderGeometry(0.009 - i * 0.0015, 0.013 - i * 0.0015, len, 6).translate(0, len / 2, 0), bone));
        if (i > 0) { const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.008, 0.08, 5).translate(0, 0.04, 0), bone); tine.rotation.set(0.9, 0, -0.3 * s); seg.add(tine); }
        const next = new THREE.Group(); next.position.y = len; seg.add(next); at = next;
      });
    }
  }

  // legs: shoulder or haunch, a slender shank to the knee (the hind leg's hock, bending back), a slimmer cannon, a dark hoof
  const legs = [[0.1, 0.84, 0.33, false], [-0.1, 0.84, 0.33, false], [0.105, 0.9, -0.34, true], [-0.105, 0.9, -0.34, true]].map(([x, y, z, hind]) => {
    const hip = new THREE.Group(); hip.position.set(x, y, z); root.add(hip);
    const upperLen = hind ? 0.36 : 0.37, lowerLen = y - upperLen - 0.05;
    const upper = paint(tapered(hind ? 0.075 : 0.06, 0.03, upperLen, 9), (v) => (v.y > -0.12 ? side : side));
    hip.add(new THREE.Mesh(upper, fur));
    if (hind) { const ham = new THREE.Mesh(sculpt((v) => { v.x *= 0.085; v.y *= 0.15; v.z *= 0.12; v.y -= 0.02; }), std(side, { flatShading: false })); ham.position.set(0, 0.075, -0.01); hip.add(ham); } // (the haunch, up in the body, so the thigh is not a slab under it)
    const knee = new THREE.Group(); knee.position.y = -upperLen; hip.add(knee);
    knee.add(new THREE.Mesh(paint(tapered(0.026, 0.02, lowerLen, 7), (v) => (v.y < -lowerLen * 0.75 ? (white ? '#b9b8b8' : '#5a4030') : hind || white ? side : '#9a6a40')), fur));
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.05, 7).translate(0, -0.025, 0.006), std(hoofC, { flatShading: false })); hoof.position.y = -lowerLen; knee.add(hoof);
    if (hind) { hip.rotation.x = 0.12; knee.rotation.x = -0.2; } // (the hind leg's lean and hock at rest)
    return { hip, knee, hind, rest: [hip.rotation.x, knee.rotation.x] };
  });

  // the tail: brown above, white beneath, raised in flight
  const tail = new THREE.Group(); tail.position.set(0, 1.1, -0.5); root.add(tail);
  const tailGeo = paint(sculpt((v, n) => { v.x *= 0.04; v.y *= 0.085; v.z *= 0.03; v.y -= 0.07; }, 10, 8), (v) => (v.z < -0.005 ? '#faf6ee' : side));
  const tailMesh = new THREE.Mesh(tailGeo, fur); tailMesh.rotation.x = 0.25; tail.add(tailMesh);

  enableShadows(g); if (!pieces) mergeLimbs(g, [root, neck, head, ...ears, tail, ...legs.flatMap((l) => [l.hip, l.knee])]);
  const scale = fawn ? 0.62 : stag ? 1.08 : 1;
  g.scale.setScalar(scale);
  const plain = coatTexture(false, tone), dappled = coatTexture(true, tone);
  const spots = {
    _v: spotted || fawn,
    get visible() { return this._v; },
    set visible(v) { this._v = v || fawn; coatMat.map = this._v ? dappled : plain; coatMat.needsUpdate = true; },
  };
  return { g, root, kind, neck, head, ears, tail, legs, spots, scale, pose: { gait: 0, look: 0, earT: [0, 0], earK: [0, 0], tailUp: 0, step: 0 } };
}

/**
 * Moves a deer for its state: 'graze' (head down; `look` 0..1 lifts it, alert), 'walk' or 'bound', with `phase` the
 * stride (radians: one turn a stride) and `dt` the time step. Keeps the legs, neck, head, ears and tail in step.
 */
export function poseDeer(d, state, phase, dt, look = 0) {
  const P = d.pose, bound = state === 'bound', walk = state === 'walk';
  P.look = damp(P.look, look, 4, dt);
  // the neck: down to the grass, up and alert, or out in flight
  const neckX = bound ? 0.05 : walk ? 0.45 : lerp(2.1, -0.2, P.look);
  d.neck.rotation.x = damp(d.neck.rotation.x, neckX, 5, dt);
  // the head, by how it is held in the world (0 level, more nose down): to the grass, level and a little down when alert or walking, stretched out in flight
  d.head.rotation.x = (bound ? -0.05 : walk ? 0.3 : lerp(1.4, 0.22, P.look)) - d.neck.rotation.x;
  // the ears: flick one now and then while grazing; forward and up when alert
  for (let i = 0; i < 2; i++) {
    P.earT[i] -= dt;
    if (P.earT[i] <= 0) { P.earT[i] = 1.5 + Math.random() * 5; P.earK[i] = 1; }
    P.earK[i] = Math.max(0, P.earK[i] - dt * 5);
    const s = i ? 1 : -1, flick = Math.sin(P.earK[i] * Math.PI * 2) * 0.35 * P.earK[i];
    d.ears[i].rotation.z = s * -(1.05 - P.look * 0.35) + flick * s;
    d.ears[i].rotation.x = -0.25 - P.look * 0.35 + (bound ? 0.5 : 0);
  }
  // the tail: a flick now and then, up and white in flight
  P.tailUp = damp(P.tailUp, bound ? 1 : 0, 6, dt);
  d.tail.rotation.x = -P.tailUp * 1.4 + (state === 'graze' ? Math.max(0, Math.sin(phase * 0.7 + 1) - 0.92) * 6 : 0);
  // the legs
  d.legs.forEach((l, i) => {
    const [h0, k0] = l.rest;
    if (bound) {
      // all four together: reach out front and back, gather under
      const s = Math.sin(phase), gather = Math.max(0, -s);
      l.hip.rotation.x = h0 + (l.hind ? 0.9 * s : -0.9 * s);
      l.knee.rotation.x = k0 + (l.hind ? -0.9 : 1.1) * gather;
    } else if (walk || state === 'step') {
      // a four-beat walk: left hind, left fore, right hind, right fore
      const off = [0.25, 0.75, 0, 0.5][i] * TAU, s = Math.sin(phase + off), lift = Math.max(0, Math.cos(phase + off));
      l.hip.rotation.x = h0 - s * 0.32;
      l.knee.rotation.x = k0 + (l.hind ? -0.55 : 0.75) * lift;
    } else {
      l.hip.rotation.x = damp(l.hip.rotation.x, h0, 6, dt);
      l.knee.rotation.x = damp(l.knee.rotation.x, k0, 6, dt);
    }
  });
  // the body rises and falls in a bound, sways a little at a walk
  d.root.position.y = bound ? Math.max(0, Math.sin(phase)) * 0.32 : walk ? Math.abs(Math.sin(phase * 2)) * 0.012 : 0;
  d.root.rotation.x = bound ? -Math.cos(phase) * 0.18 : walk ? 0 : 0.06 * (1 - P.look); // (grazing, a little down at the front)
}
