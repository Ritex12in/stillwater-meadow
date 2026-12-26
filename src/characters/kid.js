// The children: chibi figures about three heads tall, with a big round head, large eyes, fluffy
// hair, short limbs and chunky sneakers. One builder makes both (the boy you play and the girl who
// wanders the meadow) from a spec of outfit, hair and colours.
//
// Joints are groups, so limbs rotate: hips and knees, shoulders and elbows, the head, the hair and
// the backpack (which lag a little behind the body), and a face whose eyes, brows and mouth change
// with the expression (see makeFace). `dims` gives the sizes other code needs (hip height, where
// the hand is on the arm, eye height) so nothing else hard-codes the body's measurements.
import * as THREE from 'three';
import { TAU, damp, lerp } from '../core/math.js';
import { makeMarks } from './marks.js';
import { given } from '../core/noted.js';
import { sculpt, join, flipped, ribbon, twoForms, sphere, ellipsoid, capsule, rbox, strand, ring, tube, smin, smax, blend, union, carve, both, grow, once, mirror, turned, above, frontOf } from '../core/sculpt.js';

// What a surface of the figure is, for the way it takes light (see soft): cloth, rubber and the rest 0, skin -1, hair -2.
const SKIN = -1, HAIR = -2;
/** How each of those (0, -1, -2) takes light: how far its colour deepens in shade, the share of the sun's light it still gets there, its share of the sun in the sun; and its tint in shade. */
const SHADE = { uShade: { value: [[0.1, 0.42, 1], [0.15, 0.6, 0.93], [0.05, 0.72, 0.78]].map((a) => new THREE.Vector3(...a)) }, uShadeTint: { value: [[1, 0.94, 0.88], [1, 0.91, 0.95], [1, 0.97, 0.98]].map((a) => new THREE.Vector3(...a)) } };
/**
 * Whether the sun gets past everything more than 1.2 m off, by four points of its shadow map, blended (three's own lookup reads 16: on
 * the owner's computer that cost over a millisecond a frame more). Nearer things are left out: they are the figure itself.
 */
const FAR = `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
float farShadow() {
  vec3 q = vDirectionalShadowCoord[ 0 ].xyz;
  q.z -= 1.2 * length(vec3(directionalShadowMatrix[ 0 ][ 0 ].z, directionalShadowMatrix[ 0 ][ 1 ].z, directionalShadowMatrix[ 0 ][ 2 ].z)); // (a metre toward the sun, in the map's depth)
  if (q.z > 1.0 || any(greaterThan(abs(q.xy - 0.5), vec2(0.5)))) return 1.0;
  vec2 size = directionalLightShadows[ 0 ].shadowMapSize, t = q.xy * size - 0.5, f = fract(t), a = (t - f + 0.5) / size, b = a + 1.0 / size;
  return mix(mix(texture2DCompare(directionalShadowMap[ 0 ], a, q.z), texture2DCompare(directionalShadowMap[ 0 ], vec2(b.x, a.y), q.z), f.x),
    mix(texture2DCompare(directionalShadowMap[ 0 ], vec2(a.x, b.y), q.z), texture2DCompare(directionalShadowMap[ 0 ], b, q.z), f.x), f.y);
}
#endif`;
/** three's lights, but the sun's shadow is not looked up on the side turned away from it, where no sunlight falls (that pays part of the above back). */
const LIGHTS = inject(THREE.ShaderChunk.lights_fragment_begin, 'all( bvec2( directLight.visible, receiveShadow ) ) ? getShadow( directionalShadowMap', '( receiveShadow && dot( normal, directLight.direction ) > 0.0 ) ? getShadow( directionalShadowMap', true);
/**
 * Soft, drawn-looking shading, on any standard material: a warm glow round the edges, and shade as the owner's sheets paint it.
 * Lit by the sky and the grass alone, a surface in shade took their colour at a third of its brightness: skin went olive, and brown
 * hair near black beside its copper in the sun. Here it deepens toward its own colour (light that has bounced about in skin or hair
 * comes out more of that colour: skin turns pink, never green), and gets a share of the sun's light back off the ground about it, its
 * colour half bleached (the desert's own turned faces orange): less from a weak sun or the moon, and less where a tree or a cliff
 * stands in the sun's way (`kFar`). Hair takes no shadow of its own and darkens by `kFar` alone: it stayed sunlit under a tree.
 * `kind`: 0, SKIN or HAIR; a sculpture of many layers tells them apart by the vertex (see cloth).
 */
function soft(m, kind = 0) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, SHADE, { uKind: { value: kind } });
    let f = inject(inject(sh.fragmentShader, '#include <shadowmap_pars_fragment>', FAR), '#include <lights_fragment_begin>', LIGHTS, true);
    f = inject(f, '#include <lights_fragment_end>', `
  float kFar = 1.0;
  #if NUM_DIR_LIGHTS > 0
  {
    vec3 kSun = directionalLights[ 0 ].color, kOwn = material.diffuseColor, kS = KID_KIND < -1.5 ? uShade[ 2 ] : KID_KIND < -0.5 ? uShade[ 1 ] : uShade[ 0 ], kT = KID_KIND < -1.5 ? uShadeTint[ 2 ] : KID_KIND < -0.5 ? uShadeTint[ 1 ] : uShadeTint[ 0 ];
    float kTurn = dot(normal, directionalLights[ 0 ].direction), kHere = 1.0;
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      kFar = farShadow() * cloudLight(directionalShadowMap[ 0 ]); // (a cloud in the sun's way too: world/cloudshade.js)
      kHere = receiveShadow ? dot(directLight.color, vec3(1.0)) / max(dot(kSun, vec3(1.0)), 1e-4) : kFar;
    #endif
    float kLit = max(kTurn, 0.0) * kHere, kLum = dot(kSun, vec3(0.3, 0.59, 0.11)), kDay = smoothstep(0.1, 0.8, kLum);
    vec3 kDeep = kOwn * mix(vec3(1.0), kOwn / max(max(kOwn.r, max(kOwn.g, kOwn.b)), 0.02), kS.x) * kT;
    reflectedLight.directDiffuse -= kSun * kOwn * max(kTurn, 0.0) * ((receiveShadow ? kHere : 1.0) - kHere * kS.z);
    if (!receiveShadow) reflectedLight.directSpecular *= kFar;
    reflectedLight.indirectDiffuse = irradiance * RECIPROCAL_PI * mix(kDeep, kOwn, kLit) + kDeep * mix(kSun, vec3(kLum), 0.5) * (kS.y * kDay * mix(0.6, 1.0, kFar) * (0.8 + 0.35 * kTurn) * (1.0 - kLit) * (1.0 - kLit));
  }
  #endif`);
    f = inject(f, 'gl_FragColor = vec4( outgoingLight, diffuseColor.a );', `
      float kRim = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 2.6);
      outgoingLight += diffuseColor.rgb * (kRim * 0.2 + 0.05) * vec3(1.0, 0.94, 0.88);
      gl_FragColor = vec4( outgoingLight, diffuseColor.a );`, true);
    sh.fragmentShader = '#ifndef KID_KIND\n#define KID_KIND uKind\n#endif\nuniform float uKind;\nuniform vec3 uShade[ 3 ];\nuniform vec3 uShadeTint[ 3 ];\n' + f;
  };
  m.customProgramCacheKey = () => 'kidsoft';
  return m;
}
const smooth = (color, extra, kind) => soft(new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.9, metalness: 0 }, extra || {})), kind);
const pivot = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
const EUL = new THREE.Euler(), MAT = new THREE.Matrix4();
/** Move a geometry into place: optional turn (rx, ry, rz), then scale, then position. */
function put(g, x, y, z, o = {}) {
  if (o.s) g.scale(o.s[0], o.s[1], o.s[2]);
  if (o.r) g.applyMatrix4(MAT.makeRotationFromEuler(EUL.set(o.r[0], o.r[1], o.r[2])));
  return g.translate(x, y, z);
}
const ball = (r, x, y, z, o) => put(new THREE.IcosahedronGeometry(r, 2), x, y, z, o);

