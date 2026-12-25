// Dense forest where you can't walk: the hills past the meadow's edge and the lower slopes of
// the mountains. Thousands of trees, faked: each is one flat card that turns to face you, showing
// a picture of one of the real tree models (pine, common, maple, birch, blossom) rendered into a
// texture once at startup, so the far forest matches the trees you walk among. All the cards are
// drawn in three draw calls (the hills, and one per mountain range).
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { hash } from '../core/math.js';
import { weatherize, camU, timeU, softEdges, neonU, farCasters, farShade, leafU, THROUGH_GLSL } from '../core/materials.js';
import { kit, fit } from '../core/assets.js';
import { world } from '../core/state.js';
import { TREE_HEIGHT, cherryShape } from './kitplants.js';
import { blossomSpray } from './proctrees.js';
import { GROWN } from './newtrees.js';
import { groundU, farHaze } from './terrain.js';

/** The card meshes, so the distant-forest setting can hide them. */
export const farForest = [];
/** Cards grow in across this band of distance (metres); nearer than it, the real tree models stand. */
export const CARD_IN = [96, 114];
const CARD_SLOTS = 6000;   // how many cards can be drawn at once
/** The woods beyond (world/farwoods.js): how far they reach, and from how far off a square is theirs (world/wilds.js keeps the nearer ones, from 235 m in: over a few metres both show the same cards). */
export const woodsU = { value: 0 }, NEAR_WOODS = 225;

const CELL_W = 256, CELL_H = 512;
// which model each atlas cell shows, its leaf texture and bark texture
const FAMILIES = [
  { name: 'pine', model: 'Pine_2', leaves: 'leaves_pine', bark: 'bark' },
  { name: 'common', model: 'CommonTree_1', leaves: 'leaves_round', bark: 'bark' },
  { name: 'maple', model: 'MapleTree_2', leaves: 'maple_leaves', bark: 'maple_bark' },
  { name: 'birch', model: 'BirchTree_2', leaves: 'birch_leaves', bark: 'birch_bark' },
  { name: 'blossom', model: 'TwistedTree_1', leaves: 'leaves_bush', bark: 'bark_twisted', cherry: true }, // (as drawn near: world/kitplants.js cherryShape, blossomSpray)
  { name: 'normal', model: 'NormalTree_2', leaves: 'normal_leaves', bark: 'normal_bark' },
  { name: 'slimpine', model: 'PineTree_2', leaves: 'slimpine_leaves', bark: 'slimpine_bark' },
  { name: 'giant', model: 'GiantTree_2', leaves: 'giant_leaves', bark: 'giant_bark' },
  { name: 'willow', model: 'WillowTree_2', leaves: 'willow_leaves', bark: 'willow_bark' },
  // (the kinds grown from code since: world/newtrees.js GROWN)
  ...Object.entries(GROWN).map(([name, kind]) => ({ name, model: kind + '_2', leaves: name + '_leaves', bark: name + '_bark', flowers: name + '_flowers' })),
];

