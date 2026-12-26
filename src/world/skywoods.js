// The woods as an aeroplane sees them. Near you every tree is grown one by one (world/wilds.js) and further off as a card of its own (world/farwoods.js);
// at 70 metres a second and more there is no time for that, and from high up the land is seen for miles beyond where they stop. There the graphics card
// sets the trees out itself: on a grid round you, wherever the ground under it says that woods stand (the tiles know it: world/tilefill.js), a card with the
// picture of a tree (world/farforest.js: from the side, or from above), of the kind that grows there (the tiles know that too: world/species.js), in the season's colour. They are
// not the very trees that you find when you walk there, but a wood is a wood, as thick and as large, firs where firs stand, and a clearing a clearing. When you come down slowly enough the real ones are grown
// first, then these sink away. (Crowns of a few faces until 2026-12-26: from a balloon's height they were green balls among the real trees.)
//
// What the graphics card knows of the land is a picture of it, SIZE x SIZE numbers wide round you, read row by row from the tiles that are made: a few rows
// each frame, over and over, so that a tile that has come since, or a finer one, is in it within a second. The picture wraps round (a spot has the same place
// in it wherever you are), so nothing has to be moved when you do. It is read for the first time before the woods are wanted, while you still sit on the ground
// in what will take you up: all at once, as you left the ground, the picture stood still for a fifth of a second.
import * as THREE from 'three';
import { renderer, camera } from '../core/render.js';
import { askSoon } from '../core/ahead.js';
import { damp } from '../core/math.js';
import { weatherize, softEdges, camU, wxU, neonU } from '../core/materials.js';
import { hooks, seasonState as st } from '../core/state.js';
import { seasonMix, snowFrom } from '../core/year.js';
import { TURNED } from '../core/fields.js';
import { quality, onQualityChange } from '../systems/quality.js';
import { ride } from '../systems/ride.js';
import { layOut, takeUp } from './grassfield.js';
import { landRow, landReach, groundU, farHaze } from './terrain.js';
import { farWoodsStats } from './farwoods.js';
import { woodsU, cardGLSL, cardPictures, hazeOfTwigs, asBlossom } from './farforest.js';
import { WILD } from './wilds.js';
import { FAM_KEYS } from './species.js';
import { TREE_COLOURS } from './vegetation.js';
import { air, aloft, swift } from './aloft.js';

const SIZE = 256, ROWS = 4;
/** The bands, near to far, for Low, Medium, High and Ultra: how far out each reaches (m) and how wide its cells are (a tree, then a clump, then a stand of them). `step`: metres to a number of the picture. */
const TIERS = [
  { step: 9, bands: [[300, 11], [900, 26]] },
  { step: 12, bands: [[360, 9], [1250, 20]] },
  { step: 20, bands: [[440, 8], [1100, 16], [2200, 36]] },
  { step: 26, bands: [[520, 7.5], [1300, 15], [2900, 36]] },
];
const skyU = { map: { value: null }, at: { value: new THREE.Vector2(SIZE, 20) }, from: { value: 1e5 } };
let tex = null, strip = null, row = 0, tier = -1, near = 1e5, on = false; const meshes = [];

// what the trees need to know of a spot besides its height, how thickly they stand and of what kind they are (world/terrain.js landRow puts those two into one number): how cold it is and how much blossom there (whole numbers), the snow that lies; how many trees are bare, and how far the leaves have turned
const M = { spring: 0, summer: 0, autumn: 0, winter: 0 }, Y = { A: 1, m: 0 };
function mix(out, o, cold, _dry, grove, A, m) {
  Y.A = A; Y.m = m; seasonMix(cold, st.season, st.cooling, Y, M);
  out[o] = Math.floor(grove * 7.99) * 32 + Math.floor(Math.min(0.99, Math.max(0, cold)) * 32) + snowFrom(cold, st.season, Y) * 0.98;
  out[o + 1] = Math.floor(Math.min(0.99, M.winter) * 16) + M.autumn * 0.98;
}
/** Read `ROWS` rows of the land into the picture. */
const at = new THREE.Vector2();
function readRows(x, z, step) {
  const ix = Math.round(x / step) - SIZE / 2, iz = Math.round(z / step) - SIZE / 2, c = ((ix % SIZE) + SIZE) % SIZE, data = strip.image.data;
  for (let k = 0; k < ROWS; k++) {
    const v = row + k, j = iz + ((((v - iz) % SIZE) + SIZE) % SIZE); // (the row of the land that lies at `v` in the picture just now)
    landRow((ix + SIZE - c) * step, j * step, step, c, data, k * SIZE * 4, mix); landRow(ix * step, j * step, step, SIZE - c, data, (k * SIZE + c) * 4, mix);
  }
  renderer.copyTextureToTexture(at.set(0, row), strip, tex); row = (row + ROWS) % SIZE;
}