/** Several shapes as one geometry, keeping their own (smooth) normals. */
function merge(geos) {
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const n = parts.reduce((a, g) => a + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  parts.forEach((g) => { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}
/** One mesh of one material from several shapes. `small` pieces skip the shadow pass. */
function lump(parent, mat, geos, small = false) {
  const m = new THREE.Mesh(merge(geos), mat);
  m.castShadow = !small; m.receiveShadow = true;
  parent.add(m);
  return m;
}

export const KIDS = {
  boy: {
    skin: '#f3c9a5', hair: '#3f251b', eye: '#4a2c1e',
    top: '#f2e8d8', jacket: '#5f7d4a', pants: '#c9a878', cuff: '#d8bd92', shoe: '#6a8a58', pack: '#8a5a3c', packTrim: '#6e4530',
    hairStyle: 'fluffy', badge: '#e8c25a', pocket: true,
  },
  girl: {
    skin: '#f3c4a2', hair: '#3f251c', eye: '#4a2c1e',
    top: '#f3e9da', jacket: null, pants: '#5f7fa8', cuff: '#8fa6c6', shoe: '#ee9aa4', pack: '#e58d95', packTrim: '#cf747e',
    hairStyle: 'bun', lashes: true, pocket: false, pocketPose: 'pouch', scrunchie: '#f2a0ad', motif: 'cat', wideLegs: true, patch: '#d98a5a',
    build: 'bell', bag: 'dome', foot: [0.9, 0.95, 0.94],
  },
};
// Winter costumes for the same two: faces, hair and proportions unchanged, dressed for the snow
// (and for dancing on the ice).
KIDS.boyWinter = Object.assign({}, KIDS.boy, { winter: true, packed: true, coat: '#2c3e63', coatTrim: '#22304d', pants: '#3a3f4a', boot: '#6b4a32', bootTrim: '#e9dfcf', pocket: false, badge: null });
KIDS.girlWinter = Object.assign({}, KIDS.girl, { winter: true, packed: true, coat: '#c4323a', coatTrim: '#a3262e', pants: '#4a3a44', boot: '#f1ece4', bootTrim: '#ffffff', skirt: '#f6f2ec', scarf: '#fbf8f2', hat: '#fbf8f2', wideLegs: false, patch: null, motif: null });

// The skipper (the owner: "redesign the skipper"), drawn as the children are: an old boatman in a green
// knitted coat buttoned to the neck, a mustard scarf, dark trousers and boots, short grey hair under his
// straw hat (the boat adds the hat), a white moustache and beard, smaller kindly eyes and a round nose.
KIDS.skipper = Object.assign({}, KIDS.boy, { winter: true, coat: '#5d6b4c', coatTrim: '#4a563c', pants: '#3b3530', boot: '#4a3a2c', bootTrim: '#5c4a38', scarf: '#c49a52',
  hair: '#c9c3ba', skin: '#e0ab86', hairStyle: 'old', badge: null, pocket: false, eyeScale: 0.72, browScale: 1.35, nose: 1.5, beard: '#ece7df', detail: 0.6 });

// sizes, in metres (the figure stands about 1.6 m to the top of its hair)
// (proportions after the owner's character sheets: the head about a third of the height, longer legs; and the body measured off them from
// chin to sole, 2026-12-24: the shoulders low and close under the hood, the arms reaching the hips, the feet a hand's breadth apart)
const HIP = 0.63, THIGH = 0.3, SHIN = 0.33, SHOULDER = 1.0, UPPER = 0.17, FORE = 0.155, HAND = 0.034, NECK = 1.19, HEAD = 0.92;
const HIPX = 0.088, KNEEX = 0.036, SHOULDX = 0.163, TOE = 0.14; // out from the middle: the hip, the knee from the hip, the shoulder; how far the toes turn out (radians)
export const KID_DIMS = { hip: HIP, thigh: THIGH, shin: SHIN, shoulder: SHOULDER, shoulderX: SHOULDX, arm: UPPER + FORE + HAND, handY: -(FORE + HAND), toe: TOE, eye: NECK + 0.25, top: NECK + 0.56 * HEAD };

// ───────────── the face ─────────────
// Expressions are sets of targets the face eases toward: how open each eye is (0 shut .. 1, above 1
// wide), whether a shut eye is a happy arc, brow height and tilt, which mouth shows, and blush.
const FACES = {
  calm: { open: 1, arc: 0, brow: 0, tilt: 0, mouth: 'smile', blush: 0.55 },
  happy: { open: 0, arc: 1, brow: 0.012, tilt: 0, mouth: 'grin', blush: 0.9 },
  love: { open: 0, arc: 1, brow: 0.014, tilt: 0, mouth: 'grin', blush: 1.2 },
  wow: { open: 1.16, arc: 0, brow: 0.03, tilt: 0, mouth: 'oh', blush: 0.6 },
  think: { open: 0.95, arc: 0, brow: 0.014, tilt: -0.1, mouth: 'hmm', blush: 0.4, lop: 1, gx: 0.8, gy: 0.9 }, // (looking up and aside)
  worried: { open: 1.08, arc: 0, brow: 0.018, tilt: -0.38, mouth: 'gasp', blush: 0.7 },
  sad: { open: 0.8, arc: 0, brow: -0.004, tilt: -0.42, mouth: 'frown', blush: 0.3 },
  grit: { open: 0.55, arc: 0, brow: -0.02, tilt: 0.42, mouth: 'pout', blush: 0.75 },                       // (grumpy: lowered brows, lids half down)
  sleepy: { open: 0.12, arc: 0, brow: -0.006, tilt: -0.1, mouth: 'smile', blush: 0.5 },
  yawn: { open: 0.06, arc: 0, brow: 0.024, tilt: -0.14, mouth: 'oh', blush: 0.6 },
};
/** Which mouth an expression wears, by its place here (see drawFace). */
const MOUTHS = ['smile', 'grin', 'oh', 'hmm', 'gasp', 'pout', 'frown'];
/** The expressions of one head: they ease numbers (`u`), and the head's skin draws the face from them (see faced). */
function makeFace(head, C) {
  const u = { uBlush: { value: 0.5 }, uSmile: { value: 0 }, uMouth: { value: 0 }, uGaze: { value: new THREE.Vector2() },
    uEye: { value: new THREE.Vector4(1, 1, 1, 2) },   // the lid's line; how wide (1 and up); how far the lash line is flattened; 2 open, 1 shut, 0 shut and laughing
    uBrow: { value: new THREE.Vector4(0, 0, 1, 0) },  // height, the tilt's sine and cosine, how much higher the one on the figure's left is
    uFace: { value: new THREE.Vector4(C.eyeScale || 1, C.browScale || 1, C.lashes ? 1 : 0, C.nose || 1) },            // the eyes' and the brows' size; lashes or none; the nose's size
    uIris: { value: new THREE.Color(C.eye) }, uHair: { value: new THREE.Color(C.hair) } };
  const EH = 0.075; // half the eye's height
  const marks = makeMarks(head); // (the little marks beside the head the sheets draw with each expression)
  const st = { name: 'calm', until: 0, base: 'calm', open: 1, arc: 0, brow: 0, tilt: 0, lop: 0, gx: 0, gy: 0, blush: 0.55, mouth: 'smile', blinkT: 2, smile: 0 };
  return {
    state: st, u,
    /** The face it wears from now on. */
    set(name) { st.base = FACES[name] ? name : 'calm'; },
    /** A passing expression, for `secs`, then back to the standing one. */
    flash(name, secs = 1.5) { if (FACES[name]) { st.name = name; st.until = secs; } },
    update(dt, t) {
      if (st.until > 0) { st.until -= dt; if (st.until <= 0) st.name = st.base; } else st.name = st.base;
      const f = FACES[st.name];
      st.open = damp(st.open, f.open, 14, dt); st.arc = damp(st.arc, f.arc, 14, dt);
      st.brow = damp(st.brow, f.brow, 10, dt); st.tilt = damp(st.tilt, f.tilt, 10, dt); st.lop = damp(st.lop, f.lop || 0, 10, dt);
      st.smile = damp(st.smile, f.mouth === 'grin' ? 1 : f.mouth === 'smile' && f.open > 0.5 ? 0.3 : 0, 9, dt); // (how far the face stretches: a little with a smile, fully with a laugh)
      st.blush = damp(st.blush, f.blush, 5, dt); st.gx = damp(st.gx, f.gx || 0, 8, dt); st.gy = damp(st.gy, f.gy || 0, 8, dt);
      st.blinkT -= dt; if (st.blinkT < -0.13) st.blinkT = 2.2 + ((t * 7.31) % 2.6);
      const open = st.blinkT < 0 ? Math.min(st.open, 0.08) : st.open, o1 = Math.min(1, Math.max(0, open));
      // the lid's line: from the top of the eye (open) to a little below its middle (shut); the lash line rides it, flattening as it closes
      u.uEye.value.set(-0.45 * EH + 1.45 * EH * o1, Math.max(1, open), 0.35 + 0.65 * o1, st.arc > 0.5 ? 0 : open > 0.2 ? 2 : 1);
      u.uGaze.value.set(st.gx * 0.011, st.gy * 0.012);
      u.uBrow.value.set(st.brow, Math.sin(st.tilt), Math.cos(st.tilt), st.lop * 0.02);
      u.uMouth.value = MOUTHS.indexOf(f.mouth); u.uSmile.value = st.smile; u.uBlush.value = 0.8 * st.blush;
      marks.update(dt, st.name);
    },
  };
}

// ───────────── sculpted parts ─────────────
/** Put `code` into a shader's text after (or, with `instead`, in place of) `at`: an error if `at` is not there (a replace that finds nothing fails silently). */
function inject(src, at, code, instead = false) {
  if (!src.includes(at)) throw new Error('shader: no "' + at + '"');
  return src.replace(at, instead ? code : at + '\n' + code);
}
/** A height's bump on the shading normal, from how the height changes across the screen (no map, no UVs). */
const BUMP = `
  vec3 kdx = dFdx(-vViewPosition), kdy = dFdy(-vViewPosition), kr1 = cross(kdy, normal), kr2 = cross(normal, kdx);
  float kdet = dot(kdx, kr1);
  normal = normalize(abs(kdet) * normal - sign(kdet) * (dFdx(kh) * kr1 + dFdy(kh) * kr2));`;
/**
 * Cloth that reads as cloth close up: a fine relief worked into the shading and, faintly, the colour,
 * by the vertex's kind (see sculpt: 0 smooth, as rubber; SKIN and HAIR, smooth too; 1 a plain weave; 2 knitted ribs
 * round the part's own upright, 2.3 the same on a wide band, as a hem; 3 a twill's diagonal). It fades out as the threads get smaller than
 * a few pixels, so at play distance nothing shimmers. (The idea of relief made in the shader and
 * faded by its size on screen is from the film at github.com/ChetasLua/crimson-loong; the code is ours.)
 */
function cloth(m) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.vertexShader = 'attribute float aKind;\nvarying float vKind;\nvarying vec3 vObjP;\nvarying vec3 vObjN;\n' + inject(sh.vertexShader, '#include <begin_vertex>', '  vKind = aKind; vObjP = position; vObjN = normal;');
    sh.fragmentShader = 'varying float vKind;\nvarying vec3 vObjP;\nvarying vec3 vObjN;\n#define KID_KIND min(vKind, uKind)\n' + inject(sh.fragmentShader, '#include <normal_fragment_maps>', `
  if (vKind > 0.5) {
    vec3 kp = vObjP, kw = pow(abs(normalize(vObjN)), vec3(4.0)); kw /= kw.x + kw.y + kw.z;
    float kpx = length(fwidth(kp)), kh, kcyc, kamp;
    if (vKind > 2.5) { float F = 900.0; kh = kw.z * sin((kp.x + kp.y) * F) + kw.x * sin((kp.z + kp.y) * F) + kw.y * sin((kp.x + kp.z) * F); kcyc = kpx * F / 6.283; kamp = 0.0003; }
    else if (vKind > 1.5) { float a = atan(kp.x, kp.z) * (vKind > 2.2 ? 90.0 : 30.0); kh = sin(a); kcyc = fwidth(a) / 6.283; kamp = 0.0011; }
    else { float F = 800.0; kh = kw.z * sin(kp.x * F) * sin(kp.y * F) + kw.x * sin(kp.z * F) * sin(kp.y * F) + kw.y * sin(kp.x * F) * sin(kp.z * F); kcyc = kpx * F / 6.283; kamp = 0.00034; }
    float kfade = 1.0 - smoothstep(0.2, 0.44, kcyc);
    diffuseColor.rgb *= 1.0 + 0.07 * kh * kfade;
    kh *= kamp * kfade;${BUMP}
  }`);
  };
  m.extensions = { derivatives: true };
  m.customProgramCacheKey = () => 'kidcloth';
  return m;
}
/**
 * Hair that reads as strands: each lock is striped across its width into strands of slightly
 * different brown with a dark line between them (fading out when a strand is under a pixel), and
 * the sun draws a soft band of light across the strands, broken strand by strand, that slides over
 * the hair as the head turns (the highlight follows the strands' direction, not the surface's).
 */
function strands(m) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.vertexShader = 'attribute vec2 aHair;\nattribute vec3 aTan;\nvarying vec2 vHair;\nvarying float vLockPh;\nvarying vec3 vHairT;\n' + inject(sh.vertexShader, '#include <begin_vertex>', '  vHair = aHair; vLockPh = aLock.y; vHairT = (modelViewMatrix * vec4(aTan, 0.0)).xyz;');
    let f = 'varying vec2 vHair;\nvarying float vLockPh;\nvarying vec3 vHairT;\n' + inject(sh.fragmentShader, '#include <normal_fragment_maps>', `
  float hs = vHair.x * 170.0 + vLockPh * 53.0, hr = fract(sin(floor(hs) * 12.9898) * 43758.5453);
  float hfade = 1.0 - smoothstep(0.2, 0.45, fwidth(hs));
  diffuseColor.rgb *= 1.0 + hfade * ((hr - 0.5) * 0.09 - 0.05 * smoothstep(0.7, 1.0, abs(fract(hs) - 0.5) * 2.0));
  if (!gl_FrontFacing) diffuseColor.rgb *= 0.35; // the inside of a lock, seen past its edge: in the shade of the hair`);
    f = inject(f, 'gl_FragColor = vec4( outgoingLight, diffuseColor.a );', `
  #if NUM_DIR_LIGHTS > 0
  {
    vec3 hL = directionalLights[0].direction, hV = normalize(vViewPosition), hH = normalize(hL + hV);
    vec3 hT = normalize(normalize(vHairT) + normal * ((hr - 0.5) * 0.3 * hfade - 0.1));
    float hth = dot(hT, hH), hsp = pow(max(0.0, 1.0 - hth * hth), 36.0) * smoothstep(-0.2, 0.4, dot(normal, hL)) * kFar;
    outgoingLight += directionalLights[0].color * (diffuseColor.rgb * 1.7 + vec3(0.06, 0.035, 0.022)) * hsp * 0.34;
  }
  #endif
  gl_FragColor = vec4( outgoingLight, diffuseColor.a );`, true);
    sh.fragmentShader = f;
  };
  m.extensions = { derivatives: true };
  m.customProgramCacheKey = () => 'kidstrands';
  return m;
}
const painted = (extra, kind) => cloth(soft(new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.92, metalness: 0 }, extra || {})), kind));
/**
 * Trousers that give at the hips: the points of their seat say how much of each thigh's turn they take (`aLegs`: the left's, the right's;
 * none at the belt, all of it at the lower edge, half of each over the crotch), so that seat and thighs stay one skin in any step. (Rigid,
 * the seat stood out behind a leg that swung forward, like shorts worn over the trousers.) `legs`: the hip joints; their matrices are read as they stand.
 */
function hipped(m, legs, key) {
  const prev = m.onBeforeCompile, h = (sd) => 'vec3(' + (sd * HIPX).toFixed(4) + ', ' + HIP.toFixed(4) + ', 0.0)';
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.uniforms.uLegs = { value: legs.map((l) => l.matrix) };
    sh.vertexShader = 'attribute vec2 aLegs;\nuniform mat4 uLegs[2];\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  objectNormal = normalize(objectNormal * (1.0 - aLegs.x - aLegs.y) + mat3(uLegs[0]) * objectNormal * aLegs.x + mat3(uLegs[1]) * objectNormal * aLegs.y);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed = transformed * (1.0 - aLegs.x - aLegs.y) + (uLegs[0] * vec4(transformed - ' + h(-1) + ', 1.0)).xyz * aLegs.x + (uLegs[1] * vec4(transformed - ' + h(1) + ', 1.0)).xyz * aLegs.y;');
  };
  m.customProgramCacheKey = () => key;
  return m;
}
/** Which kind of surface a colour is (see cloth), for layers that do not say: filled in by makeKid from the figure's colours. */
const KIND = new Map();
const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
let DETAIL = 1; // how finely the figure being built is sculpted (its spec's `detail`; the skipper, seen far off on his boat, is coarser)
/** A sculpture's shape, its layers told apart as cloth, ribs or skin (see KIND). */
function shape(layers, box, n, k = 0.02, o = {}) {
  const L = layers.map((l) => Object.assign({}, l, { kind: o.plain ? SKIN : l.kind !== undefined ? l.kind : typeof l.color === 'string' && KIND.has(l.color) ? KIND.get(l.color) : 1 }));
  return sculpt(L, box, Math.max(12, Math.round(n * DETAIL)), k, Object.assign({}, o, { ao: o.ao === undefined ? 0.32 : o.ao }));
}
let CLOTH = null; // (one for all the figures: what tells their pieces apart is in the corners. One each, and of thirty-five pieces by the lake every one had the card's settings made anew)
function laid(parent, geo, mat = CLOTH || (CLOTH = painted())) { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; }
const part = (parent, layers, box, n, k, o) => laid(parent, shape(layers, box, n, k, o));

// ───────────── cloth ─────────────
/** 0 at `a` and before it .. 1 at `b` and past it. */
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** A trouser leg from the hip down, seen from the front: [height, half-width, half-depth, how far out from the hip]. One table for the thigh and
 *  the shin. It puffs out over the turned-up cuff and is drawn in to it. */
const LEGS = {
  slim: [[0.07, 0.074, 0.094, -0.002], [0, 0.083, 0.102, 0], [-0.1, 0.088, 0.101, 0.003], [-0.19, 0.0915, 0.1, 0.014], [-0.25, 0.0945, 0.104, 0.027], [-THIGH, 0.0975, 0.108, KNEEX], [-0.33, 0.099, 0.11, KNEEX], [-0.352, 0.093, 0.103, KNEEX], [-0.372, 0.082, 0.09, KNEEX]],
  wide: [[0.07, 0.074, 0.094, -0.002], [0, 0.085, 0.102, 0.001], [-0.1, 0.0905, 0.103, 0.0085], [-0.19, 0.096, 0.105, 0.021], [-0.25, 0.1005, 0.108, 0.0305], [-THIGH, 0.1045, 0.111, KNEEX], [-0.34, 0.108, 0.1135, KNEEX], [-0.38, 0.1105, 0.1155, KNEEX], [-0.41, 0.109, 0.114, KNEEX]],
};
/**
 * The upper body, his and hers, on the one skeleton (the sheets' outlines, from the front). His is broad at the shoulder and the chest. Hers is a bell:
 * narrow, sloping shoulders, and the hoodie and its sleeves wider all the way down, the sleeves fullest where they hang over the cuff.
 *   trunk: [height over the hip, half-width, half-depth]; yoke: the shoulder's line, from beside the neck to the joint, and how thick;
 *   sleeve: [height, half-width, half-depth, how far out from the joint], joint: the round of the shoulder in it; hood: its width.
 */
const TOPS = {
  broad: {
    trunk: [[0.5, 0.045, 0.05], [0.45, 0.066, 0.068], [0.4, 0.096, 0.087], [0.34, 0.124, 0.105], [0.27, 0.142, 0.117], [0.19, 0.156, 0.126], [0.125, 0.165, 0.132], [0.09, 0.161, 0.128], [0.055, 0.15, 0.118]],
    yoke: [[0.045, 0.43, -0.004], [0.122, 0.39, -0.002], 0.054, 0.052],
    sleeve: [[0.025, 0.056, 0.058], [-0.03, 0.0665, 0.069], [-0.09, 0.0695, 0.075], [-UPPER, 0.0745, 0.081], [-0.215, 0.079, 0.086], [-0.25, 0.0815, 0.088], [-0.278, 0.077, 0.083], [-0.298, 0.06, 0.064]], joint: [0, 0.066], hood: 1,
  },
  bell: {
    trunk: [[0.5, 0.044, 0.05], [0.45, 0.06, 0.066], [0.4, 0.085, 0.084], [0.34, 0.111, 0.102], [0.27, 0.135, 0.117], [0.19, 0.158, 0.129], [0.125, 0.172, 0.136], [0.09, 0.169, 0.132], [0.055, 0.156, 0.121]],
    yoke: [[0.04, 0.428, -0.004], [0.106, 0.38, -0.002], 0.052, 0.046],
    sleeve: [[0.02, 0.046, 0.053, -0.014], [-0.03, 0.058, 0.066, -0.01], [-0.09, 0.0675, 0.076, -0.003], [-UPPER, 0.078, 0.086], [-0.215, 0.0865, 0.0945], [-0.254, 0.0915, 0.099], [-0.284, 0.086, 0.093], [-0.303, 0.062, 0.067]], joint: [-0.012, 0.056], hood: 0.9,
  },
};
/** Folds drawn one by one, each a furrow with the cloth swelling on its lower side: [height, where round the limb it is deepest, how far round
 *  it runs (radians), how steeply it slants, depth, width]. Angles: 0 the front, + outward. */
