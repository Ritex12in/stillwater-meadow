// The meadow's plants and rocks built from Quaternius' Stylized Nature MegaKit (CC0), when it
// loaded. Placement stays with vegetation.js; this file only supplies shapes and materials, plus
// the undergrowth (bushes, ferns, clover, mushrooms), which draws from its own random stream so
// it can never move a tree or a flower.
import * as THREE from 'three';
import { lerp, smooth } from '../core/math.js';

import { std, col, weatherize, addWind, bothSides, instancedVariants, lodSet, slotSet, cutoutDepth, treeWarp, softEdges, edgeOn, leafLight, windowed, neonAtNight, blossomGlow, pinkOf, neonU, underSnow } from '../core/materials.js';
import { kit, fit } from '../core/assets.js';
import { variantAt } from './detail.js';
import { world } from '../core/state.js';
import { moistAt, dryOf } from '../core/shape.js';
import { GROWN, KINDS } from './newtrees.js';
import { blossomSpray, blossomBonsai } from './blossomtrees.js';
import { twigCards, bareInWinter, bareShade } from '../core/bare.js';
import { onQualityChange } from '../systems/quality.js';

export const KIT_GRASS_FADE = [6, 22];   // detailed grass thins out from near you; the light tufts fill in
export const KIT_FLOWER_FADE = [26, 54];
const UNDERGROWTH_FADE = [40, 55];
const FAR_KEEP = 0.4; // share of leaf cards a far tree keeps
const ROCK_SLOTS = 96; // how many wild boulders of one shape can be drawn at once