/** Render each family's tree, side on, into one texture (grey leaves: the cards tint them). */
function bakeAtlas(renderer) {
  const fams = FAMILIES.filter((f) => kit.models[f.model]);
  const rt = new THREE.WebGLRenderTarget(CELL_W * fams.length, CELL_H, { format: THREE.RGBAFormat });
  rt.texture.generateMipmaps = true;
  rt.texture.minFilter = THREE.LinearMipmapLinearFilter;
  const mini = new THREE.Scene();
  mini.add(new THREE.HemisphereLight(0xffffff, 0x6a7050, 0.85));
  const sun = new THREE.DirectionalLight(0xffffff, 0.75);
  sun.position.set(-0.4, 1, 0.8);
  mini.add(sun);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha(), prevTarget = renderer.getRenderTarget();
  renderer.setClearColor(0x000000, 0);
  renderer.setRenderTarget(rt);
  renderer.clear();
  const aspects = [];
  fams.forEach((f, i) => {
    const parts = fit(Object.fromEntries(Object.entries(kit.models[f.model]).map(([k, g]) => [k, g.clone()])), 2);
    if (f.cherry) cherryShape(parts);
    const group = new THREE.Group();
    Object.entries(parts).forEach(([name, g]) => {
      const leaf = /Leaves/.test(name), flower = /Flowers/.test(name);
      const mat = new THREE.MeshLambertMaterial({ map: flower ? kit.tex[f.flowers] : leaf ? (f.cherry ? blossomSpray() : kit.tex[f.leaves]) : kit.tex[f.bark], alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: false, color: leaf || flower ? '#ffffff' : '#bbbbbb' });
      group.add(new THREE.Mesh(g, mat));
    });
    const box = new THREE.Box3().setFromObject(group), w = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
    // frame the tree (2 units tall, base at the bottom edge) in a cell twice as tall as it is wide;
    // a wide crown makes the frame taller than the tree, so remember the ratio for the card size
    const half = Math.max(w / 2 * 1.04, 0.5), top = Math.max(2.04, half * 4);
    cam.left = -half; cam.right = half; cam.top = top; cam.bottom = 0; cam.updateProjectionMatrix();
    aspects.push(top / 2);
    cam.position.set(0, 0, 40); cam.lookAt(0, 0, 0);
    rt.viewport.set(i * CELL_W, 0, CELL_W, CELL_H);
    rt.scissor.set(i * CELL_W, 0, CELL_W, CELL_H);
    rt.scissorTest = true;
    renderer.setRenderTarget(rt);
    mini.add(group);
    renderer.render(mini, cam);
    mini.remove(group);
  });
  rt.scissorTest = false;
  rt.viewport.set(0, 0, rt.width, rt.height);
  renderer.setRenderTarget(prevTarget);
  renderer.setClearColor(prevClear, prevAlpha);
  return { texture: rt.texture, fams, aspects };
}

/**
 * How far a card stands out of the ground (0 to 1, and more far off). Near you it grows as you leave its tree behind and sinks back as you come near, where the
 * real tree stands (each at its own distance, so a wood doesn't change as one). In the woods beyond (`far`) it stands only while its square is too far off to be one
 * of those kept round you; it rises when its square has just been grown; and the further off, the fewer stand, each the larger, down to none at the woods' reach.
 */
const growGLSL = (far) => (far ? `vec2 sq = floor(aPos.xz / 57.6) * 57.6; float off = distance(aPos.xz, uCamF.xz), few = smoothstep(450.0, 1000.0, off), turn = fract(aRand * 57.31);
        float grow = step(${NEAR_WOODS.toFixed(1)}, length(max(max(sq - uCamF.xz, uCamF.xz - sq - 57.6), 0.0))) * (1.0 + 0.4 * few) * (1.0 - smoothstep(0.0, 0.06, turn - 1.0 + 0.55 * few))
          * (1.0 - smoothstep(0.92, 1.0, off / (uReach * (0.75 + 0.25 * turn)))) * smoothstep(0.0, 1.5, uTimeF - aBorn);` : `float grow = smoothstep(${CARD_IN[0].toFixed(1)}, ${CARD_IN[1].toFixed(1)}, distance(aPos.xz, uCamF.xz) + (aRand - 0.5) * 8.0);`);
const growHead = (far) => (far ? 'uniform float uReach; uniform float uTimeF; attribute float aBorn; ' : '');