const creases = (list) => (a, y) => {
  let d = 0;
  for (const [y0, a0, w, slant, deep, h] of list) {
    let t = a - a0; t -= TAU * Math.round(t / TAU); if (Math.abs(t) >= w) continue;
    const c = Math.cos((t / w) * Math.PI / 2), u = (y - y0 - slant * t) / h; if (Math.abs(u) > 3.4) continue;
    d += deep * c * c * (0.55 * Math.exp(-(u + 1.7) * (u + 1.7)) - Math.exp(-u * u));
  }
  return d;
};
/** Where cloth is drawn into a band it dents: `at` the angles, `w` half as wide, `deep` at `y1` by the band, gone by `y0`. */
const dents = (at, w, deep, y0, y1) => (a, y) => {
  const t = ease(y0, y1, y); if (!t) return 0;
  let d = 0; for (const a0 of at) { let q = a - a0; q -= TAU * Math.round(q / TAU); q /= w * (0.45 + 0.55 * t); if (Math.abs(q) < 1) { const c = 1 - q * q; d += c * c; } }
  return deep * t * (0.3 - d);
};
const both2 = (f, g, k) => (a, y) => k * (f(a, y) + g(a, y));
/** The trousers': dents over the cuff, a long crease from the outside of the knee to the shin, one behind the knee, one down from the crotch. */
const legFolds = (k) => both2(dents([0.15, 1.35, 2.5, 3.7, 4.95], 0.5, 0.0085, -0.285, -0.352), creases([[-0.262, 0.75, 1.5, 0.034, 0.0065, 0.017], [-0.275, 3.3, 1.2, -0.02, 0.006, 0.016], [-0.075, -0.75, 1.0, -0.04, 0.005, 0.02], [-0.2, -1.9, 0.9, 0.03, 0.0045, 0.018]]), k);
/** Her wide jeans': denim is stiffer and falls straight into its turn-up, so no gather: a crease behind the knee, one from the crotch, two long drapes down the shin. */
const wideFolds = creases([[-0.275, 3.3, 1.1, -0.02, 0.0045, 0.018], [-0.075, -0.75, 1.0, -0.04, 0.004, 0.02], [-0.33, 0.9, 1.0, 0.07, 0.0045, 0.018], [-0.345, -1.5, 0.9, -0.06, 0.004, 0.018]]);
/** A sleeve's: dents over the cuff, two creases inside the elbow, one slanting down the outside. */
const sleeveFolds = both2(dents([0.4, 1.7, 2.9, 4.2, 5.4], 0.5, 0.0075, -UPPER - 0.035, -UPPER - 0.112), creases([[-0.15, 0.1, 1.5, 0.012, 0.0055, 0.014], [-0.2, -0.2, 1.4, -0.016, 0.0055, 0.014], [-0.09, 2.2, 1.2, -0.03, 0.004, 0.018]]), 1);
/** The jacket's and the hoodie's: dents over the hem, a long drape from under each arm (the same on both sides). */
const bodyFolds = (() => { const g = both2(dents([0.55, 1.25, 2.1, 2.75], 0.33, 0.0065, 0.19, 0.095), creases([[0.24, 1.1, 0.8, 0.07, 0.006, 0.02], [0.16, 1.9, 0.9, -0.03, 0.005, 0.018], [0.3, 2.5, 0.7, -0.05, 0.005, 0.02]]), 1); return (a, y) => (y < 0.07 ? 0 : g(Math.abs(a), y) * ease(0.07, 0.1, y)); })();
/** The round end of a limb at its joint, in the same cloth with the same folds: two parts that end so share one skin at rest and turn in each other when bent. `end`: which way
 *  the limb ends, -1 down, 1 up; the folds die out toward the end (on a bent knee they came out as a star). */
const knob = (cx, cy, rx, rz, folds, end) => { const e = ellipsoid(cx, cy, 0, rx, rz, rz); return (x, y, z) => { const d = e(x, y, z), t = ease(cy + 0.045 * end, cy + 0.01 * end, y); return !t || d > 0.03 || d < -0.03 ? d : d - t * folds(Math.atan2(x - cx, z), y); }; };

/**
 * The head's skin: oval (the owner asked for the oval back after the round, full-cheeked head made
 * from the character sheets). An oval cranium, as tall as it is wide; below it a lower face narrower
 * than the cranium, longer, set a little forward, that tapers smoothly to a small soft chin, so the
 * face is widest just below the eyes and narrows to the chin (no cheeks bulging out at the sides, no
 * wide jaw); a fairly flat front for the eyes to sit on; ears at the eyes' height.
 * From the side (the sheets' side views, measured; it was one smooth curve from brow to chin): a straight forehead, a dip between the
 * eyes, a small round nose turned up a little (`n` its size), the lips under it, and a chin nearly under the brow with a flat jaw behind
 * it. The eyes lie in shallow sockets, deepest beside the nose, so from the side they stand behind the line of the face. `plain`: without
 * any of that, for the light (see makeKid).
 */
const EAR = [0.312, 0.19, 0.018]; // the middle of the ear's hollow
const headField = (n = 1, plain = false) => {
  const egg = blend(0.075,
    ellipsoid(0, 0.29, -0.012, 0.268, 0.268, 0.266),                // the cranium: an oval, as tall as it is wide
    ellipsoid(0, 0.158, 0.05, 0.2, 0.165, 0.2),                      // the lower face: narrower, longer, set forward
    ellipsoid(0, 0.05, 0.12, 0.078, 0.06, 0.092));                   // a small, soft chin, a little lower
  const set = (x, y, z) => { // the sockets: flat behind an eye's whole height, dying out below it on the cheek; between them a gentler dip
    const d = egg(x, y, z); if (z < 0 || y < 0.05 || y > 0.36) return d;
    const ax = Math.abs(x), h = (y - 0.205) / 0.055, side = smoothstep(0.015, 0.07, ax);
    return d + smoothstep(0, 0.1, z) * (0.0125 * Math.exp(-h * h) * (1 - side) + 0.019 * smoothstep(0.06, 0.17, y) * (1 - smoothstep(0.25, 0.34, y)) * side * (1 - smoothstep(0.075, 0.205, ax)));
  };
  return blend(0.018, plain ? egg : blend(0.025 / (n * n), blend(0.05, set,
    ellipsoid(0, 0.117, 0.214, 0.05, 0.036, 0.05)),                  // the lips' mound
    ellipsoid(0, 0.152, 0.262, 0.0195 * n, 0.016 * n, 0.023 * n)),    // the nose
    mirror(carve(ellipsoid(0.268, 0.19, -0.012, 0.036, 0.06, 0.05), ellipsoid(...EAR, 0.03, 0.038, 0.03), 0.012))); // ears, round and showing, at the eyes' height, each with its hollow
};
/** How long an edge of the head's mesh may be: short on the nose, longer away from it, and short in the ears' hollows (see sculpt). */
const headSize = (x, y, z) => { const ax = Math.abs(x); return Math.min(0.0045 + 0.2 * Math.max(0, Math.hypot(x, y - 0.15, z - 0.265) - 0.022), 0.0065 + 0.3 * Math.max(0, Math.hypot(ax - 0.298, y - 0.19, z) - 0.03)); };

// Hair is drawn the way the reference draws it: big flat locks shaped like leaves (wide in the
// middle, pointed at the tip), layered over one another and radiating from the crown. Each lock is
// its own strip of mesh following a curve over the head, arched across its width, lighter along
// its middle. A smooth cap underneath closes any gaps.
const HC = [0, 0.285, -0.014], HR = [0.304, 0.298, 0.296]; // a size up from the (oval) skull: the hair has volume
/** A point on the hair's surface at azimuth az (0 = front, + = the figure's left), elevation el, pushed out by k. */
const onHead = (az, el, k = 1) => { const ce = Math.cos(el); return new THREE.Vector3(HC[0] + Math.sin(az) * ce * HR[0] * k, HC[1] + Math.sin(el) * HR[1] * k, HC[2] + Math.cos(az) * ce * HR[2] * k); };
/** The same from a direction `d` (a unit vector in the head's own proportions). */
const offHead = (d, k = 1) => new THREE.Vector3(HC[0] + d.x * HR[0] * k, HC[1] + d.y * HR[1] * k, HC[2] + d.z * HR[2] * k);
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const MAXL = 72; // how many locks of one head can swing on their own (a shader's list of offsets is this long)
class Locks {
  constructor(color, free = []) { this.p = []; this.c = []; this.i = []; this.few = []; this.k = []; this.h = []; this.t = []; this.d = []; this.n = 0; this.base = new THREE.Color(color); this.free = free; } // (`free`: the locks with a loose end, shared by a head's meshes: see the kid's `sway`)
  /**
   * One lock through control points `pts` (smoothed), `W` wide at its broadest, arched `thick` high.
   * `centre` is what "outward" is measured from. `shape` is 'leaf' (pointed tip) or 'band' (even width).
   */
  add(pts, W, thick, o = {}) {
    const curve = new THREE.CatmullRomCurve3(pts), seg = o.seg || 16, ridges = o.ridges !== undefined ? o.ridges : (o.strands || 0) * 2, groove = o.groove === undefined ? 0.16 : o.groove, nu = ridges ? Math.max(16, ridges * 5) : o.edge ? 12 : 6, halo = o.halo === false ? 0 : o.halo === undefined ? 1 : o.halo, centre = o.centre || new THREE.Vector3(HC[0], HC[1], HC[2]);
    const P = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), S = new THREE.Vector3(), V = new THREE.Vector3();
    // a flame (the owner asked what makes one, then for it): a width with a belly, w = t^a (1-t)^b, widest at a/(a+b) (a under 1: a round
    // base; b over 1: a long sharp point); and two different edges (`skew`: the whole width shifted to one side of the spine, so on a
    // curving spine the outside of the curve bulges and the inside goes hollow)
    const fa = o.fa || 0.45, fb = o.fb || 1.25, fpk = Math.pow(fa / (fa + fb), fa) * Math.pow(fb / (fa + fb), fb), flame = o.shape === 'flame', skew = o.skew || 0;
    const sides = o.shape === 'tress' ? 1 : 2, tone = o.tone || 1, base = this.p.length / 3, col = new THREE.Color(), tp = o.taper || 0.45; // (a tress lies on the head: only its top is made)
    // a tress or a band ends round, not cut square (a tress at its start, the hairline; its other end is under the bun)
    const cap = (t) => Math.sqrt(1 - (1 - Math.min(1, t / (o.end || 0.16))) ** 2), ends = o.shape === 'tress' ? cap : o.shape === 'band' ? (t) => Math.min(cap(t), cap(1 - t)) : () => 1;
    const len = o.still ? 0 : curve.getLength(), phase = (this.n++ * 0.6180339) % 1; // for the sway: see swaying()
    // a lock with a loose end is its own weight on a spring (its number goes to every vertex; 0: none)
    const id = o.free && !o.still && this.free.length < MAXL - 1 ? this.free.push({ tip: pts[pts.length - 1].clone(), len, thick }) : 0;
    for (let side = 0; side < sides; side++) for (let i = 0; i <= seg; i++) {
      const t = i / seg; curve.getPoint(t, P); curve.getTangent(t, T);
      N.subVectors(P, centre).normalize(); S.crossVectors(T, N).normalize(); N.crossVectors(S, T).normalize();
      const w = W * (flame ? Math.pow(t, fa) * Math.pow(1 - t, fb) / fpk : o.shape === 'spike' ? (t < tp ? 0.75 + 0.25 * (t / tp) : Math.pow(Math.max(0, 1 - (t - tp) / (1 - tp)), 1.15)) : o.shape === 'tress' ? Math.min(1, (o.w0 === undefined ? 0.45 : o.w0) + t * 3.2) * (1 - 0.62 * t * t) : o.shape === 'band' ? 1 - 0.45 * t : (t < tp ? 0.5 + 0.5 * Math.sin((t / tp) * Math.PI / 2) : Math.pow(Math.max(0, 1 - (t - tp) / (1 - tp)), 0.8))) * ends(t) + (o.shape === 'spike' ? 0.0002 : 0.0015);
      for (let j = 0; j <= nu; j++) {
        const u = (j / nu) * 2 - 1, crest = ridges ? Math.cos(u * Math.PI * ridges) : 0; // +1 on a strand's crest, -1 in the groove between two
        const arch = (1 - u * u) * thick * (o.shape === 'spike' || flame ? Math.min(1, w / W) : 0.4 + 0.6 * Math.min(1, w / W)) * (1 + groove * crest * (1 - u * u));
        V.copy(P).addScaledVector(S, (u + skew) * w / 2).addScaledVector(N, side === 0 ? arch : -arch * (o.solid ? 1 : 0.3)); // (solid: as full underneath as on top, for a lock seen from every side)
        this.p.push(V.x, V.y, V.z);
        this.k.push(o.still ? 0 : t, phase, len); this.d.push(id);
        this.h.push(u * w / 2, u); this.t.push(T.x, T.y, T.z); // (for the strands and their shine: see strands)
        // darker at the root and along the edges, a lighter streak down the middle, a soft tip
        // (fine grooves between strands: the crests lighter, the grooves darker; the tips a little sunlit)
        let k = tone * (0.74 + 0.3 * Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.6)) * (0.86 + 0.2 * (1 - u * u)) * (1 - (o.edge || 0) * smoothstep(0.66, 1, Math.abs(u))) * (1 + (0.1 + 0.3 * groove) * crest) * (1 + 0.1 * smoothstep(0.65, 1, t));
        // the halo (as anime hair, and the VRoid characters', is drawn): a band of light across the crown, its edges broken into points
        if (side === 0 && halo > 0) { const dx = V.x - HC[0], dy = V.y - HC[1], dz = V.z - HC[2], ny = dy / Math.hypot(dx, dy, dz) + 0.035 * Math.sin(Math.atan2(dx, dz) * 15); k *= 1 + halo * (0.42 * smoothstep(0.42, 0.5, ny) * (1 - smoothstep(0.66, 0.74, ny)) + 0.18 * smoothstep(0.69, 0.71, ny) * (1 - smoothstep(0.71, 0.74, ny))); }
        col.copy(this.base).multiplyScalar(side === 0 || o.solid ? k : k * (o.shape === 'spike' || flame ? 0.6 : 0.7)); // (a spike's underside shows when it curves: not so dark)
        this.c.push(col.r, col.g, col.b);
      }
    }
    const row = nu + 1;
    for (let side = 0; side < sides; side++) for (let i = 0; i < seg; i++) for (let j = 0; j < nu; j++) {
      const a = base + side * (seg + 1) * row + i * row + j, b = a + row;
      if (side === 0) this.i.push(a, a + 1, b, b, a + 1, b + 1); else this.i.push(a, b, a + 1, b, b + 1, a + 1);
    }
    // the same lock with a sixth of the triangles, for its shadow and from far off (see twoForms): every second row, three or four across
    const down = Array.from({ length: Math.ceil(seg / 2) + 1 }, (_, i) => Math.min(seg, i * 2)), n4 = nu % 4 ? 3 : 4, across = Array.from({ length: n4 + 1 }, (_, j) => Math.round((j * nu) / n4));
    for (let side = 0; side < sides; side++) for (let i = 1; i < down.length; i++) for (let j = 1; j <= n4; j++) {
      const at = (r, c) => base + side * (seg + 1) * row + r * row + c, a = at(down[i - 1], across[j - 1]), a1 = at(down[i - 1], across[j]), b = at(down[i], across[j - 1]), b1 = at(down[i], across[j]);
      if (side === 0) this.few.push(a, a1, b, b, a1, b1); else this.few.push(a, b, a1, b, b1, a1);
    }
  }
  /** A lock lying over the head from elevation e0 down to e1 at azimuth az, sweeping sideways and flicking out at the tip. */
  over(az, e0, e1, W, o = {}) {
    const pts = [], n = 6, sweep = o.sweep || 0, lift = o.lift || 0.02, flick = o.flick || 0, up = o.up || 0;
    for (let i = 0; i <= n; i++) {
      const t = i / n, f = Math.max(0, (t - 0.62) / 0.38) ** 2;
      const q = onHead(az + sweep * Math.pow(t, 1.4), e0 + (e1 - e0) * t, 1.015 + (o.layer || 0) + lift * t + flick * f);
      q.y += up * f;
      pts.push(q);
    }
    this.add(pts, W, o.thick || 0.03, Object.assign({ free: true }, o));
  }
  /**
   * A chunky, curving clump (the owner's sheets; the owner asked for curves in the spikes): from
   * elevation e0 down to e1 at azimuth az, standing off the head along its middle (`vol`), bending
   * in a soft S (`wave`), sweeping sideways (`sweep`), its tip hooking sideways (`curl`) and out
   * and up (`flick`, `up`).
   */
  clump(az, e0, e1, W, o = {}) {
    const fl = o.shape === 'flame', pts = [], n = 8, vol = o.vol === undefined ? 0.07 : o.vol, ease = o.ease || 1, curl = (o.curl || 0) * (fl ? 1.7 : 1), wave = fl ? 0 : o.wave || 0, flick = o.flick || 0, up = o.up || 0, sweep = o.sweep || 0, spiral = fl ? 0 : o.spiral || 0; // (a flame's spine curves all the way, tightening toward the tip: no S, no curl added at the end)
    for (let i = 0; i <= n; i++) {
      const t = i / n, f = fl ? t * t : Math.max(0, (t - 0.58) / 0.42) ** 2;
      const q = onHead(az + sweep * Math.pow(t, ease) + wave * Math.sin(t * Math.PI * 1.6) + curl * f, e0 + (e1 - e0) * t, 1.01 + (o.layer || 0) + vol * (fl ? Math.sin(Math.PI / 2 * Math.min(1, t / 0.6)) : Math.sin(Math.PI * Math.pow(t, 0.75))) + flick * f); // (a flame rises off the head once and holds: rising, sinking back and flicking out again made a wave)
      q.y += up * f;
      pts.push(q);
    }
    if (spiral) {
      // a curl: the tip carries on round an arc of `spiral` radians, turning outward from the head, or (as `tilt`
      // nears a quarter turn either way) sideways within the clump's own surface, which makes the pointed, comma-shaped
      // tip the sheets draw; turning outward a wide clump rolls up like a scroll. The arc draws in as it goes.
      const P0 = pts[n], T0 = P0.clone().sub(pts[n - 1]).normalize(), N0 = P0.clone().sub(new THREE.Vector3(HC[0], HC[1], HC[2])).normalize();
      const S0 = new THREE.Vector3().crossVectors(T0, N0).normalize(), tilt = o.tilt === undefined ? 0.5 : o.tilt;
      const D = N0.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(S0, Math.sin(tilt));
      D.addScaledVector(T0, -D.dot(T0)).normalize();
      const rc = o.rc || 0.045, m = 7;
      for (let j = 1; j <= m; j++) { const a = (spiral * j) / m, rr = rc * (1 - (0.4 * j) / m); pts.push(P0.clone().addScaledVector(T0, rr * Math.sin(a)).addScaledVector(D, rr * (1 - Math.cos(a)))); }
    }
    this.add(pts, W, o.thick || 0.06, Object.assign({ seg: spiral ? 30 : 20, free: true, skew: fl ? 0.35 * Math.sign(curl || sweep || 1) : 0 }, o));
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aLock', new THREE.Float32BufferAttribute(this.k, 3));
    g.setAttribute('aLockId', new THREE.Float32BufferAttribute(this.d, 1));
    g.setAttribute('aHair', new THREE.Float32BufferAttribute(this.h, 2));
    g.setAttribute('aTan', new THREE.Float32BufferAttribute(this.t, 3));
    g.setIndex(this.i); g.computeVertexNormals(); g.computeBoundingSphere(); g.userData.few = this.few;
    return g;
  }
}
/**
 * Hair that moves: every lock bends from its root, the tip moving most and long locks more than
 * short ones. `u.uSway` is how far the hair is lagging behind the head (in the head's own frame,
 * from a spring: see the kid's `sway`), and a light flutter runs through the tips with the wind.
 */