const tex = (n) => kit.tex[n];
/** Tree crowns: the leaf material, swaying a little at the top and rustling as gusts pass; between the camera and you it opens. `open`: a crown of single sprays (world/proctrees.js openCrown), that lie flat, so what you see from the ground is their undersides: lit as the crown is lit there, and not as if they faced the ground. */
export const crownStd = (map, open = false) => { const mat = weatherize(addWind(std('#ffffff', { map, alphaTest: 0.5, side: THREE.DoubleSide, flatShading: false, vertexColors: true }), 0.0022, null, null, 0.07), 'std'); return windowed(leafLight(softEdges(open ? roundLit(edgeOn(mat)) : mat))); };
/** Their trunks: they open too, or you stand hidden behind the very tree whose leaves have made way. */
export const barkStd = (map) => windowed(weatherize(std('#ffffff', { map, flatShading: false, vertexColors: true }), 'std'));
/** Snow on needles lies on the upper side of a spray, the more the higher it is on its crown; from below you still see green. (By the crown's round shape alone, a pine in deep snow was one white cloud.) `pads`: on the cloud pine's pads the sprays that stand up (the lower half of its picture) carry it on their tips. */
function snowOnTop(mat, pads = false) {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey() + '|snowtop' + (pads ? 'pads' : ''), up = 'inverseTransformDirection(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), viewMatrix).y';
  const lies = pads ? 'mix(smoothstep(-0.1, 0.5, ' + up + '), smoothstep(0.35, 0.95, 2.0 - 2.0 * vUv.y + 0.4 * step(0.0, ' + up + ')), step(0.5, vUv.y))' : 'smoothstep(0.22, 0.74, wN.y * 0.55 + 0.45 * ' + up + ')';
  mat.onBeforeCompile = (sh, r) => { prev.call(mat, sh, r); sh.fragmentShader = sh.fragmentShader.replace('smoothstep(0.3, 0.75, wN.y)', lies); };
  mat.customProgramCacheKey = () => key; return mat;
}
/** Leaves lit by the roundness they make together, seen from either side: three turns the normal of a card's back round, and half the leaves of a bush in full sun were black. */
function roundLit(mat) {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => { prev.call(mat, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal); geometryNormal = normal;'); };
  mat.customProgramCacheKey = () => key + '|round'; return mat;
}
const pieces = (name) => kit.models[name];
const first = (parts, re) => Object.entries(parts).find(([k]) => re.test(k))[1];
/** The kit keeps wind weights in its vertex colours; give small plants a root-to-tip shade instead. */
function shadeByHeight(geo, lo, hi) {
  const p = geo.attributes.position, c = geo.attributes.color, top = geo.boundingBox.max.y || 1;
  for (let i = 0; i < p.count; i++) { const v = lerp(lo, hi, Math.max(0, p.getY(i)) / top); c.setXYZ(i, v, v, v); }
  c.needsUpdate = true;
  return upNormals(geo);
}
/** Thin blades and leaves lit evenly from above (as the hand-built grass is), not edge-on dark. */
function upNormals(geo) {
  const n = geo.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  n.needsUpdate = true;
  return geo;
}
/** Leafy clumps lit like a ball, so the cards read as one soft mass. */
export function roundNormals(geo) {
  const p = geo.attributes.position, n = geo.attributes.normal, c = new THREE.Vector3(), v = new THREE.Vector3();
  geo.boundingBox.getCenter(c);
  for (let i = 0; i < p.count; i++) { v.set(p.getX(i) - c.x, (p.getY(i) - c.y) * 0.7 + 0.3, p.getZ(i) - c.z).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  n.needsUpdate = true;
  return geo;
}

// ───────────── trees ─────────────
// Far trees are the same models, thinned: the crown keeps a share of its leaf cards, each grown
// so the crown stays as full, and the trunk keeps only what shows below and through the leaves.
// Same textures and material as up close, so a tree doesn't change look when it switches.
function subset(geo, keepTri, move) {
  const idx = geo.index.array, src = geo.attributes, out = new THREE.BufferGeometry();
  const tris = [];
  for (let t = 0; t < idx.length / 3; t++) if (keepTri(t)) tris.push(t);
  const remap = new Map(), order = [];
  const index = [];
  tris.forEach((t) => { for (let k = 0; k < 3; k++) { const v = idx[t * 3 + k]; if (!remap.has(v)) { remap.set(v, order.length); order.push(v); } index.push(remap.get(v)); } });
  for (const name of ['position', 'normal', 'uv', 'color']) {
    const a = src[name];
    if (!a) continue;
    const arr = new Float32Array(order.length * a.itemSize);
    order.forEach((v, i) => { for (let c = 0; c < a.itemSize; c++) arr[i * a.itemSize + c] = a.array[v * a.itemSize + c]; });
    out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
  }
  out.setIndex(index);
  if (move) move(out.attributes.position, order);
  out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}
/** For what hangs (core/materials.js treeWarp `hung`): how far each corner of a card is below the card's top. */
function hanging(geo) {
  const p = geo.attributes.position, idx = geo.index.array, drop = new Float32Array(p.count);
  for (const tris of pieces3(geo, false)) { const own = new Set(tris.flatMap((t) => [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]])); let top = -Infinity; own.forEach((v) => { top = Math.max(top, p.getY(v)); }); own.forEach((v) => { drop[v] = top - p.getY(v); }); }
  geo.setAttribute('drop', new THREE.BufferAttribute(drop, 1)); return geo;
}
/**
 * The separate pieces of a model (leaf cards, or trunk and branches), as triangle lists.
 * `weld` also joins vertices that share a position (split only for their texture seams).
 */
function pieces3(geo, weld) {
  const idx = geo.index.array, p = geo.attributes.position, parent = new Int32Array(p.count).map((_, i) => i);
  const find = (v) => { while (parent[v] !== v) v = parent[v] = parent[parent[v]]; return v; };
  if (weld) {
    const at = new Map();
    for (let i = 0; i < p.count; i++) {
      const k = Math.round(p.getX(i) * 1e4) + ',' + Math.round(p.getY(i) * 1e4) + ',' + Math.round(p.getZ(i) * 1e4);
      if (at.has(k)) parent[find(i)] = find(at.get(k)); else at.set(k, i);
    }
  }
  for (let t = 0; t < idx.length; t += 3) { const a = find(idx[t]); parent[find(idx[t + 1])] = a; parent[find(idx[t + 2])] = a; }
  const byRoot = new Map();
  for (let t = 0; t < idx.length / 3; t++) { const r = find(idx[t * 3]); if (!byRoot.has(r)) byRoot.set(r, []); byRoot.get(r).push(t); }
  return [...byRoot.values()];
}
function farLeaves(leaf, keep) {
  const list = pieces3(leaf, false), p = leaf.attributes.position, idx = leaf.index.array;
  const grow = 1 / Math.sqrt(keep); // same total leaf area
  const kept = new Set(), centre = new Map();
  list.forEach((tris, i) => {
    if (((i * 2654435761) >>> 0) / 4294967296 >= keep) return;
    const c = new THREE.Vector3(), seen = new Set();
    tris.forEach((t) => { for (let k = 0; k < 3; k++) { const v = idx[t * 3 + k]; if (!seen.has(v)) { seen.add(v); c.x += p.getX(v); c.y += p.getY(v); c.z += p.getZ(v); } } });
    c.divideScalar(seen.size);
    tris.forEach((t) => { kept.add(t); for (let k = 0; k < 3; k++) centre.set(idx[t * 3 + k], c); });
  });
  return subset(leaf, (t) => kept.has(t), (pos, order) => {
    order.forEach((v, i) => {
      const c = centre.get(v);
      pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * grow, c.y + (pos.getY(i) - c.y) * grow, c.z + (pos.getZ(i) - c.z) * grow);
    });
  });
}
/**
 * The trunk (one piece in these models) and its `boughs` biggest branches. Leafy crowns are
 * airy, so a few boughs show through them; a pine's are hidden by its needles.
 */
function farBark(bark, boughs) {
  const list = pieces3(bark, true).sort((a, b) => b.length - a.length).slice(0, 1 + boughs);
  const kept = new Set(list.flat());
  return subset(bark, (t) => kept.has(t));
}

/**
 * Which kind of tree stands at a spot: broad pines or slender ones; the others common trees,
 * maples, birches or airy "normal" trees; blossom trees are cherries. Decided by a fixed hash of where it stands, so a tree is the same every visit.
 */
export function treeFamily(t) {
  if (t.type === 'pine') return kit.models.PineTree_1 && variantAt(t.x, t.z, 100, 16) < 40 ? 'slimpine' : 'pine';
  if (t.type === 'blossom') return 'blossom';
  if (!kit.models.MapleTree_1) return 'common';
  const h = variantAt(t.x, t.z, 100, 13);
  return h < 30 ? 'common' : h < 56 ? 'maple' : h < 76 ? 'birch' : kit.models.NormalTree_1 ? 'normal' : 'common';
}
/** The wild cherries' shape (world/blossomtrees.js wildCherry): a broad, low dome on a stout trunk (the owner's meadow picture, 2026-12-04: "cherry blossom looks
 * better in AI generated image"). `tall`: their height as a share of what it was before that; their petals fall by it (world/cherrypetals.js). */