function cardMaterial(atlas, cells, far, aspects) {
  const mat = new THREE.MeshLambertMaterial({ map: atlas, alphaTest: 0.45, vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCamF = camU;
    sh.uniforms.uAutumn = groundU.autumn;
    sh.uniforms.uTall = { value: aspects }; sh.uniforms.uReach = woodsU; sh.uniforms.uTimeF = timeU;
    sh.vertexShader = growHead(far) + `uniform vec3 uCamF; uniform float uAutumn; uniform float uTall[${cells}];
      attribute vec3 aPos; attribute vec2 aSize; attribute float aCell; attribute float aRand; attribute float aLeafy;
      varying float vBloss; varying vec3 vFarAt; varying vec3 vLit; varying vec2 vOnCrown;
    ` + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `vec3 toCam = uCamF - aPos; toCam.y = 0.0; toCam = normalize(toCam + vec3(1e-4, 0.0, 0.0));
        vec3 objectNormal = normalize(vec3(toCam.x * 0.6, 1.0, toCam.z * 0.6));`)
      .replace('#include <begin_vertex>', `vec3 right = vec3(toCam.z, 0.0, -toCam.x);
        ${growGLSL(far)}
        vec3 transformed = aPos + (right * position.x * aSize.x + vec3(0.0, position.y * aSize.y, 0.0)) * grow;
        // for the far shadows (Ultra, world/lights.js). The light as the card sees it: from the right, from above, from your side.
        #if NUM_DIR_LIGHTS > 0
        vLit = vec3(dot(directionalLights[0].direction, normalMatrix * right), dot(directionalLights[0].direction, normalMatrix * vec3(0.0, 1.0, 0.0)), dot(directionalLights[0].direction, normalMatrix * toCam));
        #endif
        // A place on the card asks for its shade where the card turned to the light stands (cardShadow), so that a tree never lies in its own, and one just behind another does so a little (all those cards are parallel: a sharp line between lit and shaded came out as dots);
        // the crown's own light and dark side come from its roundness (below)
        float flat2 = max(length(vLit.xz), 0.05), ahead = position.x * aSize.x * grow * vLit.x / flat2;
        vFarAt = (viewMatrix * vec4(transformed - ahead * vec3((right.x * vLit.x + toCam.x * vLit.z) / flat2, min(vLit.y / flat2, 4.0), (right.z * vLit.x + toCam.z * vLit.z) / flat2), 1.0)).xyz;
        vOnCrown = vec2(position.x * 2.0, position.y * uTall[int(aCell + 0.5)] * 2.0 - 1.16);`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vUv = vec2((aCell + uv.x) / ${cells.toFixed(1)}, uv.y);`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        // autumn: the broadleaf trees (not pines) turn orange, red and gold
        vBloss = aLeafy < -0.5 ? 1.0 : 0.0; // (a blossom tree: its card glows by night as the tree does)
        if (aLeafy > 0.5) vColor.rgb = mix(vColor.rgb, mix(vec3(0.85, 0.36, 0.14), vec3(0.95, 0.72, 0.26), aRand), uAutumn * 0.85);`);
    sh.uniforms.uNeon = neonU; sh.uniforms.uLeaf = leafU;
    sh.fragmentShader = THROUGH_GLSL + 'uniform float uNeon; varying float vBloss; varying vec3 vFarAt; varying vec3 vLit; varying vec2 vOnCrown;\n#define FAR_AT vFarAt\n#define FAR_GAP( g ) smoothstep( 1.0, 5.0, g )\n' + sh.fragmentShader.replace('getShadowMask();', `1.0;
      float lightHere = getShadowMask(); reflectedLight.directDiffuse *= lightHere;
      #ifdef USE_SHADOWMAP
      if (farLook.z > 0.5) { // (its clumps of leaves break the line between the two sides)
        float side = dot(vec3(vOnCrown, sqrt(max(0.0, 1.0 - dot(vOnCrown, vOnCrown)))), vLit) + (texelColor.g - 0.55) * 0.9;
        reflectedLight.directDiffuse *= mix(0.25, 1.0, smoothstep(-0.25, 0.4, side));
      }
      #endif
      #if NUM_DIR_LIGHTS > 0
      if (uLeaf.y > 0.0) { // (light through the crown toward the sun, as the trees near you have it: core/materials.js leafLight. The more the nearer its rim, where it is thin)
        float toward = max(dot(normalize(vFogPos), directionalLights[0].direction), 0.0), deep = mix(2.5, 3.5 * sqrt(max(0.0, 1.0 - dot(vOnCrown, vOnCrown))), uLeaf.w); toward *= toward;
        reflectedLight.directDiffuse += leafThrough(diffuseColor.rgb) * directionalLights[0].color * (lightHere * uLeaf.y * toward * toward * exp(-0.6 * deep));
      }
      #endif`).replace('#include <fog_fragment>', `if (uNeon * vBloss > 0.001) {
        // (as the tree itself glows, core/materials.js blossomGlow: the owner found a far blossom tree glowing bright, then
        // dimmer as it came near and its card gave way to the tree; the card had kept the old, strong glow)
        vec3 bc = diffuseColor.rgb, soft = mix(bc, vec3(dot(bc, vec3(0.3333))), 0.35);
        gl_FragColor.rgb = max(gl_FragColor.rgb, soft * 0.38 * uNeon * vBloss);
      }
      #include <fog_fragment>`);
    farHaze(sh); // (the same haze as the ground they stand on, or they would glow pale against it)
  };
  mat.customProgramCacheKey = () => 'farforest' + (far ? '-far' : '');
  return mat;
}