/** One card, to be drawn many times: a metre square, its foot in the middle. */
const quad = () => { const g = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12).fill(1), 3)); return g; };
/** The kinds that never stand bare, and those that wear any of the woods' greens (world/vegetation.js), as the trees near you do; the others have a colour of their own. */
const EVER = /^(pine|slimpine|cloudpine|bamboo|wisteria|deadtree)$/, MANY = /^(common|maple|birch|normal|willow|giant)$/;
/** The kinds by number, as the tiles have them: FAM_KEYS, then the stands of turned trees, and last the blossom. Of each its picture, its height, whether it is ever green, and its colours in summer, from the darkest to the lightest. */
function kindsOf(set) {
  const of = (fam, lo, hi) => { const i = set.idx[fam] === undefined ? set.idx.common || 0 : set.idx[fam]; return { i, kind: new THREE.Vector4(i, set.aspects[i], set.high(fam), EVER.test(fam) ? 1 : 0), above: set.above[i], lo, hi }; };
  const own = (fam) => { const g = set.greens(fam).map((c) => new THREE.Color(c)); return MANY.test(fam) ? [TREE_COLOURS.round[2], TREE_COLOURS.round[3]] : g.length > 2 ? [g[2], g[1]] : [g[0].clone().multiplyScalar(0.88), g[0].clone().multiplyScalar(1.12)]; };
  return [...FAM_KEYS.map((f) => of(f, ...own(f))), ...TURNED.map((q) => of(q[0], new THREE.Color(q[1][0]), new THREE.Color(q[1][1]))), of('blossom', ...[0.9, 1.08].map((k) => TREE_COLOURS.blossom[0].clone().multiplyScalar(k)))];
}
function material(band, set) {
  const n = set.aspects.length, kinds = kindsOf(set), K = kinds.length, pink = K - 1, mat = new THREE.MeshLambertMaterial({ map: set.atlas, alphaTest: 0.45, vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNeon: neonU, tSky: skyU.map, uSky: skyU.at, uFrom: skyU.from, uCamS: camU, uBand: { value: band.reach }, uCell: { value: band.cell }, uFell: wxU.fresh, uKind: { value: kinds.map((q) => q.kind) }, uAbove: { value: kinds.map((q) => q.above) }, uShade: { value: kinds.flatMap((q) => [q.lo, q.hi]) } });
    sh.vertexShader = `uniform sampler2D tSky; uniform vec2 uSky; uniform float uFrom; uniform vec3 uCamS; uniform vec2 uBand; uniform float uCell; uniform float uFell;
      uniform vec4 uKind[${K}]; uniform vec2 uAbove[${K}]; uniform vec3 uShade[${K * 2}]; attribute vec2 aCell; varying float vSnowy; varying float vBare; varying float vBloss;
      float pick(vec2 p) { vec3 a = fract(vec3(mod(p, 512.0).xyx) * 0.1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
      vec4 landAt(vec2 i) { return texture2D(tSky, (mod(i, uSky.x) + 0.5) / uSky.x); }
    ` + cardGLSL(n) + sh.vertexShader.replace('#include <uv_vertex>', `
        vec2 cell = floor(uCamS.xz / uCell) + aCell; float h1 = pick(cell), h2 = pick(cell + 17.13), h3 = pick(cell + 31.71), h4 = pick(cell + 53.7), h5 = fract(h3 * 43.7 + h1 * 17.9), h6 = fract(h4 * 29.1 + h2 * 7.7);
        vec2 base = (cell + 0.1 + 0.8 * vec2(h1, h2)) * uCell; float d = distance(base, uCamS.xz);
        // (each band comes up out of the one beyond it, and all of them where the trees grown one by one leave off)
        float k = smoothstep(uBand.x - uCell, uBand.x + uCell * 3.0, d) * (1.0 - smoothstep(uBand.y - uCell * 4.0, uBand.y, d)) * smoothstep(uFrom, uFrom * 1.12 + 10.0, d);
        vec4 g = vec4(0.0); vec3 spot = vec3(base.x, -1e4, base.y), corner = vec3(0.0), leaf = vec3(1.0), fromTree = vec3(0.0, 0.0, 1.0); vSnowy = vBare = vBloss = 0.0; vUv = vec2(0.0);
        if (k > 0.0) {
          vec2 q = base / uSky.y, i = floor(q), f = q - i; vec4 a = landAt(i), b = landAt(i + vec2(1.0, 0.0)), c = landAt(i + vec2(0.0, 1.0)), e = landAt(i + 1.0);
          vec4 own = f.y < 0.5 ? (f.x < 0.5 ? a : b) : (f.x < 0.5 ? c : e); g = vec4(mix(mix(a.x, b.x, f.x), mix(c.x, e.x, f.x), f.y), mix(mix(fract(a.y), fract(b.y), f.x), mix(fract(c.y), fract(e.y), f.x), f.y), own.zw);
          g.y *= smoothstep(0.0, 0.05, fract(own.y)); // (none in the lake or on the sand for the sake of the wood beside it)
          // (a cell of a wood holds a tree as often as the wood is thick; a wide cell, one that stands for several, larger the thicker they stand)
          float wide = smoothstep(9.0, 18.0, uCell), want = mix(g.y, smoothstep(0.03, 0.3, g.y), wide); k *= step(h3, want) * mix(1.0, 0.55 + 0.45 * sqrt(clamp(g.y, 0.0, 1.0)), wide) * smoothstep(0.03, 0.08, g.y);
        }
        if (k > 0.0) {
          float blossom = floor(g.z / 32.0) / 7.0, cold = floor(mod(g.z, 32.0)) / 32.0, snow = fract(g.z) / 0.98, winter = floor(g.w) / 15.0, turned = fract(g.w) / 0.98;
          // (what it is, read a little beside it: so two stands meet with a mingled edge, as they do on the ground)
          int of = h6 < blossom * 0.9 && cold < 0.6 ? ${pink} : int(landAt(floor((base + (vec2(h5, h4) - 0.5) * uSky.y * 2.6) / uSky.y)).y + 0.01); vec4 K = uKind[of]; float high = K.z * (0.95 + 0.45 * h1) * mix(1.0, 2.3, smoothstep(8.0, 36.0, uCell)), tall = high * K.y, view;
          spot.y = g.x - 0.3; fromTree = uCamS - spot - vec3(0.0, high * 0.5, 0.0); fromTree /= max(length(fromTree), 0.01); view = seenFrom(fromTree.y, h6);
          vBare = (1.0 - K.w) * step(0.1 + 0.8 * h2, winter); vBloss = of == ${pink} ? 1.0 - vBare : 0.0; vUv = onPicture(K.x, vBare, view, uv);
          vec3 right = normalize(vec3(fromTree.z + 1e-4, 0.0, -fromTree.x));
          if (view < 0.5) corner = right * position.x * tall * 0.5 + vec3(0.0, position.y * tall, 0.0);
          else { // (as the cards of world/farforest.js: from nearly over it a tree is not turned with you as you pass)
            if (view > 1.5) right = normalize(vec3(fromTree.y, -fromTree.x, 0.0));
            corner = vec3(0.0, high * 0.5, 0.0) + (right * position.x + cross(fromTree, right) * (position.y - 0.5)) * high * (view < 1.5 ? uAbove[of].x : uAbove[of].y);
          }
          leaf = mix(uShade[of * 2], uShade[of * 2 + 1], h2); if (K.w < 0.5 && of < ${FAM_KEYS.length}) leaf = mix(leaf, mix(vec3(0.85, 0.36, 0.14), vec3(0.95, 0.72, 0.26), h1), turned * 0.85); // (the turned stands and the blossom keep their own)
          leaf = mix(leaf, vec3(0.66, 0.6, 0.54), vBare);
          vSnowy = max(uFell, snow) * (view > 0.5 ? 0.7 : 0.8 * smoothstep(0.1, 0.8, uv.y)) * (1.0 - 0.5 * vBare);
        }`).replace('#include <color_vertex>', 'vColor.rgb = leaf;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(fromTree.x * 0.6, 1.0, fromTree.z * 0.6));').replace('#include <begin_vertex>', 'vec3 transformed = spot + corner * k;');
    sh.fragmentShader = 'uniform float uNeon; varying float vSnowy; varying float vBare; varying float vBloss;\n#define SNOW_AMOUNT vSnowy\n' + asBlossom(hazeOfTwigs(sh.fragmentShader)); farHaze(sh);
  };
  mat.customProgramCacheKey = () => 'skywoods'; return softEdges(weatherize(mat, 'lam'));
}
const tierNow = () => (quality.level === 'low' ? 0 : quality.opts.grass < 1 ? 1 : quality.opts.view >= 2 ? 3 : 2);
function build() {
  const t = tierNow(), set = cardPictures(); if (t === tier || !set) return; tier = t; takeUp(meshes); const T = TIERS[t]; // (without the nature models there are no pictures: then the ground's own colour is all there is of a wood)
  if (!tex) {
    tex = skyU.map.value = new THREE.DataTexture(new Float32Array(SIZE * SIZE * 4), SIZE, SIZE, THREE.RGBAFormat, THREE.FloatType); tex.magFilter = tex.minFilter = THREE.NearestFilter;
    strip = new THREE.DataTexture(new Float32Array(SIZE * ROWS * 4), SIZE, ROWS, THREE.RGBAFormat, THREE.FloatType); strip.magFilter = strip.minFilter = THREE.NearestFilter;
  }
  skyU.at.value.set(SIZE, T.step); let r0 = -100;
  T.bands.forEach(([reach, cell], i) => { const inner = Math.max(0, r0); meshes.push(...layOut(quad(), material({ reach: new THREE.Vector2(r0, reach), cell }, set), { spacing: cell, inner, reach, grow: 14, lean: 0, rings: i ? [0, Infinity] : [0, 60, Infinity] })); r0 = reach - cell * 5; });
  if (!on) askSoon(meshes); for (const m of meshes) { m.layers.set(0); m.receiveShadow = true; m.visible = on; } // (the clouds' shade comes with the sun's shadows, world/cloudshade.js: without it they stood bright among the darkened trees that are grown one by one)
}
let had = 0; const from = new THREE.Vector2(); // (how many rows of the land were read beforehand, and from where)
/** Before they are wanted: the cards, their shader, and `n` times a few rows of the land. True once all is there. (Taxied away from where it was read, on the ground: read anew.) */
function ready(n) {
  if (tier < 0) { build(); if (tier < 0) return false; }
  const { x, z } = camera.position, { step } = TIERS[tier];
  if (had >= SIZE && !aloft() && Math.hypot(x - from.x, z - from.y) > step * 8) had = 0;
  if (!had) from.set(x, z);
  for (; n > 0 && had < SIZE; n--, had += ROWS) readRows(x, z, step);
  return had >= SIZE;
}
/** Once a frame: from how far off these woods stand, and the land under them. */
function update(dt) {
  // (the trees grown one by one reach so far; at speed these come in to your feet, and go back out once the real ones are there again)
  const real = (woodsU.value || WILD.load) * 0.86, back = !swift() && air.since < 12 && (air.since < 2.5 || farWoodsStats().waiting > 0), want = swift() || back ? 0 : real, was = on;
  if (!on) near = aloft() ? real : 1e5; else near = want < near ? damp(near, want, 2.2, dt) : Math.min(want, near + dt * Math.max(60, real * 0.35));
  const up = aloft() || back || (on && near < real - 1);
  // (nobody saw it coming, as when you glide off a cliff: then they come half a second later)
  if (on) on = up; else if (up) on = ready(4); else if (ride.on && ride.kind.flies) ready(1); else had = 0;
  if (on !== was) { if (on) near = Math.min(near, real); else had = 0; meshes.forEach((m) => { m.visible = on; }); groundU.woods.value.set(woodsU.value || WILD.load, woodsU.value ? 0.5 : 1); }
  if (!on) return; skyU.from.value = near; { const k = 1 - near / real; groundU.woods.value.set(woodsU.value || WILD.load, (woodsU.value ? 0.5 : 1) + (woodsU.value ? 0.4 : 0) * k); }
  const n = 1 + Math.min(2, Math.floor(air.v / 90)); for (let i = 0; i < n; i++) readRows(camera.position.x, camera.position.z, TIERS[tier].step);
}
let begun = false;
export function initSkyWoods() { if (begun) return; begun = true; hooks.frame.push((dt) => update(dt)); onQualityChange(() => { if (tierNow() !== tier) { on = false; tier = -1; had = 0; for (const m of meshes) m.visible = false; } }); }
/** For tests: are they drawn, from how far off, and how many places a tree could stand in are looked at. */
export const skyWoodsView = () => ({ on, near: Math.round(near), tier, copies: meshes.reduce((n, m) => n + m.userData.copies, 0), drawn: meshes.reduce((n, m) => n + m.geometry.instanceCount, 0), landReach: landReach() });