export const CHERRY = { wide: 1.32, tall: 0.86 };
/**
 * A blossom crown lit as a mass, not card by card: deeper rose underneath and inside it, toward a white blush on top where the
 * sun is (by each card's height in the crown, from `lo` to `hi` m). The owner's meadow picture has its cherries so. A spray that turns its edge to you
 * goes sooner than a leaf does: seen aslant its flowers were flat scales. `soft`: how much of the way to grey the day takes its colour, `dim`: how much it darkens it (by night neither: it glows), `pale`: how near to white the petals in the light come.
 */
export function crownShade(mat, lo, hi, soft = 0.42, dim = 0.74, pale = 0.36) {
  const prev = mat.onBeforeCompile, baseKey = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.uniforms.uCrownNight = neonU;
    sh.vertexShader = 'varying float vCrownH;\nvarying float vInLight;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vCrownH = clamp((position.y - ${lo.toFixed(2)}) / ${(hi - lo).toFixed(2)}, 0.0, 1.0); vInLight = color.g;`);
    sh.fragmentShader = 'varying float vCrownH;\nvarying float vInLight;\nuniform float uCrownNight;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.a *= smoothstep(0.14, 0.44, abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), normalize(vViewPosition))));
      diffuseColor.rgb *= mix(vec3(0.94, 0.88, 0.91), vec3(1.0), smoothstep(0.0, 0.8, vCrownH));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3333))), ${soft.toFixed(3)} * ${pinkOf('diffuseColor')} * (1.0 - uCrownNight)) * ${dim.toFixed(3)}; // (the pinks softer by day; at night the glow, core/materials.js blossomGlow, keeps the owner's pink)
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))) * vec3(1.0, 0.93, 1.0), 0.22 * smoothstep(0.55, 1.0, vCrownH) + ${pale.toFixed(3)} * smoothstep(0.55, 1.0, texelColor.g * vInLight)); // (and the petals paler toward their tips, deeper at the heart and where one lies in another's shade)`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * 0.12 * (1.0 - uCrownNight); // (a little light of its own, as the great cherries have: the side away from the sun, on the sky's light alone, was a muddy mauve-brown)`).replace('#include <fog_fragment>', `{
        // (the sunlit side held below white in its own hue: the lifted pink's red passed 1 in the sun, the rest followed it and the lit half of the crown went white)
        gl_FragColor.rgb = max(gl_FragColor.rgb, diffuseColor.rgb * 0.88 * (1.0 - uCrownNight)); // (and in its own shade never below a rose: there it went brown with the sky's light; by day: at night it made the crown one flat pink)
        float cm = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));
        if (cm > 0.86) gl_FragColor.rgb *= (0.86 + 0.12 * (1.0 - exp(-(cm - 0.86) / 0.12))) / cm;
      }
      #include <fog_fragment>`);
  };
  mat.customProgramCacheKey = () => baseKey + '|crownshade' + [lo, hi, soft, dim, pale].map((v) => v.toFixed(2)).join('-');
  return mat;
}
/** The crown of a blossom tree that stands by itself at its own size (the great cherry of the shrine, the old ones of the hearts): sprays of the colour `color`, lifted as every blossom is, light from `lo` to `hi` m. */
export function loneCrown(color, lo, hi) {
  const mat = weatherize(addWind(std('#ffffff', { map: blossomSpray(), alphaTest: 0.5, side: THREE.DoubleSide, flatShading: false, vertexColors: true }), 0.0007, null, null, 0.12), 'std');
  mat.color.set(color).multiply(new THREE.Color(1.5, 1.24, 1.34));
  return blossomGlow(crownShade(leafLight(softEdges(roundLit(edgeOn(mat)))), lo, hi, 0.14, 0.82, 0.62), 1.1);
}
/** How tall each family's model stands at scale 1 (the far cards are sized to match). */
export const TREE_HEIGHT = { pine: 6.4, slimpine: 7.6, common: 6.2, blossom: 6.6 * CHERRY.tall, maple: 6.6, birch: 7.4, normal: 6.8, giant: 7.6, willow: 6.0 };
for (const [fam, name] of Object.entries(GROWN)) TREE_HEIGHT[fam] = KINDS[name].h; // (the kinds grown from code since: world/newtrees.js)

/**
 * Kit trees in place of the hand-built ones. `lists` holds four lists of trees: `pines` and
 * `rounds` (drawn as trunks), and `pineItems` and `roundItems` (the same trees with a colour,
 * drawn as leaves). Returns a handle: the seasons recolour the round crowns through it, and
 * `setItems(lists)` swaps in new lists as trees stream in and out.
 */