/** The cards as the far shadow map sees them (Ultra, world/lights.js): each turned to the light, so that it casts the whole tree. */
function cardShadow(atlas, cells, far) {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCamF = camU; sh.uniforms.uToSun = { value: farShade.toSun }; sh.uniforms.uAtlas = { value: atlas }; sh.uniforms.uReach = woodsU; sh.uniforms.uTimeF = timeU;
    sh.vertexShader = growHead(far) + 'uniform vec3 uCamF; uniform vec2 uToSun; attribute vec3 aPos; attribute vec2 aSize; attribute float aCell; attribute float aRand; varying vec2 vCard;\n' + sh.vertexShader.replace('#include <begin_vertex>', `${growGLSL(far)}
      vec3 transformed = aPos + (vec3(uToSun.y, 0.0, -uToSun.x) * position.x * aSize.x + vec3(0.0, position.y * aSize.y, 0.0)) * grow;
      vCard = vec2((aCell + uv.x) / ${cells.toFixed(1)}, uv.y);`);
    sh.fragmentShader = 'uniform sampler2D uAtlas; varying vec2 vCard;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (texture2D(uAtlas, vCard).a < 0.4) discard;');
  };
  mat.customProgramCacheKey = () => 'farforest-shadow' + (far ? '-far' : '');
  return mat;
}

const SIZES = { aPos: 3, aSize: 2, aCell: 1, aRand: 1, aLeafy: 1, color: 3 };
let set = null, beyond = null;
const base = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);

/** One mesh of `slots` cards, all its buffers made once at full size (their contents are rewritten as trees come and go). */
function cards(slots, sizes, mat, shadow) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  ['position', 'normal', 'uv'].forEach((k) => g.setAttribute(k, base.attributes[k]));
  const arr = {};
  for (const k in sizes) { arr[k] = new Float32Array(slots * sizes[k]); g.setAttribute(k, new THREE.InstancedBufferAttribute(arr[k], sizes[k])); }
  g.instanceCount = 0;
  const m = new THREE.Mesh(g, mat);
  m.customDepthMaterial = shadow; m.userData.castsFar = true; farCasters.add(m);
  m.receiveShadow = true;
  return { mesh: m, geo: g, arr };
}
/** Are there pictures of the trees at all? (Without the nature models there are none, and nothing far off can be drawn with them.) */
export const hasCards = () => !!set;
/** A mesh of cards for a stretch of the woods beyond (world/farwoods.js): the same pictures, each card with the moment it was grown. */
export function cardBlock(slots) {
  if (!beyond) beyond = [softEdges(weatherize(cardMaterial(set.atlas, set.aspects.length, true, set.aspects), 'lam')), cardShadow(set.atlas, set.aspects.length, true)];
  return cards(slots, Object.assign({ aBorn: 1 }, SIZES), ...beyond);
}