function swaying(mat, u) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'attribute vec3 aLock;\nattribute float aLockId;\nuniform vec3 uSway;\nuniform vec3 uLockOff[' + MAXL + '];\nuniform float uHairT;\nuniform float uHairWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        float hk = aLock.x * aLock.x * (0.45 + aLock.z * 2.4);                  // 0 at the root; more at the tip, more on a long lock
        int li = int(aLockId + 0.5);
        if (li > 0) transformed += uLockOff[li] * (aLock.x * aLock.x); else transformed += uSway * hk; // (a free lock: its own tip's offset, from the root out)
        float fl = 0.25 + uHairWind;
        transformed.x += sin(uHairT * 2.3 + aLock.y * 6.283) * 0.011 * hk * fl;
        transformed.z += cos(uHairT * 1.7 + aLock.y * 9.1) * 0.008 * hk * fl;
        transformed.y += sin(uHairT * 3.1 + aLock.y * 4.7) * 0.004 * hk * fl;
      }`);
  };
  mat.customProgramCacheKey = () => 'kidhair';
  return mat;
}

/**
 * The hairline: over the brow in front (`y0` its height above the ears); behind the ears it drops to the nape, so the back of the
 * head is hair down to the collar (it ran on up there, and from behind a bare round head showed on its neck).
 */
const hairline = (y0) => (x, z) => { const y = y0 - 0.1 * Math.abs(x); return z > 0 ? y + 0.7 * z : y - (y - 0.035) * smoothstep(0.05, 0.19, -z); };
/** How close the hair lies at height y (a share of HR): closer at the nape, so the ears stand clear of it. */
const snug = (y) => 0.92 + 0.08 * smoothstep(0.08, 0.33, y);
/** The smooth cap under the locks: over the scalp, cut along the hairline. */
const capField = (line) => {
  const crown = ellipsoid(HC[0], HC[1], HC[2], HR[0], HR[1], HR[2]), nape = ellipsoid(HC[0], HC[1], HC[2], HR[0] * 0.92, HR[1] * 0.92, HR[2] * 0.92);
  return both((x, y, z) => { const t = smoothstep(0.08, 0.33, y); return crown(x, y, z) * t + nape(x, y, z) * (1 - t); },
    (x, y, z) => { const h = line(x, z) - y; if (h > 0.1 || h < -0.1) return h; const m = (line(x, z + 0.01) - line(x, z - 0.01)) / 0.02; return h / Math.sqrt(1 + m * m); }, 0.02); // (near the line, a true distance to it: it falls steeply behind the ears, and without this the edge there came out ragged)
};
/** The elevation at which a hairline runs, at azimuth az. */
const rimAt = (line, az) => { let lo = -1.2, hi = 1.2; for (let i = 0; i < 16; i++) { const e = (lo + hi) / 2, p = onHead(az, e, 0.95); if (p.y < line(p.x, p.z)) lo = e; else hi = e; } return hi; };

/**
 * The boy's hair, after the owner's sheet: a big fluffy mop of chunky clumps radiating from the
 * crown, every one curving (standing off the head, bending in a soft S, its tip hooking aside and
 * out); a fringe of clumps falling to the brows from a parting; curled tufts on top.
 */
function boyHair(L, r) {
  // Few, big, separate flames with edges (the owner's words, after the sheet and the model were described side
  // by side: the sheet draws a dozen or so large flame shapes, each with its own outline and its point clear of
  // the head). And in order (the owner: "randomly messed up"): everything turns the same way round one whorl on
  // the crown, as real hair does, in even rings laid like roof tiles, each ring's pieces over the gaps of the
  // ring below; nothing alternates left and right, nothing is placed by chance.
  const clump = (az, e0, e1, W, o) => L.clump(az, e0, e1, W * 0.86, Object.assign({}, o, { thick: (o.thick || 0.06) * 0.7 })); // (a little thinner: the owner asked)
  const v = () => 0.97 + 0.06 * r(), SW = -1, C3 = { ridges: 0, edge: 0.5, halo: 1.0, shape: 'flame' }; // (halo: the sheet's soft band of light across the top. SW: which way the whorl turns; the fringe sweeps the same way)
  // the back and sides: eight, evenly round, longest at the nape
  for (let i = 0; i < 8; i++) {
    const az = 1.25 + (i / 7) * (TAU - 2.5), back = 1 - Math.min(1, Math.abs(Math.PI - az) / 1.7);
    clump(az, 1.15, 0.08 - 0.36 * back, 0.38, { fa: 0.3, vol: 0.14 * (0.45 + 0.55 * back), curl: 0.07 * SW, flick: 0.08 + 0.26 * back, // (by the ears they fall, not stick out like a ring)
      layer: i % 2 ? 0.08 : 0.03, thick: 0.07, // (radiating from the crown, only the tips bending: bent hard sideways they read as scales)
      tone: v() * 0.9, ...C3 }); // (broad from near the root, to cover the head; not fewer and wider: a wide flat piece does not wrap the head)
  }
  // the nape: eight flames from under the back ones down to the collar, longest in the middle (five short ones left the back of the
  // head bare under them), drawing in as they fall: the ears show on both sides of them, as the sheet's back view has it
  for (let i = 0; i < 8; i++) {
    const m = Math.abs(i - 3.5);
    clump(Math.PI + (i - 3.5) * 0.2, 0.55, -1.02 + 0.09 * m, 0.22 - 0.02 * m, { fa: 0.75, vol: 0.04 - 0.012 * m, curl: 0.05 * SW, flick: 0.2 - 0.02 * m, layer: i % 2 ? 0.03 : 0.0, thick: 0.045, seg: 14, tone: v() * 0.95, ...C3 });
  }
  // a tuft in front of each ear
  [-1, 1].forEach((sd) => clump(sd * 0.98, 0.95, -0.02, 0.17, { vol: 0.06, curl: -sd * 0.14, flick: 0.06, layer: 0.04, thick: 0.045, tone: v() * 0.95, ...C3 }));
  // over them, over their gaps: six, standing off the head, their points out past the outline
  for (let i = 0; i < 6; i++) {
    const az = 1.0 + ((i + 0.5) / 6) * (TAU - 2.0), side = Math.min(1, Math.max(0, (Math.abs(Math.PI - az) - 1.3) / 0.5)); // (the ones nearest the face count as beside it) // (1 beside the face)
    clump(az, 1.45, 0.4, 0.42, { fa: 0.35, vol: 0.2 * (1 - 0.55 * side), curl: 0.09 * SW * (1 - side), // (closer to the head by the face: there it flared like a brim)
      flick: 0.3 * (1 - 0.85 * side) + 0.03, layer: i % 2 ? 0.17 : 0.12, thick: 0.08, tone: v(), ...C3 });
  }
  // on the crown: three cowlicks, evenly round the whorl, each a long one and a short one from nearly the same root, rising, bending
  // over the whorl's way and coming down to a point (one alone, standing straight up, its dark underside turned to you, read as a
  // black horn; so they are solid too, as full underneath as on top)
  [[0.3, 1.0], [2.3, 0.72], [4.2, 0.84]].forEach(([az, k]) => [[0, 1], [0.6, 0.66]].forEach(([da, s]) => { // (uneven: two the same size read as cat ears)
    const a = az + da * SW, q = k * s, foot = onHead(a, 1.28, 1.02), lean = new THREE.Vector3(0.6 * Math.sin(a) + 0.8 * SW * Math.cos(a), 0, 0.6 * Math.cos(a) - 0.8 * SW * Math.sin(a));
    const at = (x, y) => foot.clone().addScaledVector(lean, x * q).add(new THREE.Vector3(0, y * (0.35 + 0.65 * q), 0)); // (the short ones still clear the hair they stand in)
    L.add([foot, at(0.02, 0.1), at(0.07, 0.185), at(0.15, 0.2), at(0.22, 0.15)], 0.13 * (0.4 + 0.6 * q), 0.028, { ...C3, edge: 0.3, solid: true, centre: at(0.11, 0.03), skew: 0.3 * SW, seg: 14, free: true, tone: v() * 1.38 }); // (lighter than the rest: their undersides are seen, in the shade)
  }));
  // the fringe: from a parting over his left brow, three swept across the forehead to just above the brows, one the other way
  const part = 0.45;
  [[-0.9, 0.24, 0.2, -0.3, 0.07], [-0.52, 0.14, 0.21, -0.26, 0.1], [-0.14, 0.2, 0.2, -0.22, 0.07], [0.24, 0.3, 0.18, -0.18, 0.1], [0.88, 0.28, 0.2, 0.3, 0.08]].forEach(([az, e1, W, curl, layer]) => { // (five separate points hanging to the brows, the forehead showing between: one solid sweep before)
    const a0 = part + (az - part) * 0.55;
    clump(a0, 1.36, e1, W, { sweep: az - a0, vol: 0.11, curl: curl * 0.5, flick: 0.06, layer, thick: 0.065, tone: v() * 1.04, ...C3 });
  });
}

/** The skipper's hair: short, grey, combed back over the sides and the back (his hat covers the top). */
function oldHair(L, r) {
  const C3 = { ridges: 0, edge: 0.4, halo: 0.4, shape: 'flame' };
  for (let i = 0; i < 9; i++) {
    const az = 1.25 + (i / 8) * (TAU - 2.5), back = 1 - Math.min(1, Math.abs(Math.PI - az) / 1.7);
    L.clump(az, 0.95, 0.1 - 0.4 * back, 0.34, { fa: 0.3, vol: 0.04, curl: 0.05, flick: 0.05 + 0.05 * back, layer: i % 2 ? 0.03 : 0.01, thick: 0.035, tone: 0.95 + 0.1 * r(), ...C3 });
  }
  [-1, 1].forEach((sd) => L.clump(sd * 1.05, 0.75, 0.05, 0.16, { fa: 0.35, vol: 0.03, curl: sd * 0.05, flick: 0.04, layer: 0.03, thick: 0.03, tone: 1.02, ...C3 })); // above the ears
}

function girlHair(L, r, bunAt, line) {
  const v = () => 0.94 + 0.12 * r();
  // swept up and back: broad tresses, each going the shortest way over the head from its place on the hairline (`line`: at the collar at
  // the nape, up behind the ears, over them, up across the forehead) to the bun, overlapping like tiles, every other one over its
  // neighbours. They rise out of the scalp, so no end shows, and lie close to the head at first, fuller above. (Eleven wide ones going
  // straight up and then over stood off the head like a brim, their ends cut square.)
  const knot = new THREE.Vector3((bunAt.x - HC[0]) / HR[0], (bunAt.y - HC[1]) / HR[1], (bunAt.z - HC[2]) / HR[2]).normalize();
  const swept = (az, e0, lie) => {
    const a = new THREE.Vector3(Math.sin(az) * Math.cos(e0), Math.sin(e0), Math.cos(az) * Math.cos(e0)), w = a.angleTo(knot);
    return [0, 0.16, 0.36, 0.6, 0.84].map((t) => { const d = a.clone().multiplyScalar(Math.sin((1 - t) * w)).addScaledVector(knot, Math.sin(t * w)).divideScalar(Math.sin(w)); return offHead(d, snug(HC[1] + d.y * HR[1]) + lie(t)); }).concat([bunAt.clone().add(new THREE.Vector3(0, -0.02, 0))]);
  };
  const full = (t) => 0.07 * smoothstep(0.03, 0.45, t) * (1 - smoothstep(0.55, 0.9, t)); // (drawn in where it is tied)
  for (let i = 0; i < 22; i++) {
    const az = 0.75 + (i / 18) * (TAU - 1.5), over = i % 2 ? 0.014 : 0;
    L.add(swept(az, rimAt(line, az) + 0.03 + (r() - 0.5) * 0.05, (t) => (t ? 0.012 + over + full(t) : -0.04)), 0.23, 0.03, { shape: 'tress', w0: 0.3, end: 0.3, seg: 32, edge: 0, tone: 0.985 + 0.03 * (i % 2) }); // (close in tone: the sheet's is one smooth mass. Finely cut along: coarser, the line where two cross was ragged)
  }
  // thin strands running up the sweep over the tresses, so it reads as hair, not slabs
  for (let i = 0; i < 3; i++) {
    const az = 1.2 + (i / 2) * (TAU - 2.4) + (r() - 0.5) * 0.12;
    L.add(swept(az, rimAt(line, az) + 0.1, (t) => 0.04 + full(t) + 0.06 * smoothstep(0, 0.3, t)), 0.05 + 0.03 * r(), 0.012, { shape: 'band', tone: 1.04 }); // (three long lines, faint: the sheet's is a plain smooth mass)
  }
  // a loose hairline (the sheet's is not a neat band): short thin wisps from it falling onto the forehead between the curtains
  [[-0.34, 0.26, -0.14], [-0.12, 0.36, -0.08], [0.1, 0.32, 0.1], [0.3, 0.4, 0.14]].forEach(([az, e1, c]) => L.clump(az, 0.95, e1, 0.085, { vol: 0.025, curl: c, flick: 0.03, layer: 0.03, thick: 0.014, ridges: 0, edge: 0.4, halo: 0.3, shape: 'flame', tone: v() * 1.02 }));
  // baby hairs at the temples
  [-1, 1].forEach((sd) => [0, 1, 2].forEach((j) => L.over(sd * (0.98 + 0.07 * j), 0.62, 0.22 - 0.07 * j, 0.035, { sweep: sd * 0.05, lift: 0.012, flick: 0.02, layer: 0.008, thick: 0.008, tone: v() * 1.06 })));
  // the fringe and the locks beside the face (the owner: sharp and long, with a curve; and, compared with the
  // sheet part by part, thin: hers are wisps that leave the forehead and the ears showing, not a bob). Pointed
  // spikes, as the boy's are. Parted a little to one side and drawn aside like curtains: on each side a long
  // one down past the eye to the jaw and a shorter one over it, the forehead open between
  const part = 0.12, sign = Math.sign, S3 = { ridges: 0, edge: 0.5, halo: 0.3, shape: 'flame' };
  // (the long ones lie closer to the head as they fall: from the side they pass behind the eye, as in her sheet; standing off, they hid it)
  [[-1.15, -0.62, 0.115, -0.3, -0.14], [-0.62, 0.0, 0.105, -0.26, 0.06], [1.13, -0.58, 0.11, 0.3, -0.14], [0.6, 0.06, 0.1, 0.28, 0.06]].forEach(([az, e1, W, curl, flick]) => {
    const a0 = part + (az - part) * 0.3;
    L.clump(a0, 1.32, e1, W, { sweep: az - a0, ease: 0.45, vol: 0.08, wave: 0.06 * sign(curl), curl: curl * 0.5, flick, layer: 0.05, thick: 0.03, spiral: 1.3, rc: 0.06, tilt: 1.15 * sign(curl), tone: v() * 1.03, ...S3 });
  });
  // thin sharp locks in front of the ears, hanging past the jaw, their points curving forward
  [-1, 1].forEach((sd) => [[1.12, 0.07, -1.02, 0.3], [1.3, 0.055, -0.7, -0.26]].forEach(([az, W, e1, curl]) => L.clump(sd * az, 0.7, e1, W, { vol: 0.04, wave: 0.07 * sd, curl: sd * curl * 0.5, flick: 0.07, layer: 0.03, thick: 0.02, spiral: 1.4, rc: 0.06, tilt: -sd * sign(curl) * 1.15, tone: v(), ...S3 })));
  // short sharp wisps at the nape, hanging from the hairline, their points turning out
  [[-0.6, 0.07], [-0.16, 0.075], [0.16, 0.075], [0.6, 0.07]].forEach(([dd, W]) => L.clump(Math.PI + dd, rimAt(line, Math.PI + dd) + 0.2, -1.1 + 0.08 * r(), W, { sweep: dd * 0.15, vol: 0.03, curl: 0.2 * Math.sign(dd), flick: 0.17, layer: -0.09, thick: 0.018, tone: v() * 0.92, ...S3 })); // (parting in the middle: crossed there they made an X)
}
/** The bun: a few fat loops of hair folded over one another like petals. Built round the origin. (Coils only: loose strands out of it broke its surface as stubs, or stood off it like thorns when she ran.) */
function bunHair(L, r) {
  const c = new THREE.Vector3(0, 0.155, 0), R = 0.136;
  // fat locks wound round the ball from its base to its top, each a little off the last, so it reads as coiled hair
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * TAU + r() * 0.5, pts = [], dir = i % 3 === 0 ? -1 : 1, turn = 1.8 + 1.6 * r(), eA = -0.85 + 0.3 * r(), eB = 1.5 + 0.9 * r(); // (a messy knot: every coil its own turn, some wound the other way)
    for (let k = 0; k <= 6; k++) {
      const a = a0 + dir * (k / 6) * turn, e = eA + (k / 6) * eB, m = R * (1 + 0.16 * Math.sin(i * 2.4 + k)) * (k % 6 ? 1 : 0.72); // (not a neat ball; both ends sink into the knot)
      pts.push(new THREE.Vector3(c.x + Math.sin(a) * Math.cos(e) * m, c.y + Math.sin(e) * m * 0.86, c.z + Math.cos(a) * Math.cos(e) * m));
    }
    L.add(pts, 0.25, 0.06, { centre: c, shape: 'band', end: 0.4, still: true, halo: false, ridges: 0, edge: 0.5, // (a few fat loops, each with its edge)
      tone: 0.93 + 0.17 * r() });
  }
}

/** A colour as the shaders write it. */
const rgb = (hex) => { const c = new THREE.Color(hex); return 'vec3(' + [c.r, c.g, c.b].map((v) => v.toFixed(4)).join(', ') + ')'; };
/**
 * The face, drawn on the head's own skin straight from the front: brows, eyes, lashes, mouth. (They were thin pieces standing in front of
 * the face; it curves back from them, so from the side they hung in the air before it.) Every shape is worked out in the pixel from the
 * distance to its edge, so its edges are clean at any size. Lengths in the head's own frame. It lies on the skin after the smile has
 * stretched it: the cheeks rise under the eyes, the eyes stay where they are.
 */
const FACE = `
uniform vec4 uEye, uBrow, uFace;
uniform vec3 uIris, uHair;
uniform vec2 uGaze;
uniform float uMouth, uSmile;
varying vec3 vFaceP;
float kPart = -1.0; // which kind of surface the pixel is (see soft): skin; 0 an eye, teeth; -2 lashes and brows
/** How much of the pixel a shape covers, from the distance to its edge (negative inside). */
float ink(float d) { return clamp(0.5 - d / max(length(vec2(dFdx(d), dFdy(d))), 1e-5), 0.0, 1.0); }
void lay(inout vec3 c, vec3 col, float a, float kind) { c = mix(c, col, a); if (a > 0.5) kPart = kind; }
float oval(vec2 p, vec2 r) { float a = length(p / r); return a * (a - 1.0) / max(length(p / (r * r)), 1e-4); }
/** A stroke from a to b, thinning from ra to rb. */
float dash(vec2 p, vec2 a, vec2 b, float ra, float rb) { vec2 q = p - a, s = b - a; float h = clamp(dot(q, s) / dot(s, s), 0.0, 1.0); return length(q - s * h) - mix(ra, rb, h); }
/** A stroke w to each side of a circle of radius R, round its top, as far as the angle whose sine and cosine are sc; its ends round. */
float bow(vec2 p, float R, float w, vec2 sc) { p.x = abs(p.x); return (sc.y * p.x > sc.x * p.y ? length(p - sc * R) : abs(length(p) - R)) - w; }
void drawFace(inout vec3 c, inout vec3 shine, out float wet) {
  vec3 skin = c;
  float on = step(0.0, vFaceP.z), sd = vFaceP.x < 0.0 ? -1.0 : 1.0;
  // the eye: s from its middle, e the same but outward; b the ball (a surprised eye is taller), i what follows the gaze
  vec2 s = vec2(vFaceP.x - sd * 0.122, vFaceP.y - 0.215) / uFace.x, e = vec2(s.x * sd, s.y), b = vec2(e.x, e.y / uEye.y);
  vec2 i = vec2(s.x, b.y) - uGaze, o = vec2(i.x * sd, i.y);
  float u = (e.x - 0.0015) / 0.971, v = (e.y - uEye.x) / uEye.z + 0.075; // in the lash line's own frame, before it is flattened
  float open = on * step(1.5, uEye.w), shut = on * step(0.5, uEye.w);
  lay(c, skin * 0.72, ink(bow(vec2(u, -b.y / 1.34), 0.0575, 0.0027, vec2(0.7071))) * open, -1.0); // the lower lid: a faint line
  float lid = (v - 1.34 * sqrt(max(0.003136 - u * u, 0.0))) * uEye.z - 0.004, hi; // (how far above the lash line)
  wet = ink(max(oval(b - vec2(0.0025, 0.0), vec2(0.0515, 0.0745)), lid)) * open;
  {
    vec2 q = b / vec2(0.0544, 0.075); float r = length(q), a = atan(q.y, q.x), px = length(vec2(dFdx(r), dFdy(r))) * 6.4 / max(r, 0.3);
    vec3 col = mix(uIris, uIris * 1.7 + vec3(0.07, 0.035, 0.01), 0.55 - 0.55 * smoothstep(-0.85, 0.35, q.y));   // lighter low in the eye
    col *= 1.0 + 0.3 * (0.15 + 0.5 * sin(a * 40.0 + 1.5 * sin(a * 9.0)) * (1.0 - smoothstep(0.2, 0.45, px))) * smoothstep(0.3, 0.55, r) * (1.0 - smoothstep(0.78, 0.92, r)); // the fibres
    col *= 1.0 - 0.5 * smoothstep(0.8, 0.98, r);                                                               // the dark rim
    col = mix(col, ${rgb('#1f120c')}, ink(oval(o - vec2(0.003, 0.0155), vec2(0.0152, 0.0162))));                 // the pupil
    float g = oval(o - vec2(0.002, -0.034), vec2(0.0385, 0.03)), top = o.y + 0.0163, k = max(0.012 - abs(g - top), 0.0) / 0.012;
    col = mix(col, ${rgb('#9a6238')}, ink(max(g, top) + k * k * 0.003));                                        // the glow low in it
    lay(c, col, wet, 0.0);
    hi = max(ink(oval(i - vec2(0.0032 * sd - 0.0175, 0.034), vec2(0.0191, 0.0216))), ink(oval(i - vec2(0.0032 * sd + 0.0194, -0.032), vec2(0.0087, 0.0089)))) * ink(lid + 0.06 * (1.0 - uEye.z)) * open; // two highlights
  }
  // the lash line along the lid; hers has lashes flicking out at the outer corner
  vec2 l = vec2(u, v / 1.34);
  float hers = uFace.z * step(0.0, u), lash = bow(l, 0.056, 0.0098 - (0.0055 - 0.0035 * hers) * (1.0 - smoothstep(0.24, 0.75, l.y / max(length(l), 1e-4))), vec2(0.9703, 0.2419));
  if (hers > 0.5) lash = min(lash, min(dash(vec2(u, v), vec2(0.053, 0.0252), vec2(0.0705, 0.0395), 0.0075, 0.0035), dash(vec2(u, v), vec2(0.0555, 0.0125), vec2(0.0755, 0.0178), 0.007, 0.003)));
  lay(c, uHair, ink(lash) * shut, -2.0);
  lay(c, vec3(1.0), hi, 0.0); shine += 0.25 * hi;
  // shut and laughing: an upturned arc, pushed up by the cheeks
  lay(c, uHair, ink(bow(vec2(e.x / (0.971 + 0.1 * uSmile), e.y + 0.024 - 0.006 * uSmile), 0.044, 0.0065, vec2(0.951, 0.309))) * on * step(uEye.w, 0.5), -2.0);
  // the brow: thick at the nose's end, thinning to a soft point at the temple, gently arched
  vec2 w = vec2((abs(vFaceP.x) - 0.122) / 0.955, vFaceP.y - 0.309 - uBrow.x - max(sd, 0.0) * uBrow.w);
  w = vec2(uBrow.z * w.x + uBrow.y * w.y, uBrow.z * w.y - uBrow.y * w.x) / (uFace.y * vec2(1.0, uFace.y > 1.0 ? 1.2 : 1.0));
  float along = clamp(w.x, -0.036, 0.0395), t = (along + 0.043) / 0.086;
  lay(c, uHair * 0.8, ink(length(vec2(w.x - along, w.y + 0.008 - 0.012 * sin(3.1416 * (0.12 + 0.7 * t)))) - 0.0098 + 0.0052 * t) * on, -2.0);
  // the mouth: it widens with a smile and rides up with the chin
  vec2 m = vec2(vFaceP.x / (1.0 + 0.24 * uSmile), vFaceP.y - 0.104 - 0.0056 * uSmile);
  const vec3 lip = ${rgb('#9a5244')}, inside = ${rgb('#8a4038')}, tongue = ${rgb('#f0a09a')};
  if (uMouth < 0.5) lay(c, lip, ink(bow(vec2(m.x, 0.042 - m.y), 0.042, 0.0078 - 8.0 * m.x * m.x, vec2(0.565, 0.825))) * on, -1.0);  // a smile
  else if (uMouth < 1.5) { // a grin: a wide D, the upper teeth, the tongue
    float d = ink(max(oval(m - vec2(0.0, 0.016), vec2(0.04, 0.038)), m.y - 0.016)) * on;
    lay(c, mix(mix(inside, tongue, ink(oval(m + vec2(0.0, 0.0125), vec2(0.0225, 0.0125)))), ${rgb('#fff6ee')}, ink(oval(m - vec2(0.0, 0.0105), vec2(0.031, 0.0055)))), d, 0.0);
  }
  else if (uMouth < 2.5) lay(c, inside, ink(oval(m - vec2(0.0, 0.002), vec2(0.0171, 0.0219))) * on, 0.0);          // oh
  else if (uMouth < 3.5) lay(c, lip, ink(dash(m, vec2(0.0073, 0.0001), vec2(0.0207, 0.0039), 0.0045, 0.0045)) * on, -1.0); // hmm: small, to one side
  else if (uMouth < 4.5) lay(c, mix(inside, tongue, ink(oval(m + vec2(0.0, 0.02), vec2(0.0143, 0.0078)))), ink(oval(m + vec2(0.0, 0.004), vec2(0.025, 0.03))) * on, 0.0); // a gasp
  else if (uMouth < 5.5) lay(c, lip, ink(bow(m + vec2(0.0, 0.016), 0.022, 0.0062, vec2(0.565, 0.825))) * on, -1.0); // a pout
  else lay(c, lip, ink(bow(m + vec2(0.0, 0.036), 0.04, 0.0053, vec2(0.48, 0.877))) * on, -1.0);                    // a frown
}
`;
/**
 * The head's skin: it blushes (a soft flush on each cheek, fading from its middle with no edge, and three little slanted dashes, as much as
 * `u.uBlush` says), stretches with a smile (`u.uSmile`), and carries the face (see FACE). `u`: a face's numbers (see makeFace).
 */
function faced(u) {
  const mat = soft(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }), SKIN), prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    Object.assign(sh.uniforms, u);
    // the face stretches with a smile: the cheeks push out and up, the jaw widens, the chin rides up (the face a little shorter and wider)
    sh.vertexShader = 'varying vec3 vHeadP;\nvarying vec3 vFaceP;\nuniform float uSmile;\n' + inject(sh.vertexShader, '#include <begin_vertex>', `
  vHeadP = position;
  {
    float fr = smoothstep(-0.06, 0.08, position.z);
    vec2 cd = vec2((abs(position.x) - 0.13) / 0.085, (position.y - 0.125) / 0.075);
    float ck = exp(-dot(cd, cd)) * fr * uSmile;
    transformed += vec3(sign(position.x) * 0.55, 0.45, 0.5) * 0.026 * ck;
    transformed.x *= 1.0 + 0.07 * (1.0 - smoothstep(0.06, 0.3, position.y)) * fr * uSmile;
    transformed.y += max(0.0, 0.16 - position.y) * 0.1 * uSmile;
  }
  vFaceP = transformed;`);
    let f = inject(sh.fragmentShader, '#include <color_fragment>', `
  float kWet;
  {
    vec2 d = vec2((abs(vHeadP.x) - 0.152) / 0.062, (vHeadP.y - 0.132) / 0.04);
    float flush = exp(-dot(d, d)) * step(0.0, vHeadP.z) * uBlush;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.96, 0.52, 0.5), clamp(flush, 0.0, 1.0) * 0.55);
    // three little slanted dashes on each cheek
    vec2 q = vec2(abs(vHeadP.x) - 0.152, vHeadP.y - 0.132);
    float sd = (q.x + q.y * 0.45) / 0.017;
    float line = (1.0 - smoothstep(0.16, 0.3, abs(fract(sd + 0.5) - 0.5))) * step(abs(sd), 1.5) * (1.0 - smoothstep(0.011, 0.016, abs(q.y))) * step(0.0, vHeadP.z);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.42, 0.4), line * 0.45 * clamp(uBlush * 1.5, 0.0, 1.0));
    vec2 n = (vHeadP.xy - vec2(0.0, 0.152)) / (vec2(0.018, 0.015) * uFace.w);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.5, 0.44), 0.24 * exp(-dot(n, n)) * step(0.0, vHeadP.z)); // the nose's tip, a little pinker
    float ear = length((vec3(abs(vHeadP.x), vHeadP.yz) - vec3(${EAR.join(', ')})) / vec3(0.03, 0.038, 0.03));
    diffuseColor.rgb *= mix(vec3(0.9, 0.75, 0.69), vec3(1.0), smoothstep(1.02, 1.3, ear));                       // and the ears' hollows
  }
  drawFace(diffuseColor.rgb, totalEmissiveRadiance, kWet);`);
    f = inject(f, '#include <roughnessmap_fragment>', '  roughnessFactor = mix(roughnessFactor, 0.6, kWet);');
    sh.fragmentShader = 'uniform float uBlush;\nvarying vec3 vHeadP;' + FACE + '#define KID_KIND kPart\n' + f;
  };
  mat.extensions = { derivatives: true };
  mat.customProgramCacheKey = () => 'kidface';
  return mat;
}

/** Her backpack, a soft school bag: smaller than his and nearer her back, round at the top, piping round its edge, a pocket with a flap and two zip pulls, and her cat. */
function schoolBag(C) {
  const Z = -0.022, D = 0.06, arch = (x, y) => { y += 0.042; const r = y > 0 ? 0.105 : 0.045, qx = Math.abs(x) - 0.143 + r, qy = Math.abs(y) - 0.19 + r; return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r; };
  const bagF = once(both(arch, (x, y, z) => Math.abs(z - Z) - D - 0.014 * Math.exp(-(x * x + (y + 0.05) * (y + 0.05)) / 0.014), 0.05)), back = -frontOf((x, y, z) => bagF(x, y, -z), 0, 0.035), P = Z - D - 0.012;
  const edge = [[-0.114, -0.2], [-0.115, -0.09], [-0.114, 0.02], [-0.09, 0.083], [-0.045, 0.114], [0, 0.121]], piping = edge.concat(edge.slice(0, -1).reverse().map(([x, y]) => [-x, y])).map(([x, y]) => [x, y, P + 0.004]);
  return join([shape([
    { f: bagF, color: C.pack },
    { f: rbox(0, -0.128, P, 0.096, 0.068, 0.024, 0.024), color: shade(C.pack, 0.94) }, { f: rbox(0, -0.078, P - 0.004, 0.1, 0.028, 0.026, 0.018), color: C.packTrim }, // the pocket and its flap
    { f: union(...[-0.056, 0.056].map((x) => capsule([x, -0.103, P - 0.03], [x, -0.127, P - 0.028], 0.0062))), kind: 0, color: '#e8cf8e' },              // the zip pulls
    { f: mirror(rbox(0.14, -0.135, Z, 0.02, 0.066, 0.042, 0.02)), color: shade(C.pack, 0.9) },                                                 // a small pocket on each side
    { f: strand([-0.036, 0.142, Z], [0, 0.194, Z], [0.036, 0.142, Z], 0.0115, 0.0115), color: C.packTrim },                                  // the handle on top
    { f: union(ellipsoid(0, 0.035, back, 0.03, 0.023, 0.008), ...[-1, 1].map((s) => capsule([s * 0.019, 0.05, back], [s * 0.025, 0.068, back + 0.003], 0.0095, 0.004))), color: '#f6f1e6' },
  ], [-0.18, -0.25, -0.142, 0.18, 0.2, 0.068], 44, 0.008), ribbon(bagF, piping, { w: 0.0065, t: 0.006, seg: 60, color: C.packTrim })]);
}

/** Build a child from a spec (see KIDS). (What its sculptures come to may have been worked out beforehand: figures.js.) */
export const makeKid = (spec = KIDS.boy) => given('kid', spec, () => child(spec));
function child(spec) {
  const C = Object.assign({}, KIDS.boy, spec);
  DETAIL = C.detail || 1;
  const chance = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }, r = chance(C.hairStyle === 'bun' ? 71 : 37);
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const scalp = shade(C.hair, C.hairStyle === 'bun' ? 0.94 : 0.84); // (the cap under the locks: darker, so the gaps between them read as depth; hers nearly their own tone, as it shows at the nape)
  KIND.clear(); ['#f6f1e6', '#d8b25a', C.badge].forEach((c) => c && KIND.set(c, 0)); KIND.set(C.skin, SKIN); KIND.set(scalp, HAIR); [C.pants, C.cuff, shade(C.pants, 0.92)].forEach((c) => c && KIND.set(c, 3)); // (skin, rubber and metal smooth; the trousers a twill)
  const dims = Object.assign({}, KID_DIMS), outer = C.coat || C.jacket || C.top;

  // legs: trousers lying loose on a turned-up cuff, a sock, and a chunky sneaker with its toes turned out a little. One leg is made; the
  // other is its mirror image. (Narrow at the hip, and drawn apart from there down: as wide as they were, the legs touched and made one block.)
  const legs = [], knees = [], F = -SHIN, LEG = C.wideLegs ? LEGS.wide : LEGS.slim, atKnee = LEG.findIndex(([y]) => y === -THIGH), [, kx, kz] = LEG[atKnee];
  const folds = C.wideLegs ? wideFolds : legFolds(1);
  const legSkin = tube(LEG.slice(0, atKnee + 1), { folds });
  const thighF = union((x, y, z) => legSkin(x, y, z) + 0.028 * ease(-0.062, -0.005, y), ellipsoid(0, 0, -0.002, 0.052, 0.07, 0.07), knob(KNEEX, -THIGH, kx, kz, folds, -1)); // (its top slimmer: there the seat is the skin)
  let thighG = shape([{ f: thighF, color: C.pants }], [-0.11, -THIGH - kz - 0.01, -0.13, KNEEX + kx + 0.01, 0.1, 0.13], 42);
  if (C.pocket) thighG = join([thighG, // the cargo pocket and its flap, and the flap's button (pieces of their own: in the trousers' cells their edges came out torn)
    shape([{ f: rbox(0.104, -0.16, 0, 0.02, 0.064, 0.064, 0.016), color: shade(C.pants, 0.92) }, { f: rbox(0.109, -0.112, 0, 0.02, 0.024, 0.07, 0.01), color: shade(C.pants, 0.82) }], [0.08, -0.226, -0.072, 0.13, -0.086, 0.072], 24, 0.004),
    shape([{ f: ellipsoid(0.129, -0.12, 0, 0.007, 0.0115, 0.0115), color: '#d8b25a' }], [0.12, -0.133, -0.013, 0.138, -0.107, 0.013], 12)]);
  const low = (a, y) => folds(a, y - THIGH), shinT = tube(LEG.slice(atKnee).map(([y, rx, rz]) => [y + THIGH, rx - 0.0006, rz - 0.0006]), { folds: low }), shinF = union(shinT, knob(0, 0, kx - 0.0006, kz - 0.0006, low, 1)); // (a hair inside the thigh, or the two would flicker)
  let shinG, patchG = null;
  if (C.winter) {
    // tights or trousers, then a winter boot: a shaft to mid-shin with a soft cuff, a rounded foot, a dark sole
    shinG = shape([
      { f: blend(0.02, shinF, capsule([0, -0.05, 0], [0, -0.12, 0.004], 0.09, 0.088)), color: C.pants },
      { f: blend(0.03, capsule([0, -0.07, 0.004], [0, F + 0.1, 0.01], 0.086, 0.09), ellipsoid(0.008, F + 0.085, 0.06, 0.095, 0.08, 0.16)), color: C.boot },
      { f: ring(0, -0.06, 0.004, 0.085, 0.03), color: C.bootTrim },                                              // the cuff
      { f: both(ellipsoid(0.008, F + 0.03, 0.062, 0.103, 0.045, 0.178), above(() => F + 0.002)), color: shade(C.boot, 0.45) }, // sole
    ], [-0.2, F - 0.01, -0.19, 0.2, 0.13, 0.3], 44, 0.012);
  } else {
    // the turned-up cuff: a flat band, hollow underneath
    const [y0, y1, cr, cz] = C.wideLegs ? [-0.072, -0.17, 0.1155, 0.1205] : [-0.058, -0.122, 0.0955, 0.1035]; // (hers deep, and lower: only the shoe shows)
    const cuff = carve(tube([[y0, cr - 0.002, cz - 0.002], [(y0 + y1) / 2, cr, cz], [y1, cr - 0.002, cz - 0.002]], { k: 0.01 }), ellipsoid(0, y1, 0, cr - 0.02, 0.022, cz - 0.02), 0.008);
    const cloth = shape([{ f: shinF, color: C.pants }, { f: cuff, color: C.cuff }, { f: capsule([0, -0.1, 0], [0, F + 0.14, 0], 0.048), color: '#f6f1e6' }], [-0.13, F + 0.1, -0.14, 0.13, 0.12, 0.14], 34, 0.008);
    // the sneaker: a thick flat-sided sole, a rounded upper with a padded collar, a white toe cap, laces and a stripe
    const plan = capsule([0, 0, -0.012], [0.003, 0, 0.122], 0.07, 0.086), foot = (x, y, z) => plan(x, 0, z), lift = (z) => (z > 0.09 ? 0.4 * (z - 0.09) * (z - 0.09) : 0);
    const sole = both(foot, (x, y, z) => Math.abs(y - F - 0.025 - lift(z)) - 0.023, 0.014);
    const upper = once(blend(0.03, both(grow(foot, -0.007), (x, y, z) => Math.abs(y - F - 0.055 - lift(z)) - 0.03, 0.045), capsule([0, F + 0.09, 0.01], [0, F + 0.068, 0.105], 0.058, 0.05), ellipsoid(0, F + 0.085, -0.014, 0.061, 0.06, 0.068)));
    const over = (g, on) => { const u = grow(upper, g); return (x, y, z) => { const d = u(x, y, z); return d > 0.03 || d < -0.03 ? Math.abs(d) : Math.max(d, on(x, y, z)); }; }; // (a thin piece laid on the upper, where `on` says)
    const white = '#f6f1e6';
    const shoe = shape([
      { f: upper, color: C.shoe }, { f: sole, color: white },
      { f: turned(ring(0, F + 0.134, -0.008, 0.05, 0.014), 0.12, 0, 0, 0, F + 0.134, 0), color: shade(C.shoe, 0.92) },   // the collar
      { f: rbox(0, F + 0.142, 0.056, 0.027, 0.034, 0.011, 0.011), color: C.shoe },                                // the tongue
      { f: over(0.002, (x, y, z) => 0.132 - z + 0.9 * x * x / 0.08), color: white },                             // the toe cap
      { f: over(0.002, (x, y, z) => { const t = Math.min(1, Math.max(0, (z + 0.03) / 0.08)); return Math.max(Math.abs(y - F - 0.06 - 0.022 * t * t) - 0.012 * (0.55 + 0.6 * t), -0.03 - z, z - 0.05); }), color: white }, // the stripe
    ], [-0.1, F - 0.004, -0.095, 0.1, F + 0.215, 0.22], 38, 0.007);
    const laces = [0.052, 0.075, 0.098].map((z) => ribbon(upper, [-0.038, -0.02, 0, 0.02, 0.038].map((x) => [x, F + 0.15 - 0.5 * z - 7 * x * x, z]), { w: 0.0065, t: 0.0065, seg: 12, color: white, kind: 0 }));
    const sneaker = join([shoe, ...laces]); if (C.foot) sneaker.translate(0, -F, 0).scale(...C.foot).translate(0, F, 0); // (her feet are smaller)
    shinG = join([cloth, sneaker.rotateY(TOE)]);
    if (C.patch) patchG = shape([{ f: both(grow(shinT, 0.004), rbox(0.045, -0.024, 0.09, 0.024, 0.023, 0.05, 0.006)), color: C.patch }], [-0.01, -0.06, 0.03, 0.1, 0.02, 0.15], 20, 0.004);
  }
  [-1, 1].forEach((sd) => {
    const hip = pivot(body, sd * HIPX, HIP, 0), knee = pivot(hip, sd * KNEEX, -THIGH, 0);
    laid(hip, sd < 0 ? flipped(thighG) : thighG); laid(knee, sd < 0 ? flipped(shinG) : patchG ? join([shinG, patchG]) : shinG);
    legs.push(hip); knees.push(knee);
  });

  // the seat: from the belt to below the crotch in the thighs' own shape, a hair outside them, and dipping under their skin at its lower edge; it
  // turns with each thigh by degrees (see hipped)
  const belly = ellipsoid(0, HIP + 0.045, -0.002, 0.15, 0.075, 0.108), seatG = shape([{ f: (x, y, z) => {
    const h = y - HIP; if (h < -0.17) return -0.12 - h;
    const d = smin(legSkin(x - HIPX, h, z), legSkin(-x - HIPX, h, z), 0.004 + 0.046 * ease(-0.1, -0.02, h)) - 0.0006 + 0.0026 * ease(-0.06, -0.12, h);
    return smax(smin(d, belly(x, y, z), 0.05), -0.125 - h, 0.008);
  }, color: C.pants }], [-0.2, HIP - 0.13, -0.15, 0.2, HIP + 0.13, 0.15], 30);
  { const P = seatG.attributes.position.array, W = new Float32Array((P.length / 3) * 2); // how much of each thigh's turn every point takes
    for (let i = 0; i < W.length / 2; i++) { const x = P[i * 3], h = P[i * 3 + 1] - HIP, w = ease(0.05, -0.075, h), b = 0.0005 + 0.04 * ease(-0.1, -0.03, h), r = ease(-b, b, x); W[i * 2] = w * (1 - r); W[i * 2 + 1] = w * r; }
    seatG.setAttribute('aLegs', new THREE.BufferAttribute(W, 2)); seatG.boundingSphere.radius += 0.1; }
  const seat = laid(body, seatG, hipped(painted(), legs, 'kidhips')); seat.customDepthMaterial = hipped(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), legs, 'kidhipsdepth');
  // torso: a hoodie, with (for the boy) an open jacket over it; the hood, and the backpack's straps
  // (narrow and sloping at the shoulders, fullest just above the hem, which draws it in: the sheets' outline; it was a box)
  const chest = pivot(body, 0, HIP, 0); // bends a little at the waist
  const top = TOPS[C.build || 'broad'];
  const trunk = once(blend(0.045, tube(top.trunk, { square: 0.55, folds: bodyFolds }), mirror(capsule(...top.yoke))));
  const T = [], coatF = grow(trunk, C.winter || !C.jacket ? 0.022 : 0.02), front = (x, y) => frontOf(coatF, x, y, 0.3) || 0.14;
  const hem = (y0, y1, g) => both(grow(trunk, g), (x, y) => Math.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2, 0.01);
  if (C.winter) {
    // a coat buttoned to the neck: for her a long one, red, with toggles; for him a navy jacket with a zip and collar
    T.push({ f: coatF, color: (x, y, z) => (y < 0.05 ? C.coatTrim : z > 0.12 && Math.abs(x) < 0.012 && !C.skirt ? shade(C.coat, 0.7) : C.coat) });
    T.push({ f: blend(0.03, ring(0, 0.455, 0.0, 0.098, 0.048)), color: C.coatTrim });                                    // collar
    if (C.skirt) T.push({ f: union(...[0.33, 0.24, 0.15].map((y) => ellipsoid(0, y, front(0, y) + 0.004, 0.016, 0.022, 0.012))), color: '#f3e9d8' }); // toggles
  } else if (C.jacket) {
    // the jacket: the trunk grown a little, hanging open down the front, its ribbed hem with it and the hoodie's a finger below
    const open = (x, y, z) => Math.max(Math.abs(x) - 0.066 + 0.035 * Math.max(0, y), -z), zb = front(0.092, 0.33);
    T.push({ f: grow(trunk, 0.004), color: (x, y) => (y < 0.18 && y > 0.1 ? shade(C.top, 0.94) : C.top) });         // hoodie, its pocket a shade darker
    T.push({ f: hem(0.028, 0.075, 0.013), kind: 2.3, color: shade(C.top, 0.92) });                                        // its hem
    T.push({ f: carve(both(coatF, (x, y) => 0.05 - y, 0.01), open, 0.012), color: (x, y, z) => (y > 0.4 && Math.hypot(x, z) < 0.1 ? shade(C.top, 0.86) : C.jacket) }); // (inside the hood the hoodie shows)
    T.push({ f: carve(hem(0.042, 0.09, 0.025), open, 0.01), kind: 2.3, color: shade(C.jacket, 0.82) });
    // two patch pockets, cut slanting where the hands go in
    T.push({ f: both(grow(coatF, 0.009), (x, y, z) => { const ax = Math.abs(x); return Math.max(0.082 - ax, 0.08 - y, y - 0.2, (ax - 0.125) * 0.78 + (y - 0.2) * 0.62, 0.03 - z); }, 0.006), color: (x, y) => ((Math.abs(x) - 0.125) * 0.78 + (y - 0.2) * 0.62 > -0.014 ? shade(C.jacket, 0.72) : shade(C.jacket, 0.95)) });
    if (C.badge) T.push({ f: union(both(ellipsoid(0.08, 0.33, zb + 0.003, 0.024, 0.034, 0.012), ellipsoid(0.096, 0.33, zb + 0.003, 0.024, 0.034, 0.012), 0.004), capsule([0.088, 0.302, zb + 0.006], [0.084, 0.289, zb + 0.006], 0.005)), color: C.badge }); // a leaf: two arcs meeting in points, and a stem
  } else {
    T.push({ f: coatF, color: C.top });
    T.push({ f: hem(0.036, 0.086, 0.024), kind: 2.3, color: shade(C.top, 0.9) });
    T.push({ f: both(grow(coatF, 0.012), (x, y, z) => { const ax = Math.abs(x), t = y - 0.215; return Math.max(ax - 0.148, 0.076 - y, t, (ax - 0.095) * 0.9 + t * 0.43, 0.02 - z); }, 0.008), color: (x, y) => ((Math.abs(x) - 0.095) * 0.9 + (y - 0.215) * 0.43 > -0.013 ? shade(C.top, 0.84) : shade(C.top, 0.96)) }); // the front pouch, wide at the bottom, its two openings at the sides
    const zm = front(0, 0.32);
    if (C.motif === 'cat') T.push({ f: union(ellipsoid(0, 0.32, zm, 0.034, 0.026, 0.008), capsule([-0.022, 0.338, zm], [-0.028, 0.358, zm - 0.004], 0.011, 0.004), capsule([0.022, 0.338, zm], [0.028, 0.358, zm - 0.004], 0.011, 0.004)), color: '#9a8f8a' });
  }
  if (!C.winter) {
    // the hood, down: a thick roll standing up behind the neck and falling to a V at the front, the hood itself hanging under it at the back
    const w = top.hood, R = [[0.012, 0.428, 0.124, 0.031], [0.082 * w, 0.468, 0.088, 0.035], [0.122 * w, 0.497, 0.01, 0.038], [0.098 * w, 0.512, -0.085, 0.04], [0, 0.516, -0.125, 0.041]];
    const roll = mirror(union(...R.slice(1).map((q, i) => capsule(R[i].slice(0, 3), q.slice(0, 3), R[i][3], q[3]))));
    T.push({ f: blend(0.018, roll, ellipsoid(0, 0.425, -0.128 * w, 0.158 * w, 0.078, 0.088 * w)), color: C.top });
    const zs = [0.41, 0.38, 0.345].map((y) => [y, Math.max(front(0.05, y), y > 0.4 ? 0.128 : 0) + 0.006]); // drawstrings, lying on the chest
    const string = (sd, y1) => union(capsule([sd * 0.042, 0.432, 0.146], [sd * 0.05, zs[0][0], zs[0][1] + 0.01], 0.0075), capsule([sd * 0.05, zs[0][0], zs[0][1] + 0.01], [sd * 0.053, y1, front(0.053, y1) + 0.006], 0.0075), sphere(sd * 0.053, y1 - 0.004, front(0.053, y1) + 0.008, 0.0105));
    T.push({ f: union(string(-1, 0.318), string(1, 0.33)), color: C.scrunchie || '#f6f1e6' });
  }
  T.push({ f: capsule([0, 0.44, 0], [0, 0.6, 0], 0.047), color: C.skin });                                               // neck
  const torso = [shape(T, [-0.27, -0.03, -0.25, 0.27, 0.6, 0.21], 64, 0.01)];
  if (!C.winter || C.packed) { // the backpack's straps: out from under the hood, down the chest, back under the arm to the foot of the pack
    const strap = ribbon(coatF, [...(C.bag === 'dome' ? [[0.085, 0.27, -0.14]] : []), [0.1, 0.36, -0.13], [0.118, 0.45, -0.06], [0.126, 0.47, 0], [0.128, 0.43, 0.07], [0.128, 0.36, 0.115], [0.132, 0.29, 0.125], [0.142, 0.23, 0.112], [0.165, 0.185, 0.05], [0.172, 0.165, -0.03], [0.13, 0.15, -0.13]].map(([x, y, z]) => [x * lerp(1, top.hood, ease(0.2, 0.4, y)), y, z]), { w: (t) => 0.024 - 0.009 * ease(0.5, 0.75, t), t: 0.011, color: C.packTrim });
    torso.push(strap, flipped(strap));
  }
  laid(chest, join(torso));

  // the skirt: flared below the coat, swinging on its own pivot; the scarf, its ends hanging down the front
  let skirt = null, scarfEnds = null;
  if (C.skirt) {
    skirt = pivot(body, 0, HIP + 0.02, 0);
    const R = (y) => 0.17 + (-y) * 0.55, shell = (x, y, z) => Math.max(Math.abs(Math.hypot(x, z * 1.12) - R(y)) - 0.016, y, -0.24 - y);
    part(skirt, [{ f: shell, color: (x, y) => (y < -0.21 ? shade(C.skirt, 0.92) : C.skirt) }], [-0.34, -0.27, -0.32, 0.34, 0.02, 0.32], 40, 0.006);
  }
  if (C.scarf) {
    part(chest, [{ f: blend(0.025, ring(0, 0.46, 0.012, 0.1, 0.05), ellipsoid(0.04, 0.44, 0.13, 0.06, 0.05, 0.05)), color: C.scarf }], [-0.2, 0.36, -0.18, 0.2, 0.55, 0.22], 30, 0.008);
    scarfEnds = pivot(chest, 0.05, 0.43, 0.16);
    part(scarfEnds, [{ f: union(strand([0, 0, 0], [0.01, -0.1, 0.04], [0.02, -0.21, 0.035], 0.04, 0.034), strand([0.03, -0.01, -0.01], [0.06, -0.08, 0.03], [0.07, -0.16, 0.03], 0.036, 0.03)), color: (x, y) => (y < -0.17 ? shade(C.scarf, 0.9) : C.scarf) }], [-0.08, -0.27, -0.06, 0.15, 0.06, 0.1], 26, 0.006);
  }
  // arms: a sleeve that fills toward the wrist and is gathered into a ribbed cuff, a mitten hand. One arm is made; the other is its mirror image.
  const arms = [], elbows = [], hands = [], { sleeve, joint } = top;
  const [, ex, ez] = sleeve[3], fore = (a, y) => sleeveFolds(a, y - UPPER);
  const upperG = shape([{ f: union(tube(sleeve.slice(0, 4), { folds: sleeveFolds }), knob(0, -UPPER, ex, ez, sleeveFolds, -1), sphere(joint[0], 0, 0, joint[1])), color: outer }], [-0.1, -UPPER - ez - 0.01, -0.1, 0.1, 0.09, 0.1], 28, 0.01);
  const W = -FORE - HAND, foreG = shape([
    { f: union(tube(sleeve.slice(3).map(([y, rx, rz]) => [y + UPPER, rx - 0.0006, rz - 0.0006]), { folds: fore }), knob(0, 0, ex - 0.0006, ez - 0.0006, fore, 1)), color: outer },
    { f: tube([[-0.114, 0.05, 0.054], [-0.134, 0.054, 0.058], [-FORE + 0.002, 0.052, 0.056]], { k: 0.01 }), kind: 2, color: C.winter ? C.coatTrim : C.jacket ? shade(C.jacket, 0.82) : shade(C.top, 0.9) }, // cuff: ribbed, the garment's own colour
    { f: blend(0.018, ellipsoid(0, W + 0.006, 0, 0.041, 0.046, 0.036), ellipsoid(0, W - 0.022, 0.009, 0.034, 0.027, 0.031), capsule([-0.028, W + 0.018, 0.022], [-0.037, W - 0.008, 0.033], 0.0175, 0.015)), color: C.skin }, // hand and thumb
  ], [-0.1, -0.25, -0.1, 0.1, 0.1, 0.1], 36, 0.008);
  [-1, 1].forEach((sd) => {
    const sh = pivot(chest, sd * SHOULDX, SHOULDER - HIP, 0), el = pivot(sh, 0, -UPPER, 0), hand = pivot(el, 0, W, 0);
    laid(sh, sd < 0 ? flipped(upperG) : upperG); laid(el, sd < 0 ? flipped(foreG) : foreG);
    arms.push(sh); elbows.push(el); hands.push(hand);
  });

  // backpack: hangs from the shoulders, bobs a beat behind the body (a winter costume has it only if it is `packed`)
  const packY = 0.245, pack = pivot(chest, 0, packY, -0.165);
  if (C.winter && !C.packed) pack.visible = false;
  else if (C.bag === 'dome') laid(pack, schoolBag(C));
  else {
    const bag = rbox(0, -0.02, -0.065, 0.165, 0.19, 0.09, 0.075);
    part(pack, [
      { f: bag, color: C.pack },
      { f: both(grow(bag, 0.012), above(() => 0.045)), color: C.packTrim },                                               // the flap
      { f: rbox(0, -0.1, -0.155, 0.1, 0.062, 0.022, 0.02), color: C.packTrim },                                           // front pocket
      { f: mirror(rbox(0.172, -0.09, -0.06, 0.028, 0.07, 0.05, 0.024)), color: shade(C.pack, 0.9) },                      // side pockets
      { f: strand([-0.045, 0.165, -0.06], [0, 0.222, -0.06], [0.045, 0.165, -0.06], 0.014, 0.014), color: C.packTrim },   // the handle on top
      { f: union(rbox(-0.085, 0.035, -0.16, 0.014, 0.022, 0.012, 0.004), rbox(0.085, 0.035, -0.16, 0.014, 0.022, 0.012, 0.004)), color: '#d8b25a' }, // buckles
    ], [-0.23, -0.25, -0.2, 0.23, 0.25, 0.06], 44, 0.008);
    lump(pack, smooth('#f6f1e6'), [ball(0.026, 0, -0.115, -0.178, { s: [1.15, 0.9, 0.3] }), ball(0.012, -0.034, -0.081, -0.178, { s: [1, 1, 0.4] }), ball(0.012, -0.012, -0.067, -0.178, { s: [1, 1, 0.4] }), ball(0.012, 0.012, -0.067, -0.178, { s: [1, 1, 0.4] }), ball(0.012, 0.034, -0.081, -0.178, { s: [1, 1, 0.4] })], true); // paw print
  }

  // head: the sculpted skull, the face on its surface, and hair that sways after it
  const head = pivot(chest, 0, NECK - HIP, 0); head.scale.setScalar(HEAD);
  const skull = headField(C.nose), bare = headField(1, true), deep = C.nose ? 0.85 : 0.45, line = hairline(C.hairStyle === 'fluffy' ? 0.31 : 0.3), cap = capField(line), face = makeFace(head, C);
  const skin = new THREE.Mesh(shape([{ f: skull, color: C.skin }], [-0.36, -0.02, -0.29, 0.36, 0.56, 0.3], 44, 0.02, { plain: true, ao: 0.18, shade: (x, y, z) => deep * skull(x, y, z) + (1 - deep) * bare(x, y, z), size: headSize, hide: (x, y, z) => cap(x, y, z) < -0.012 }), faced(face.u));
  skin.castShadow = skin.receiveShadow = true; head.add(skin);
  const hairU = { uSway: { value: new THREE.Vector3() }, uHairT: { value: 0 }, uHairWind: { value: 0 }, uLockOff: { value: Array.from({ length: MAXL }, () => new THREE.Vector3()) } };
  const freeLocks = [];
  const hair = pivot(head, 0, 0, 0), hairMat = strands(swaying(painted({ side: THREE.DoubleSide, roughness: 0.8 }, HAIR), hairU));
  const addLocks = (parent, build) => { const L = new Locks(C.hair, freeLocks); build(L); const m = new THREE.Mesh(L.geometry(), hairMat); m.castShadow = true; m.receiveShadow = false; parent.add(m); return m; };
  // the cap under the locks
  const fluffy = C.hairStyle === 'fluffy';
  part(hair, [{ f: cap, color: scalp }], [-0.37, 0.0, -0.36, 0.37, 0.62, 0.36], 36);
  const HAT_LINE = (z) => 0.31 + 0.06 * z / 0.36;                                                // the hat's edge: over the brow at the front, lower at the back
  // a knitted hat: a soft dome over the hair with a ribbed band and a pompom (her bun peeks out at the back)
  if (C.hat) {
    part(hair, [
      { f: both(ellipsoid(0, 0.31, -0.035, 0.395, 0.385, 0.395), above((x, z) => HAT_LINE(z)), 0.025), color: (x, y, z) => (Math.sin(Math.atan2(x, z + 0.02) * 22) > 0.35 ? shade(C.hat, 0.93) : C.hat) }, // knitted ribs
      { f: (x, y, z) => Math.max(Math.abs(Math.hypot(x, z + 0.035) - 0.39) - 0.032, Math.abs(y - HAT_LINE(z) - 0.03) - 0.04), color: shade(C.hat, 0.93) }, // the turned-up band
      { f: sphere(0.0, 0.71, -0.06, 0.08), color: C.hat },                                                     // pompom
    ], [-0.46, 0.2, -0.46, 0.46, 0.82, 0.46], 46, 0.01);
  }
  let bun = null;
  if (C.beard) { // a white moustache over the mouth and a short round beard along the jaw
    // (laid on the front of the face, found from the skull: wrapped round the jaw it read as a collar)
    const fz = (x, y) => frontOf(skull, x, y) || 0.2, mz = fz(0.05, 0.125) + 0.006, bz = fz(0, 0.05);
    part(head, [{ f: union(blend(0.02,
      ellipsoid(0, 0.045, bz - 0.035, 0.115, 0.072, 0.06),                                                       // the beard, on the chin
      mirror(ellipsoid(0.1, 0.08, fz(0.1, 0.08) - 0.04, 0.05, 0.06, 0.045))),                                       // along the cheeks
      mirror(turned(ellipsoid(0.048, 0.126, mz, 0.06, 0.023, 0.024), 0, 0.42, -0.32, 0.048, 0.126, mz))),           // the moustache, bent back round the lip
      color: C.beard, kind: 0 }],
      [-0.2, -0.04, 0.0, 0.2, 0.18, 0.28], 44, 0.015, { ao: 0.25 });
  }
  if (fluffy) addLocks(hair, (L) => boyHair(L, r));
  else if (C.hairStyle === 'old') addLocks(hair, (L) => oldHair(L, r));
  else {
    const bunAt = C.hat ? new THREE.Vector3(-0.02, 0.45, -0.3) : new THREE.Vector3(-0.02, 0.555, -0.17); // (under a hat it sits low at the back)
    addLocks(hair, (L) => girlHair(L, r, bunAt, line));
    bun = pivot(hair, bunAt.x, bunAt.y, bunAt.z); bun.rotation.set(-0.4, 0, 0.18);
    addLocks(bun, (L) => bunHair(L, chance(1964197400))); // (its own numbers: a change to the hair below it does not tie it again)
    lump(bun, smooth(C.hair, null, HAIR), [ball(0.138, 0, 0.155, 0)]);                                                   // fills the middle of the bun
    lump(bun, smooth(C.scrunchie), Array.from({ length: 9 }, (_, i) => ball(0.046, Math.sin((i / 9) * TAU) * 0.108, 0.012, Math.cos((i / 9) * TAU) * 0.108, { s: [1, 0.8, 1] }))); // scrunchie: a ring of soft gathers
  }
  // Hair, bun and backpack follow the head a beat late: a point on a spring chases the head, and how far
  // it trails behind is how far the hair is thrown. Call once a frame, after posing the figure.
  const anchor = new THREE.Vector3(), vel = new THREE.Vector3(), at = new THREE.Vector3(), lag = new THREE.Vector3(), q = new THREE.Quaternion();
  let started = false;
  const bunRest = bun ? bun.rotation.clone() : null;
  // Every lock with a loose end is a weight on its own spring (the owner asked for physics, with collision):
  // its tip chases the place it rests, in the world, so it lags when the head moves or turns (a tip far from
  // the neck is thrown furthest), long thin locks slowly and far, short thick spikes quick and stiff; it hangs
  // toward the ground when the head tilts; and it cannot pass into the head, the shoulders or the hood: it
  // stops on them and slides. The offset of each tip goes to the hair's shader, which bends the lock from its root.
  const locks = (() => {
  const HCv = new THREE.Vector3(HC[0], HC[1], HC[2]), HRv = new THREE.Vector3(HR[0], HR[1], HR[2]);
  const sims = freeLocks.map((f) => {
    const w = TAU * Math.min(6, 1.1 / (f.len + 0.12)) * (0.8 + 4 * f.thick), rq = f.tip.clone().sub(HCv).divide(HRv).length();
    return { tip: f.tip, max: 0.45 * f.len, k: w * w, c: 0.56 * w, p: new THREE.Vector3(), v: new THREE.Vector3(), th: Math.min(rq - 0.01, 1.02) };
  });
  const inv = new THREE.Matrix4(), qW = new THREE.Quaternion(), hq = new THREE.Quaternion(), gW = new THREE.Vector3(), W = new THREE.Vector3(), l = new THREE.Vector3(), e = new THREE.Vector3();
  const cA = new THREE.Vector3(), cB = new THREE.Vector3(), cH = new THREE.Vector3(), seg = new THREE.Vector3(), cp = new THREE.Vector3();
  const inHead = (v3, x, y, z) => v3.set(x, y, z).sub(head.position).applyQuaternion(hq).divideScalar(HEAD); // a point of the chest, in the head's frame
  const ball = (c, R) => { const d = e.subVectors(l, c).length(); if (d >= R) return false; l.copy(c).addScaledVector(e, R / (d || 1e-6)); return true; };
  return (dt, fresh) => {
    head.updateWorldMatrix(true, false); inv.copy(head.matrixWorld).invert();
    head.getWorldQuaternion(qW); gW.set(0, -1, 0).applyQuaternion(qW).multiplyScalar(-9.8).add(e.set(0, -9.8, 0)); // gravity, less the pull the hair was shaped under
    hq.copy(head.quaternion).invert();
    inHead(cA, -SHOULDX + 0.01, SHOULDER - HIP, 0); inHead(cB, SHOULDX - 0.01, SHOULDER - HIP, 0); inHead(cH, 0, 0.45, -0.08); seg.subVectors(cB, cA);
    const steps = Math.max(1, Math.ceil(dt / 0.012)), h = Math.min(dt, 0.05) / steps, off = hairU.uLockOff.value;
    for (let j = 0; j < sims.length; j++) {
      const s = sims[j];
      W.copy(s.tip).applyMatrix4(head.matrixWorld);
      if (fresh) { s.p.copy(W); s.v.set(0, 0, 0); }
      for (let i = 0; i < steps; i++) { s.v.addScaledVector(e.subVectors(W, s.p), s.k * h).addScaledVector(gW, h).multiplyScalar(Math.max(0, 1 - s.c * h)); s.p.addScaledVector(s.v, h); }
      l.copy(s.p).applyMatrix4(inv);
      let hit = false;
      e.subVectors(l, s.tip); if (e.length() > s.max) { l.copy(s.tip).addScaledVector(e.setLength(s.max), 1); hit = true; }    // (a lock is only so long)
      e.subVectors(l, HCv).divide(HRv); const ql = e.length(); if (ql < s.th) { l.copy(e.multiplyScalar(s.th / (ql || 1e-6)).multiply(HRv)).add(HCv); hit = true; } // the head
      cp.copy(cA).addScaledVector(seg, Math.min(1, Math.max(0, e.subVectors(l, cA).dot(seg) / seg.lengthSq())));
      if (ball(cp, 0.095 / HEAD)) hit = true;                                                                                   // the shoulders
      if (ball(cH, 0.15 / HEAD)) hit = true;                                                                                    // the hood
      if (hit) { s.p.copy(l).applyMatrix4(head.matrixWorld); s.v.multiplyScalar(0.5); }
      off[j + 1].subVectors(l, s.tip);
    }
  };
  })();
  function sway(dt, t, wind = 0) {
    head.getWorldPosition(at);
    const fresh = !started || anchor.distanceToSquared(at) > 4;
    if (fresh) { anchor.copy(at); vel.set(0, 0, 0); started = true; } // (teleports don't whip the hair)
    const steps = Math.max(1, Math.ceil(dt / 0.012)), h = Math.min(dt, 0.05) / steps;
    for (let i = 0; i < steps; i++) { vel.addScaledVector(lag.subVectors(at, anchor), 150 * h).multiplyScalar(Math.max(0, 1 - 11 * h)); anchor.addScaledVector(vel, h); }
    lag.subVectors(anchor, at).applyQuaternion(head.getWorldQuaternion(q).invert());   // into the head's own frame
    if (lag.length() > 0.085) lag.setLength(0.085);
    hairU.uSway.value.copy(lag); hairU.uHairT.value = t; hairU.uHairWind.value = wind;
    locks(dt, fresh);
    if (bun) bun.rotation.set(bunRest.x + lag.z * 4, bunRest.y, bunRest.z - lag.x * 4);
    pack.rotation.x = lag.z * 1.6 - lag.y * 1.2;
    if (skirt) skirt.rotation.set(lag.z * 2.6 - lag.y, 0, -lag.x * 2.6);   // the skirt flares and swings out after a turn
    if (scarfEnds) scarfEnds.rotation.set(lag.z * 5 + lag.y * 2, 0, -lag.x * 5);
    pack.position.y = packY + lag.y * 0.35;
  }
  const own = new Set(); root.traverse((o) => own.add(o)); // the child's own parts (anything added later is carried, see moveAttachments)
  own.forEach((o) => { if (o.isMesh) twoForms(o, o.geometry.userData.few); }); // (a quarter of the triangles, for the shadow and from far off)
  return { pocketPose: C.pocketPose || 'side', root, body, chest, legs, knees, arms, elbows, hands, head, hair, bun, pack, skirt, face, dims, sway, own, winter: !!C.winter, kid: true };
}

/** Changing clothes: move whatever was added to one child's joints since it was built (a rod, a bouquet, a flower in the hair) onto another's. */
export function moveAttachments(from, to) {
  const joints = (k) => [k.root, k.body, k.chest, k.head, k.hair, ...k.legs, ...k.knees, ...k.arms, ...k.elbows, ...k.hands];
  const a = joints(from), b = joints(to);
  a.forEach((j, i) => { for (const c of [...j.children]) if (!from.own.has(c)) b[i].add(c); });
}