export function kitTrees(lists, lod) {
  const sets = [];
  const tag = (l) => { for (const k in l) l[k].forEach((t) => { if (!t.family) t.family = treeFamily(t); }); };
  tag(lists);
  // (leaf lists carry colours; trunk lists don't)
  let wood = null; // (each kind's trunks are made just before its crowns)
  const lodSetOf = (near, far, mat, role, kind, o) => { if (role === 'rounds') wood = [...near, ...far]; if (role === 'roundItems') { [...near, ...far].forEach((g, i) => twigCards(g, wood[i])); bareInWinter(mat); bareShade(o.depthMat); } const set = lodSet(near, far, mat, lists[role], kind, Object.assign({ colored: /Items$/.test(role) }, o)); sets.push([role, set]); return set; };
  const pineModels = [1, 2, 3, 4, 5].map((i) => fit(pieces('Pine_' + i), 6.4, 0.15));
  const roundModels = [1, 2, 3, 4, 5].map((i) => fit(pieces('CommonTree_' + i), 6.2, 0.15));
  const bark = barkStd(tex('pine_bark'));
  const pineLeaf = snowOnTop(crownStd(tex('pine_leaves'), true)), roundLeaf = treeWarp(crownStd(tex('common_leaves'), true));
  // broadleaf trees each take their own shape (treeWarp): bark, leaves and both shadows bent alike
  const warpedBark = (map) => treeWarp(barkStd(map));
  const barkDepth = () => treeWarp(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
  const leafDepth = (map) => treeWarp(cutoutDepth(map));
  const meadow = !!kit.models.MapleTree_1, slim = !!kit.models.PineTree_1;
  const pineKind = (t) => (t.family === 'pine' ? variantAt(t.x, t.z, 5, 3) : -1), roundKind = (t) => variantAt(t.x, t.z, 5, 8);
  const pl = pineModels.map((m) => first(m, /Leaves/)), rl = roundModels.map((m) => first(m, /Leaves/));
  const pb = pineModels.map((m) => first(m, /Bark/)), rb = roundModels.map((m) => first(m, /Bark/));
  const L = Object.assign({}, lod, { lift: 3.2, radius: 4 });
  lodSetOf(pb, pb.map((b) => farBark(b, 0)), bark, 'pines', pineKind, L);
  lodSetOf(pl, pl.map((l) => farLeaves(l, FAR_KEEP)), pineLeaf, 'pineItems', pineKind, Object.assign({}, L, { depthMat: cutoutDepth(tex('pine_leaves')) }));
  // the round trees are a mix of three families (by a fixed hash, so nothing moves): the kit's
  // the common trees, and the blossom trees, which are cherries; the other kinds come after them
  const commonKind = (t) => (t.family === 'common' ? roundKind(t) : -1), blossomKind = (t) => (t.type === 'blossom' && t.family !== 'bonsai' ? variantAt(t.x, t.z, 5, 9) : -1);
  lodSetOf(rb, rb.map((b) => farBark(b, 6)), warpedBark(tex('common_bark')), 'rounds', commonKind, Object.assign({}, L, { depthMat: barkDepth() }));
  const common = lodSetOf(rl, rl.map((l) => farLeaves(l, FAR_KEEP)), roundLeaf, 'roundItems', commonKind, Object.assign({}, L, { depthMat: leafDepth(tex('common_leaves')) }));
  // (the wild cherries, grown from code, each with a far form of its own: world/blossomtrees.js wildCherry)
  const cherry = (re, name = 'CherryTree_') => [1, 2, 3, 4, 5].map((i) => first(pieces(name + i), re)), tl = cherry(/Leaves/), crownBox = new THREE.Box3(); tl.forEach((g) => crownBox.union(g.boundingBox));
  lodSetOf(cherry(/Bark/), cherry(/Bark/, 'CherryFar_'), warpedBark(tex('cherry_bark')), 'rounds', blossomKind, Object.assign({}, L, { depthMat: barkDepth() }));
  const blossom = lodSetOf(tl, cherry(/Leaves/, 'CherryFar_'), blossomGlow(crownShade(treeWarp(crownStd(blossomSpray(), true)), crownBox.min.y + 0.3, crownBox.max.y), 1.35), 'roundItems', blossomKind, Object.assign({}, L, { depthMat: leafDepth(blossomSpray()) }));
  const crowns = [common, blossom];
  // (blossom trees in a bonsai's shape, world/blossomtrees.js blossomBonsai: whole wild stands of them, world/wilds.js standAt.
  // Their far form is their own Low form: no twigs, and fewer, larger blossom cards, which keep a pad one mass of colour far off.
  // Their bark is the generator's own, the sample's warm brown: under the kit's twisted bark the trunks were near black)
  {
    const bon = [0, 1, 2, 3, 4].map((i) => blossomBonsai(i)), bonFar = [0, 1, 2, 3, 4].map((i) => blossomBonsai(i, true));
    const bonKind = (t) => (t.family === 'bonsai' ? variantAt(t.x, t.z, 5, 61) : -1), box = new THREE.Box3(); bon.forEach((m) => box.union(m.blossom.boundingBox));
    lodSetOf(bon.map((m) => m.bark), bonFar.map((m) => m.bark), warpedBark(bon[0].barkTex), 'rounds', bonKind, Object.assign({}, L, { depthMat: barkDepth() }));
    crowns.push(lodSetOf(bon.map((m) => m.blossom), bonFar.map((m) => m.blossom), blossomGlow(crownShade(treeWarp(crownStd(blossomSpray(), true)), box.min.y + 0.3, box.max.y), 1.35), 'roundItems', bonKind, Object.assign({}, L, { depthMat: leafDepth(blossomSpray()) })));
  }
  if (meadow) {
    // maples (broad, spreading), birches (tall, white-barked) and light, airy common trees
    const fams = [['MapleTree_', 6.6, 'maple', 14], ['BirchTree_', 7.4, 'birch', 15]];
    if (kit.models.NormalTree_1) fams.push(['NormalTree_', 6.8, 'normal', 17]);
    if (kit.models.GiantTree_1) fams.push(['GiantTree_', 7.6, 'giant', 18], ['WillowTree_', 6.0, 'willow', 19]); // (the biomes' own: core/biome.js)
    fams.forEach(([prefix, h, fam, salt]) => {
      const models = [1, 2, 3, 4, 5].map((i) => fit(pieces(prefix + i), h, 0.15));
      const ml = models.map((m) => first(m, /Leaves/)), mb = models.map((m) => first(m, /Bark/));
      const kind = (t) => (t.family === fam ? variantAt(t.x, t.z, 5, salt) : -1);
      lodSetOf(mb, mb.map((b) => farBark(b, 6)), warpedBark(tex(fam + '_bark')), 'rounds', kind, Object.assign({}, L, { depthMat: barkDepth() }));
      crowns.push(lodSetOf(ml, ml.map((l) => farLeaves(l, FAR_KEEP)), treeWarp(crownStd(tex(fam + '_leaves'), true)), 'roundItems', kind, Object.assign({}, L, { depthMat: leafDepth(tex(fam + '_leaves')) })));
    });
  }
  if (kit.models.Oak_1) {
    // the kinds grown from code since (world/newtrees.js GROWN; world/wilds.js says where each grows): each its
    // own bark and leaves like the meadow's broadleaves, the cloud pine with the pines, the wisteria's hanging
    // flowers a set of their own in their own violet, the dead tree bare
    Object.entries(GROWN).forEach(([fam, name], k) => {
      const K = KINDS[name], models = [1, 2, 3, 4, 5].map((i) => fit(pieces(name + '_' + i), K.h, 0.15)), pine = fam === 'cloudpine';
      const kind = (t) => (t.family === fam ? variantAt(t.x, t.z, 5, 40 + k) : -1), mb = models.map((m) => first(m, /Bark/));
      if (pine) lodSetOf(mb, mb.map((b) => farBark(b, 0)), barkStd(tex(fam + '_bark')), 'pines', kind, L);
      else lodSetOf(mb, mb.map((b) => farBark(b, 6)), warpedBark(tex(fam + '_bark')), 'rounds', kind, Object.assign({}, L, { depthMat: barkDepth() }));
      if (!K.bare) {
        const ml = models.map((m) => first(m, /Leaves/));
        if (pine) lodSetOf(ml, ml.map((l) => farLeaves(l, FAR_KEEP)), snowOnTop(crownStd(tex(fam + '_leaves'), true), true), 'pineItems', kind, Object.assign({}, L, { depthMat: cutoutDepth(tex(fam + '_leaves')) }));
        else crowns.push(lodSetOf(ml, ml.map((l) => farLeaves(l, FAR_KEEP)), treeWarp(crownStd(tex(fam + '_leaves'), true)), 'roundItems', kind, Object.assign({}, L, { depthMat: leafDepth(tex(fam + '_leaves')) })));
      }
      if (K.hang) {
        const mf = models.map((m) => hanging(first(m, /Flowers/))), mat = treeWarp(crownStd(tex(fam + '_flowers'), true), true);
        mat.color.set(K.flowers);
        lodSetOf(mf, mf.map((f) => hanging(farLeaves(f, FAR_KEEP))), mat, 'rounds', kind, Object.assign({}, L, { depthMat: treeWarp(cutoutDepth(tex(fam + '_flowers')), true) }));
      }
    });
  }
  if (slim) {
    // the slender pines: their own bark and needles, green from the pine palette like the others
    const models = [1, 2, 3, 4, 5].map((i) => fit(pieces('PineTree_' + i), 7.6, 0.15));
    const sl = models.map((m) => first(m, /Leaves/)), sb = models.map((m) => first(m, /Bark/));
    const kind = (t) => (t.family === 'slimpine' ? variantAt(t.x, t.z, 5, 18) : -1);
    lodSetOf(sb, sb.map((b) => farBark(b, 0)), barkStd(tex('slimpine_bark')), 'pines', kind, L);
    lodSetOf(sl, sl.map((l) => farLeaves(l, FAR_KEEP)), snowOnTop(crownStd(tex('slimpine_leaves'), true)), 'pineItems', kind, Object.assign({}, L, { depthMat: cutoutDepth(tex('slimpine_leaves')) }));
  }
  // one handle for the seasons, whichever set draws each tree
  return {
    get count() { return lists.roundItems.length; },
    material: roundLeaf, bares: true, // (its crowns can stand bare in winter: core/bare.js)
    setColorAt(i, c) { crowns.forEach((h) => h.setColorAt(i, c)); },
    commit() {},
    set visible(v) { crowns.forEach((h) => { h.visible = v; }); },
    setItems(next) { lists = next; tag(lists); sets.forEach(([role, set]) => set.setItems(lists[role])); },
    /** The parts one tree is drawn with, trunk and crown (core/materials.js formOf). */
    formsOf(t) { if (!t.family) t.family = treeFamily(t); return sets.filter(([role]) => /^pine/.test(role) === (t.type === 'pine')).map(([, set]) => set.formOf(t)).filter(Boolean); },
    /** Draw one tree leaning for a moment, or as it stands again (core/materials.js lean). */
    lean(t, m16) { sets.forEach(([, set]) => set.lean(t, m16)); },
    get dropped() { return sets.reduce((a, [, set]) => a + set.dropped, 0); },
  };
}

// ───────────── rocks ─────────────
/** How damp the country you stand in is, for the moss on the boulders' tops (main.js sets it from the moods: none in the desert). */
export const mossU = { value: 1 };
/**
 * Moss on the boulders' tops (docs/beauty-and-discovery.md step A; the owner's pictures have every stone green-topped):
 * a soft green on the faces that look up, broken by a world-space noise, as much as the country is damp. Applied
 * before the weather, so snow still lies over it.
 */
function mossTop(mat) {
  const prev = mat.onBeforeCompile, baseKey = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(mat, sh, r);
    sh.uniforms.uMoss = mossU;
    sh.vertexShader = 'varying vec3 vMossW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      {
        vec4 mw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mw = instanceMatrix * mw;
        #endif
        vMossW = (modelMatrix * mw).xyz;
      }`);
    sh.fragmentShader = 'uniform float uMoss;\nvarying vec3 vMossW;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec3 mN = inverseTransformDirection(normalize(vNormal), viewMatrix);
        float mn = sin(vMossW.x * 1.7 + sin(vMossW.z * 2.3)) * sin(vMossW.z * 1.9 + vMossW.y * 2.1) * 0.5 + 0.5;
        float moss = smoothstep(0.35, 0.8, mN.y + (mn - 0.5) * 0.5) * uMoss;
        // (it lies in tufts, darker between them, and the stone's own light and dark show through. It was one flat green, the grass's own: a small stone in the grass looked like a lump of green glass)
        vec2 mq = vMossW.xz * 9.0 + vMossW.y * 5.0, mi = floor(mq), mf = fract(mq); mf = mf * mf * (3.0 - 2.0 * mf); vec4 mh = fract(sin(vec4(dot(mi, vec2(12.99, 78.23)), dot(mi + vec2(1.0, 0.0), vec2(12.99, 78.23)), dot(mi + vec2(0.0, 1.0), vec2(12.99, 78.23)), dot(mi + 1.0, vec2(12.99, 78.23)))) * 437.585);
        float tuft = mix(mix(mh.x, mh.y, mf.x), mix(mh.z, mh.w, mf.x), mf.y), stone = clamp(dot(diffuseColor.rgb, vec3(0.45)), 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.35, 0.14) * (0.45 + tuft * 0.6 + stone * 0.55), clamp(moss * (0.35 + tuft * 0.95), 0.0, 0.88));
        #ifdef SNOW_AMOUNT
        // (the stone's own picture is olive with what grows on it: under the snow that is gone, and it is grey, or as the rock of the land is)
        vec3 land = diffuse;
        #ifdef USE_COLOR
        land *= vColor;
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) * vec3(1.1, 1.14, 1.22) * land / max(dot(land, vec3(0.3, 0.59, 0.11)), 0.02), 0.85 * smoothstep(0.25, 0.8, SNOW_AMOUNT));
        #endif
      }`);
  };
  mat.customProgramCacheKey = () => baseKey + '|moss';
  return mat;
}
/** The boulders' shapes and materials, and the slots the wilds' boulders are drawn from (world/wilds.js fills them as you walk). */
export function kitRocks() {
  const geos = [1, 2, 3].map((i) => first(fit(pieces('Rock_Medium_' + i), 1.45), /Rock/));
  const mat = weatherize(mossTop(std('#ffffff', { map: tex('rocks'), flatShading: false })), 'std');
  const wildMedium = slotSet(geos, mat, ROCK_SLOTS, { cast: true, colored: true });
  // with the meadow pack, half the rocks are its light, craggy boulders
  const meadow = !!kit.models.Rock_1;
  const pick = (r) => (meadow ? variantAt(r.x, r.z, 8, 11) : variantAt(r.x, r.z, 3, 11));
  const WIDE = [1, 1, 1, 0.44, 0.565, 0.4, 0.235, 0.465]; // (half the breadth of each shape: the crags are narrow, and you can go up to them)
  const wildCrag = meadow ? slotSet([1, 2, 3, 4, 5].map((i) => first(fit(pieces('Rock_' + i), 1.2), /Rock/)), weatherize(mossTop(std('#ffffff', { map: tex('crag'), flatShading: false })), 'std'), ROCK_SLOTS, { cast: true, colored: true }) : null;
  world.setWildRocks = (list) => {
    // (they are pieces of the land's own rock: the tint the season gives the ground is theirs too, one colour for both. Grey blocks lay about in orange country)
    if (world.terrain && mat.color !== world.terrain.material.color) { mat.color = world.terrain.material.color; if (wildCrag) wildCrag.material.color = mat.color; }
    for (const r of list) {
      if (r.shape !== undefined) continue;
      // (decided once per rock: which shape, and that shape's own proportions and brightness;
      //  the rock texture is dark and mossy, so the greys are lifted)
      const p = pick(r);
      r.crag = p >= 3; r.shape = r.crag ? p - 3 : p; r.wide = Math.min(0.95, (WIDE[p] * (r.sx + r.sz)) / (2 * r.s));
      if (r.crag) r.color = r.color.clone().multiplyScalar(1.6);
      else { r.sx *= 0.95; r.sz *= 0.95; r.sy *= 1.2; r.color = r.color.clone().multiplyScalar(2.4); }
      const dry = dryOf(moistAt(r.x, r.z)); if (dry > 0) { r.color.r *= 1 + 0.2 * dry; r.color.b *= 1 - 0.22 * dry; } // (warm sandstone in dry country: world/terrain.js)
    }
    wildMedium.setItems(list, (r) => (r.crag ? -1 : r.shape));
    if (wildCrag) wildCrag.setItems(list, (r) => (r.crag ? r.shape : -1));
    return wildMedium.dropped + (wildCrag ? wildCrag.dropped : 0);
  };
}