const GREENS = { oak: ['#58823a', '#4f7834'], japanesemaple: ['#e04a30', '#c9402a'], cloudpine: ['#517f4a', '#47733f'], baobab: ['#6f9447'], acacia: ['#9db354', '#8fa64a'], wisteria: ['#7d8fb0', '#6f9a45'], bamboo: ['#8fba55', '#7fae4a'], deadtree: ['#ffffff'], pine: ['#3d6b45', '#4a7a4c', '#355f40'], slimpine: ['#3f6e47', '#4b7d4e'], common: ['#6fa04a', '#7fb050', '#5d9142'], normal: ['#7aab4e', '#8ab85a'], maple: ['#76a64c', '#86b356'], birch: ['#9cc061', '#8db857'], blossom: ['#f0b8c8', '#e9a6bc'] };
const tmp = new THREE.Color();
/** The card that stands for a tree: its picture, size and tint (fixed by where the tree stands). */
function cardOf(t) {
  const fam = set.idx[t.family] !== undefined ? t.family : t.type === 'pine' ? 'pine' : t.type === 'blossom' && set.idx.blossom !== undefined ? 'blossom' : 'common';
  const cell = set.idx[fam] !== undefined ? set.idx[fam] : 0, px = Math.round(t.x * 7), pz = Math.round(t.z * 7);
  const r1 = hash(px + 11, pz), r2 = hash(px, pz + 23), r3 = hash(px - 5, pz - 9), greens = GREENS[fam] || GREENS.common;
  tmp.set(greens[Math.floor(r1 * greens.length)]).multiplyScalar(0.9 + r2 * 0.2);
  const k = (TREE_HEIGHT[fam] || 6.2) * set.aspects[cell], h = k * (t.sy || t.s); // the card is taller than the tree when the crown is wide (and a squat tree at the treeline has a squat card)
  return { h, w: k * (t.sx || t.s) * (CELL_W / CELL_H), cell, r: r3, c: [tmp.r, tmp.g, tmp.b], leafy: /common|normal|maple|birch/.test(fam) ? 1 : 0 }; // (leafy ones turn in autumn; pines and blossom don't)
}

/** Write one tree's card into slot `i` of a mesh's arrays. */
export function writeCard(a, i, t) {
    const c = t.card || (t.card = cardOf(t));
    a.aPos[i * 3] = t.x; a.aPos[i * 3 + 1] = t.y - 0.25; a.aPos[i * 3 + 2] = t.z;
    a.aSize[i * 2] = c.w; a.aSize[i * 2 + 1] = c.h;
    a.aCell[i] = c.cell; a.aRand[i] = c.r;
    // broadleaf and blossom trees wear the colour the season gives that very tree (so it does not
    // change as you walk up and its card gives way to the real thing); pines keep their card's green
    if (t.type !== 'pine' && world.tintTree) world.tintTree(t);
    const season = t.type !== 'pine' && t.shown;
    a.aLeafy[i] = t.type === 'blossom' ? -1 : season ? 0 : c.leafy;
    a.color[i * 3] = season ? t.shown.r : c.c[0]; a.color[i * 3 + 1] = season ? t.shown.g : c.c[1]; a.color[i * 3 + 2] = season ? t.shown.b : c.c[2];
}
/** Show a card for each of these trees (replacing the last lot). Returns how many found no free slot. */
export function setFarTrees(trees) {
  if (!set) return 0;
  const n = Math.min(trees.length, CARD_SLOTS);
  for (let i = 0; i < n; i++) writeCard(set.arr, i, trees[i]);
  set.geo.instanceCount = n;
  if (n) for (const k in SIZES) { const at = set.geo.attributes[k]; at.updateRange.offset = 0; at.updateRange.count = n * SIZES[k]; at.needsUpdate = true; }
  return trees.length - n;
}

/** Paint the tree pictures (this needs the renderer, once) and make the cards. They stay empty until setFarTrees. */
export function buildFarForest(renderer) {
  if (!kit) return;
  const { texture, fams, aspects } = bakeAtlas(renderer);
  set = cards(CARD_SLOTS, SIZES, softEdges(weatherize(cardMaterial(texture, fams.length, false, aspects), 'lam')), cardShadow(texture, fams.length, false));
  set.mesh.frustumCulled = false; scene.add(set.mesh); set.atlas = texture;
  set.idx = Object.fromEntries(fams.map((f, i) => [f.name, i]));
  set.aspects = aspects;
  farForest.push(set.mesh);
}