// ───────────── grass near you ─────────────
export function kitGrass(blades) {
  const short = shadeByHeight(first(fit(pieces('Grass_Common_Short'), 0.62), /Grass/), 0.5, 1.2), tall = shadeByHeight(first(fit(pieces('Grass_Common_Tall'), 0.8), /Grass/), 0.5, 1.2);
  // (the kit's grass texture is only a palette strip; the meadow's own grass colours do that job)
  world.grassKitMat = bothSides(weatherize(addWind(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.55, KIT_GRASS_FADE), 'lam'));
  // a kit clump is fuller than a light tuft, so it takes the place of only some of them
  const kind = (b) => { const h = variantAt(b.x, b.z, 100, 31); return h < 52 ? 0 : h < 62 ? 1 : -1; };
  instancedVariants([short, tall], world.grassKitMat, blades, kind, { cast: false, cell: 16, far: KIT_GRASS_FADE[1] });
}

// ───────────── two more flower kinds ─────────────
/** Kinds 5 (cup flower) and 6 (yellow bells) come from the kit; their colour is in the texture. */
export const KIT_FLOWER_COLOURS = { 5: col('#e7785c'), 6: col('#f2c53d') };
export function kitFlowerSlots(capacity) {
  const f3 = fit(pieces('Flower_3_Single'), 0.62), f4 = fit(pieces('Flower_4_Single'), 0.6);
  [f3, f4].forEach((m) => Object.values(m).forEach((g) => shadeByHeight(g, 0.7, 1.1)));
  const fade = (m) => softEdges(bothSides(addWind(m, 0.6, KIT_FLOWER_FADE)));
  const leafMat = fade(new THREE.MeshLambertMaterial({ map: tex('leaves'), alphaTest: 0.5, vertexColors: true }));
  const petalMat = softEdges(neonAtNight(bothSides(weatherize(addWind(new THREE.MeshLambertMaterial({ map: tex('flowers'), alphaTest: 0.5, vertexColors: true }), 0.6, KIT_FLOWER_FADE), 'lam'))));
  const kind = (f) => (f.kind >= 5 ? f.kind - 5 : -1);
  return [
    [slotSet([first(f3, /Leaves/), first(f4, /Leaves/)], leafMat, capacity), kind],
    [slotSet([first(f3, /Flowers/), first(f4, /Flowers/)], petalMat, capacity), kind],
  ];
}

// ───────────── undergrowth ─────────────
/**
 * The pack's round shrub, its middle filled. Its leaves lie on cards about an empty ball, all in one flat green: between them one saw the grass behind it, a speckled ball. Now a lump of dark
 * shade stands in it, in the same mesh, drawn first and hiding what is behind (`leaf`: a spot of its picture that is all leaf); the few sprays quite inside that are left out; and each spray has a green
 * of its own, darker the deeper it lies and the nearer to the ground.
 */
function filled(geo, leaf) {
  const c = geo.boundingBox.getCenter(new THREE.Vector3()), R = geo.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(0.5), p = geo.attributes.position, t = geo.attributes.uv, idx = geo.index.array;
  const pos = [], nrm = [], uv = [], col = [], index = [], again = [], v = new THREE.Vector3(), rnd = (k) => { const h = Math.sin(k * 127.1 + 11.7) * 43758.5453; return h - Math.floor(h); };
  const put = (u, w, shade, warm) => { pos.push(v.x, v.y, v.z); uv.push(u, w); col.push(shade * (1 + 0.1 * warm), shade, shade * (1 - 0.16 * warm)); v.sub(c); v.y = v.y * 0.7 + 0.3 * R.y; v.normalize(); nrm.push(v.x, v.y, v.z); return pos.length / 3 - 1; };
  const low = (y) => lerp(0.62, 1, smooth(c.y - R.y * 0.75, c.y + R.y * 0.35, y));
  const ball = new THREE.IcosahedronGeometry(1, 2).attributes.position;
  for (let i = 0; i < ball.count; i++) { v.fromBufferAttribute(ball, i); const lump = 0.49 + 0.05 * Math.sin(v.x * 5 + 1) * Math.sin(v.y * 4 + 2) + 0.05 * Math.sin(v.z * 6 + v.x * 3); v.multiply(R).multiplyScalar(lump).add(c); index.push(put(leaf[0] + 0.004 * (i % 3), leaf[1] + 0.004 * (i % 2), 0.5 * low(v.y), 0)); }
  pieces3(geo, false).forEach((tris, k) => {
    const own = [...new Set(tris.flatMap((q) => [idx[q * 3], idx[q * 3 + 1], idx[q * 3 + 2]]))], out = own.map((i) => v.fromBufferAttribute(p, i).sub(c).divide(R).length()); if (Math.max(...out) < 0.5) return;
    const tone = 0.9 + 0.24 * rnd(k), warm = rnd(k + 500) - 0.35, at = new Map(); own.forEach((i, n) => { v.fromBufferAttribute(p, i); at.set(i, put(t.getX(i), t.getY(i), tone * lerp(0.54, 1.14, smooth(0.42, 0.84, out[n])) * low(v.y), warm)); });
    for (const q of tris) index.push(at.get(idx[q * 3]), at.get(idx[q * 3 + 1]), at.get(idx[q * 3 + 2]));
    // (its leaves are thin toward the ground, on one side most: there each spray stands a second time, a little less than half way round)
    const mean = own.reduce((s, i) => s + p.getY(i), 0) / own.length; if (mean > c.y + R.y * 0.3) return; const cs = Math.cos(2.5), sn = Math.sin(2.5), too = new Map();
    own.forEach((i, n) => { v.fromBufferAttribute(p, i).sub(c); v.set(v.x * cs + v.z * sn, v.y, v.z * cs - v.x * sn).add(c); too.set(i, put(t.getX(i), t.getY(i), (1.94 - tone) * lerp(0.54, 1.14, smooth(0.42, 0.84, out[n])) * low(v.y), 0.3 - warm)); });
    for (const q of tris) again.push(too.get(idx[q * 3]), too.get(idx[q * 3 + 1]), too.get(idx[q * 3 + 2]));
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.userData.less = index.length; g.setIndex(index.concat(again)); // (on Low without those that stand a second time)
  g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}
/** Each leaf a little rounded: lighter in its middle, darker toward its edge, where the next one lies on it. Their picture is one flat grey; how far a spot is from the edge is read from the small, blurred copies of its own outline. */
function leafRelief(mat) {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => { prev.call(mat, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 lx = dFdx(vUv) * 512.0, ly = dFdy(vUv) * 512.0; float fine = 1.0 - smoothstep(0.5, 2.5, 0.5 * log2(max(max(dot(lx, lx), dot(ly, ly)), 1e-6)));
        diffuseColor.rgb *= mix(0.94, mix(0.66, 1.12, smoothstep(0.35, 0.95, texture2D(map, vUv, 3.6).a)), fine); }`); };
  mat.customProgramCacheKey = () => key + '|relief'; return mat;
}
/**
 * Make the undergrowth's shapes and the slots it is drawn from: bushes (some in flower), ferns,
 * clover and mushrooms. world/wilds.js decides what grows in each square of land and refills
 * these for the squares closest to you.
 */
export function buildUndergrowth() {
  const wind = (m, k) => addWind(m, k, UNDERGROWTH_FADE);
  const bushPlain = filled(first(fit(pieces('Bush_Common'), 1.0, 0.1), /Leaves/), [0.44, 0.64]);
  const bushFl = fit(pieces('Bush_Common_Flowers'), 1.0, 0.1);
  Object.values(bushFl).forEach(roundNormals);
  const leafMat = (map) => roundLit(leafLight(softEdges(edgeOn(leafRelief(weatherize(wind(std('#ffffff', { map, alphaTest: 0.5, side: THREE.DoubleSide, flatShading: false, vertexColors: true }), 0.05), 'std'))))));
  // (petals, ferns, clover and mushrooms lie under the snow where there is any: core/materials.js underSnow)
  const bloom = underSnow(softEdges(neonAtNight(bothSides(wind(new THREE.MeshLambertMaterial({ map: tex('flowers'), alphaTest: 0.5, vertexColors: true }), 0.05)), 0.8)));
  const leafy = underSnow(softEdges(bothSides(wind(new THREE.MeshLambertMaterial({ map: tex('leaves'), alphaTest: 0.5, vertexColors: true }), 0.3))));
  const leafyNear = underSnow(softEdges(bothSides(addWind(new THREE.MeshLambertMaterial({ map: tex('leaves'), alphaTest: 0.5, vertexColors: true }), 0.3, [22, 32]))));
  const shroomMat = underSnow(wind(std('#ffffff', { map: tex('mushrooms'), flatShading: false }), 0));
  // the two bushes are laid out on different leaf textures
  const wild = {
    bushes: slotSet([bushPlain], leafMat(tex('leaves_bush')), 480, { cast: true, colored: true, depthMat: cutoutDepth(tex('leaves_bush')) }),
    bloomLeaves: slotSet([filled(first(bushFl, /Leaves/), [0.42, 0.59])], leafMat(tex('leaves_round')), 200, { cast: true, colored: true, depthMat: cutoutDepth(tex('leaves_round')) }),
    bloomFlowers: slotSet([first(bushFl, /Flowers/)], bloom, 200),
    ferns: slotSet([shadeByHeight(first(fit(pieces('Fern_1'), 0.45), /Leaves/), 0.6, 1.1)], leafy, 900),
    clover: slotSet([shadeByHeight(first(fit(pieces('Clover_1'), 0.3), /Leaves/), 0.6, 1.1)], leafyNear, 300),
    shrooms: slotSet([first(fit(pieces('Mushroom_Common'), 0.22), /Mushroom/)], shroomMat, 520),
  };
  onQualityChange((o) => { for (const s of [wild.bushes, wild.bloomLeaves]) { const g = s.meshes[0].geometry; g.setDrawRange(0, o.grass < 0.65 ? g.userData.less : Infinity); } });
  world.setWildUndergrowth = (list) => {
    wild.bushes.setItems(list.bushes, (b) => (b.flowers ? -1 : 0));
    wild.bloomLeaves.setItems(list.bushes, (b) => (b.flowers ? 0 : -1));
    wild.bloomFlowers.setItems(list.bushes, (b) => (b.flowers ? 0 : -1));
    wild.ferns.setItems(list.ferns, () => 0);
    wild.clover.setItems(list.clover, () => 0);
    wild.shrooms.setItems(list.shrooms, () => 0);
    return Object.values(wild).reduce((a, s) => a + s.dropped, 0);
  };
}
