// Dense forest where you can't walk: the hills past the meadow's edge and the lower slopes of
// the mountains. Thousands of trees, faked: each is one flat card that turns to face you, showing
// a picture of one of the real tree models (pine, common, maple, birch, blossom) rendered into a
// texture once at startup, so the far forest matches the trees you walk among. All the cards are
// drawn in three draw calls (the hills, and one per mountain range). From a hilltop, a balloon or an aeroplane
// you look down on them: then a card leans to face you, and shows a picture of its tree taken from above.
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { lot } from '../core/fold.js';
import { weatherize, camU, timeU, softEdges, neonU, farCasters, farShade, leafU, pinkOf, THROUGH_GLSL } from '../core/materials.js';
import { kit, fit } from '../core/assets.js';
import { world } from '../core/state.js';
import { TREE_HEIGHT, roundNormals } from './kitplants.js';
import { bareCrown, redOf, twigPicture } from '../core/bare.js';
import { GROWN } from './newtrees.js';
import { groundU, farHaze } from './terrain.js';

/** For a card's fragment shader. The pictures' colours come with their cover in them (where half of a dot is leaves, half the colour): it is taken out again, or a tree would be the darker the smaller it is drawn. And a bare tree (`vBare`: 0 or 1) shows by that cover, not by a cut edge: a haze of twigs. */
export const hazeOfTwigs = (frag) => frag.replace('#include <map_fragment>', `#include <map_fragment>
      float covers = texelColor.a; if (covers < 0.04) discard; diffuseColor.rgb = diffuse * texelColor.rgb / covers; if (vBare > 0.5) diffuseColor.a = 1.0;`).replace('#include <specularmap_fragment>', `if (vBare > 0.5) diffuseColor.a = min(1.0, covers * 1.5);
      #include <specularmap_fragment>`);
/**
 * For a card's fragment shader (`vBloss`: 0, or 1 on a blossom tree; `uNeon`: how deep in the night it is): a blossom crown as the tree itself wears it (world/kitplants.js crownShade,
 * core/materials.js blossomGlow): softer by day, with a little light of its own and never white; by night it glows.
 */
export const asBlossom = (frag) => frag.replace('#include <color_fragment>', `#include <color_fragment>
      if (vBloss > 0.5) {
        vec3 own = texelColor.rgb / covers; float light = own.g / ${PAINT.blossom.leaf[1].toFixed(3)};
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3333))), 0.42 * ${pinkOf('diffuseColor')} * (1.0 - uNeon)) * 0.72;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))) * vec3(1.0, 0.93, 1.0), 0.5 * smoothstep(0.7, 1.08, light)); // (its petals in the light nearer white)
        diffuseColor.rgb = mix(own, diffuseColor.rgb, smoothstep(0.3, 0.46, light)); // (its wood its own brown)
      }`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (vBloss > 0.5) totalEmissiveRadiance += diffuseColor.rgb * 0.12 * (1.0 - uNeon);`).replace('#include <fog_fragment>', `if (vBloss > 0.5) {
        // (as the tree itself glows, core/materials.js blossomGlow: the owner found a far blossom tree glowing bright, then
        // dimmer as it came near and its card gave way to the tree; the card had kept the old, strong glow)
        vec3 bc = diffuseColor.rgb, soft = mix(bc, vec3(dot(bc, vec3(0.3333))), 0.35);
        gl_FragColor.rgb = max(gl_FragColor.rgb, max(soft * 0.51 * uNeon, bc * 0.88 * (1.0 - uNeon)));
        float cm = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)); if (cm > 0.86) gl_FragColor.rgb *= (0.86 + 0.12 * (1.0 - exp(-(cm - 0.86) / 0.12))) / cm;
      }
      #include <fog_fragment>`);
/** The card meshes, so the distant-forest setting can hide them. */
export const farForest = [];
/** Cards grow in across this band of distance (metres); nearer than it, the real tree models stand. */
export const CARD_IN = [96, 114];
const CARD_SLOTS = 6000;   // how many cards can be drawn at once
/** The woods beyond (world/farwoods.js): how far they reach, and from how far off a square is theirs (world/wilds.js keeps the nearer ones, from 235 m in: over a few metres both show the same cards). */
export const woodsU = { value: 0 }, NEAR_WOODS = 225;

const CELL_W = 256, CELL_H = 512, TOP = 128, HIGH = (CELL_H + TOP) * 2; // (TOP: a picture from above, two of them side by side in a kind's column; HIGH: all rows together)
/** How much of the pictures' (empty) edges is left out: there the graphics card mixes in what lies beside it, more so the smaller a tree is drawn, and the feet of the bare trees stood as dark dashes in the sky over the green ones. */
const RIM = 0.0175;
/** From how steeply above the two pictures from above are taken (radians over the horizon). */
const ABOVE = [0.75, 1.36];
/**
 * GLSL, for `n` kinds of trees: which picture of a tree is to be seen from where you look (0 from the side, 1 and 2 from above; `rise` is the sine of how steeply you look down on it,
 * and each tree, by its own number `r`, changes at its own moment), and where on the pictures a corner of its card lies.
 */
export const cardGLSL = (n) => `float seenFrom(float rise, float r) { return step(0.366 + 0.1 * (r - 0.5), rise) + step(0.87 + 0.05 * (r - 0.5), rise); }
      vec2 onPicture(float cell, float bare, float view, vec2 at) { at = view < 0.5 ? vec2(0.5 + (at.x - 0.5) * ${(1 - 2 * RIM).toFixed(3)}, at.y * ${(1 - 2 * RIM).toFixed(3)}) : 0.5 + (at - 0.5) * ${(1 - 4 * RIM).toFixed(3)}; return view < 0.5 ? vec2((cell + at.x) / ${n.toFixed(1)}, (at.y + bare) * ${(CELL_H / HIGH).toFixed(5)}) : vec2((cell + (at.x + view - 1.0) * 0.5) / ${n.toFixed(1)}, ${(2 * CELL_H / HIGH).toFixed(5)} + (at.y + bare) * ${(TOP / HIGH).toFixed(5)}); }
    `;
// which model each atlas cell shows, its leaf texture and bark texture
const FAMILIES = [
  { name: 'pine', model: 'Pine_2', leaves: 'pine_leaves', bark: 'pine_bark' },
  { name: 'common', model: 'CommonTree_2', leaves: 'common_leaves', bark: 'common_bark' },
  { name: 'maple', model: 'MapleTree_2', leaves: 'maple_leaves', bark: 'maple_bark' },
  { name: 'birch', model: 'BirchTree_2', leaves: 'birch_leaves', bark: 'birch_bark' },
  { name: 'blossom', model: 'CherryTree_2', leaves: 'cherry_leaves', bark: 'cherry_bark', cherry: true }, // (world/blossomtrees.js)
  { name: 'normal', model: 'NormalTree_2', leaves: 'normal_leaves', bark: 'normal_bark' },
  { name: 'slimpine', model: 'PineTree_2', leaves: 'slimpine_leaves', bark: 'slimpine_bark' },
  { name: 'giant', model: 'GiantTree_2', leaves: 'giant_leaves', bark: 'giant_bark' },
  { name: 'willow', model: 'WillowTree_2', leaves: 'willow_leaves', bark: 'willow_bark' },
  // (the kinds grown from code since: world/newtrees.js GROWN)
  ...Object.entries(GROWN).map(([name, kind]) => ({ name, model: kind + '_2', leaves: name + '_leaves', bark: name + '_bark', flowers: name + '_flowers' })),
];

/**
 * What the parts of a kind's picture are multiplied with, so that a wood of cards has the colours of the same wood grown (measured in the game, both from above and aslant, at eleven on a
 * summer's morning). A card has one tint for the whole of its tree: where the trunk or the flowers are not to have the leaves' green, their picture makes up for it.
 */
const PAINT = {
  pine: { leaf: [1.136, 1.144, 1.129] }, slimpine: { leaf: [0.725, 0.75, 0.712] }, common: { leaf: [0.593, 0.646, 0.622], wood: [0.432, 0.471, 0.457] },
  maple: { leaf: [0.685, 0.673, 0.632], wood: [0.548, 0.553, 0.587] }, birch: { leaf: [0.604, 0.595, 0.607], wood: [0.671, 0.623, 0.585] }, blossom: { leaf: [0.823, 0.845, 0.913], wood: [0.685, 0.692, 0.712] },
  normal: { leaf: [0.627, 0.627, 0.632], wood: [0.49, 0.5, 0.546] }, oak: { leaf: [0.709, 0.694, 0.678], wood: [0.521, 0.507, 0.494] }, willow: { leaf: [0.591, 0.588, 0.575], wood: [0.475, 0.48, 0.527] },
  giant: { leaf: [0.757, 0.746, 0.703], wood: [0.55, 0.549, 0.515] }, bamboo: { leaf: [0.741, 0.691, 0.785], wood: [0.662, 0.653, 0.662] }, acacia: { leaf: [0.423, 0.472, 0.443], wood: [0.375, 0.4, 0.435] },
  baobab: { leaf: [0.652, 0.673, 0.583], wood: [1.095, 0.848, 1.517] }, wisteria: { leaf: [0.278, 0.486, 0.139], flower: [0.475, 0.52, 0.505], wood: [0.475, 0.596, 0.392] }, japanesemaple: { leaf: [0.543, 0.643, 0.63], wood: [0.395, 0.468, 0.458] },
};
/** A fir's boughs, layer over layer: light at their tips and dark toward the trunk. (Every needle looks up into the light: a fir was a flat, pale leaf shape in its picture, from the side and most of all from above.) */
function layered(mat, g) {
  const p = g.attributes.position, reach = new Array(16).fill(0.05); // (how far out the boughs reach, by their height: the tree is 2 units tall)
  for (let i = 0; i < p.count; i++) { const k = Math.min(15, Math.max(0, Math.floor(p.getY(i) * 8))); reach[k] = Math.max(reach[k], Math.hypot(p.getX(i), p.getZ(i))); }
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uReachOut = { value: reach };
    sh.vertexShader = 'uniform float uReachOut[16]; varying float vOut;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float k = clamp(position.y * 8.0 - 0.5, 0.0, 15.0); vOut = length(position.xz) / mix(uReachOut[int(k)], uReachOut[min(15, int(k) + 1)], fract(k));`);
    sh.fragmentShader = 'varying float vOut;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= mix(0.4, 0.9, smoothstep(0.2, 0.95, vOut));');
  };
}

/**
 * A blossom crown in soft clouds, each light on top and in shade underneath, by what its sprays carry (world/blossomtrees.js shadeAll). (Lit card by card, a wood of them was folded paper, crimson and white; lit as one round, one flat
 * pink; and a spray seen from its back is lit as its face is, or the tops were brown.) The shade is never deeper than the tree's own; what PAINT says is multiplied in after that.
 */
function crowned(mat, g) {
  roundNormals(g); const { min, max } = g.boundingBox;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCrown = { value: new THREE.Vector2(min.y + 0.1, max.y) };
    sh.vertexShader = 'uniform vec2 uCrown; varying float vCrownH;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCrownH = clamp((position.y - uCrown.x) / (uCrown.y - uCrown.x), 0.0, 1.0);');
    sh.fragmentShader = 'varying float vCrownH;\n' + sh.fragmentShader.replace(/gl_FrontFacing/g, 'true').replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.rgb *= mix(vec3(0.94, 0.88, 0.91), vec3(1.0), smoothstep(0.0, 0.8, vCrownH)) * mix(0.55, 1.0, smoothstep(0.84, 1.12, vColor.g));`).replace('#include <fog_fragment>', `#include <fog_fragment>
      float lit = max(gl_FragColor.g / diffuse.g, 0.001); gl_FragColor.rgb *= mix(0.55, 1.1, smoothstep(0.3, 1.12, lit)) / lit;`);
  };
}

/**
 * Each picture is taken larger than it is kept (twice from the side, four times from above) and brought down by this: thin leaves were lost between the dots, so that an acacia seen from
 * above was bare. `fill` 1: where a crown is so thin that it would be gone altogether once it is a few dots tall, it is made denser (0.6 of the ground about there is covered then: more, and a crown you can see through was a solid dome).
 */
const bringDown = () => new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: { big: { value: null }, part: { value: new THREE.Vector2(1, 1) }, fill: { value: 1 }, about: { value: 3 } }, blending: THREE.NoBlending, depthTest: false, depthWrite: false,
  vertexShader: 'uniform vec2 part; varying vec2 at; void main() { at = (position.xy * 0.5 + 0.5) * part; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `uniform sampler2D big; uniform float fill; uniform float about; varying vec2 at;
    void main() { vec4 c = texture2D(big, at); float dense = texture2D(big, at, about).a, a = min(1.0, c.a * mix(1.0, clamp(0.6 / max(dense, 0.01), 1.0, 2.2), fill)); gl_FragColor = c.a > 0.004 ? vec4(c.rgb * (a / c.a), a) : vec4(0.0); }`,
}));

/** Render each family's tree, side on, into one texture (grey leaves: the cards tint them); in a second row over them the trees that lose their leaves, bare, as those near you stand in winter (core/bare.js). Over these, smaller, both as seen from above. */
function bakeAtlas(renderer) {
  const fams = FAMILIES.filter((f) => kit.models[f.model]);
  const rt = new THREE.WebGLRenderTarget(CELL_W * fams.length, HIGH, { format: THREE.RGBAFormat }), big = new THREE.WebGLRenderTarget(CELL_W * 2, CELL_H * 2, { format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), down = bringDown();
  rt.texture.minFilter = THREE.LinearMipmapLinearFilter; rt.texture.generateMipmaps = false; // (its smaller sizes are made once, with the last picture)
  down.frustumCulled = false; down.material.uniforms.big.value = big.texture;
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
  const aspects = [], above = [], twigs = new THREE.MeshLambertMaterial({ map: twigPicture(), transparent: true, depthWrite: false, side: THREE.DoubleSide });
  twigs.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.a = min(1.0, texture2D(map, vUv).a * 2.2);'); }; // (thin as they are at this size)
  fams.forEach((f, i) => {
    const parts = fit(Object.fromEntries(Object.entries(kit.models[f.model]).map(([k, g]) => [k, g.clone()])), 2);
    const group = new THREE.Group(), bare = new THREE.Group();
    const wood = parts[Object.keys(parts).find((k) => /Bark/.test(k))];
    Object.entries(parts).forEach(([name, g]) => {
      const leaf = /Leaves/.test(name), flower = /Flowers/.test(name), K = PAINT[f.name] || {}, paint = new THREE.Color(...(flower ? K.flower || [1, 1, 1] : leaf ? K.leaf || [1, 1, 1] : K.wood || [0.733, 0.733, 0.733]));
      const mat = new THREE.MeshLambertMaterial({ map: flower ? kit.tex[f.flowers] : leaf ? kit.tex[f.leaves] : kit.tex[f.bark], alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: leaf && !!f.cherry, color: paint }); // (a cherry's sprays carry their own light and shade)
      if (leaf && /^(slim)?pine$/.test(f.name)) layered(mat, g); else if (leaf && f.cherry) crowned(mat, g);
      group.add(new THREE.Mesh(g, mat));
      if (!flower && !/pine|bamboo|wisteria/.test(f.name)) bare.add(new THREE.Mesh(leaf ? bareCrown(g, wood) : g, leaf ? twigs : new THREE.MeshLambertMaterial({ map: kit.tex[f.bark], side: THREE.DoubleSide })));
    });
    const box = new THREE.Box3().setFromObject(group), w = f.cherry ? 2 * Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) : Math.max(box.max.x - box.min.x, box.max.z - box.min.z); // (a cherry leans: measured from its foot, or its crown was cut off straight at one side)
    // frame the tree (2 units tall, base at the bottom edge) in a cell twice as tall as it is wide;
    // a wide crown makes the frame taller than the tree, so remember the ratio for the card size
    const half = Math.max(w / 2 * 1.09, 0.5375), top = Math.max(2.15, half * 4);
    cam.left = -half; cam.right = half; cam.top = top; cam.bottom = 0; cam.updateProjectionMatrix();
    aspects.push(top / 2 * (1 - 2 * RIM));
    cam.position.set(0, 0, 40); cam.lookAt(0, 0, 0);
    const take = (x, y, wide, high, times) => [group, bare].forEach((g, row) => {
      big.viewport.set(0, 0, wide * times, high * times); big.scissorTest = false;
      renderer.setRenderTarget(big); renderer.clear();
      mini.add(g);
      renderer.render(mini, cam);
      mini.remove(g);
      const u = down.material.uniforms; u.part.value.set(wide * times / big.width, high * times / big.height); u.fill.value = row ? 0 : 1; u.about.value = times === 2 ? 4 : 3;
      rt.viewport.set(x, y + row * high, wide, high);
      rt.scissor.set(x, y + row * high, wide, high);
      rt.scissorTest = true; rt.texture.generateMipmaps = row === 1 && y > 0 && x + wide === rt.width;
      renderer.setRenderTarget(rt);
      renderer.render(down, cam);
    });
    take(i * CELL_W, 0, CELL_W, CELL_H, 2);
    // from above: a square about the tree's middle (its half side in half tree heights is kept, for the size of the card)
    above.push(new THREE.Vector2(...ABOVE.map((up, k) => {
      const r = Math.max(w / 2, Math.cos(up) + Math.sin(up) * w / 2) * 1.12;
      cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.updateProjectionMatrix();
      cam.position.set(0, 1 + Math.sin(up) * 40, Math.cos(up) * 40); cam.lookAt(0, 1, 0);
      take(i * CELL_W + k * TOP, CELL_H * 2, TOP, TOP, 4);
      return r * (1 - 4 * RIM);
    })));
  });
  rt.scissorTest = false;
  rt.viewport.set(0, 0, rt.width, rt.height);
  renderer.setRenderTarget(prevTarget); big.dispose(); down.geometry.dispose(); down.material.dispose();
  renderer.setClearColor(prevClear, prevAlpha);
  return { texture: rt.texture, fams, aspects, above };
}

/**
 * How far a card stands out of the ground (0 to 1, and more far off). Near you it grows as you leave its tree behind and sinks back as you come near, where the
 * real tree stands (each at its own distance, so a wood doesn't change as one). In the woods beyond (`far`) it stands only while its square is too far off to be one
 * of those kept round you; it rises when its square has just been grown; and the further off, the fewer stand, each the larger, down to none at the woods' reach.
 */
const growGLSL = (far) => (far ? `vec2 sq = floor(aPos.xz / 57.6) * 57.6; float off = distance(aPos.xz, uCamF.xz), few = smoothstep(450.0, 1000.0, off), turn = fract(aRand * 57.31);
        float grow = step(${NEAR_WOODS.toFixed(1)}, length(max(max(sq - uCamF.xz, uCamF.xz - sq - 57.6), 0.0))) * (1.0 + 0.4 * few) * (1.0 - smoothstep(0.0, 0.06, turn - 1.0 + 0.55 * few))
          * (1.0 - smoothstep(0.92, 1.0, off / (uReach * (0.75 + 0.25 * turn)))) * smoothstep(0.0, 1.5, uTimeF - aBorn);` : `float grow = smoothstep(${CARD_IN[0].toFixed(1)}, ${CARD_IN[1].toFixed(1)}, distance(aPos.xz, uCamF.xz) + (aRand - 0.5) * 8.0);`);
/** GLSL: is this card's tree bare (0 or 1)? Its colour's red says how bare (`eighths`: core/bare.js redOf); each card changes at its own moment. */
const BARE_GLSL = 'float eighths = floor(color.r * 0.5 + 0.001), bare = step(0.1 + 0.8 * fract(aRand * 31.7), eighths / 8.0);';
const growHead = (far) => (far ? 'uniform float uReach; uniform float uTimeF; attribute float aBorn; ' : '');

function cardMaterial(atlas, cells, far, aspects, above) {
  const mat = new THREE.MeshLambertMaterial({ map: atlas, alphaTest: 0.45, vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCamF = camU;
    sh.uniforms.uAutumn = groundU.autumn;
    sh.uniforms.uTall = { value: aspects }; sh.uniforms.uAbove = { value: above }; sh.uniforms.uReach = woodsU; sh.uniforms.uTimeF = timeU;
    sh.vertexShader = growHead(far) + `uniform vec3 uCamF; uniform float uAutumn; uniform float uTall[${cells}]; uniform vec2 uAbove[${cells}];
      attribute vec3 aPos; attribute vec2 aSize; attribute float aCell; attribute float aRand; attribute float aLeafy;
      varying float vBloss; varying vec3 vFarAt; varying vec3 vLit; varying vec2 vOnCrown; varying float vBare;
    ` + cardGLSL(cells) + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `vec3 toCam = uCamF - aPos; toCam.y = 0.0; toCam = normalize(toCam + vec3(1e-4, 0.0, 0.0));
        vec3 objectNormal = normalize(vec3(toCam.x * 0.6, 1.0, toCam.z * 0.6));`)
      .replace('#include <begin_vertex>', `vec3 right = vec3(toCam.z, 0.0, -toCam.x), upward = vec3(0.0, 1.0, 0.0), outward = toCam;
        ${growGLSL(far)}
        vec3 transformed = aPos + (right * position.x * aSize.x + vec3(0.0, position.y * aSize.y, 0.0)) * grow;
        float half2 = view < 1.5 ? uAbove[int(aCell + 0.5)].x : uAbove[int(aCell + 0.5)].y;
        if (view > 0.5) { // (from above: the card faces you, about the tree's middle; from nearly over it, it is not turned with you as you pass, or the woods under you would spin)
          if (view > 1.5) right = normalize(vec3(fromTree.y, -fromTree.x, 0.0));
          outward = fromTree; upward = cross(outward, right);
          transformed = aPos + (vec3(0.0, high * 0.5, 0.0) + (right * (position.x * 2.0 * aSize.x / aSize.y) + upward * (position.y - 0.5)) * high * half2) * grow;
        }
        // for the far shadows (Ultra, world/lights.js). The light as the card sees it: from the right, from above, from your side.
        #if NUM_DIR_LIGHTS > 0
        vLit = vec3(dot(directionalLights[0].direction, normalMatrix * right), dot(directionalLights[0].direction, normalMatrix * upward), dot(directionalLights[0].direction, normalMatrix * outward));
        #endif
        // A place on the card asks for its shade where the card turned to the light stands (cardShadow), so that a tree never lies in its own, and one just behind another does so a little (all those cards are parallel: a sharp line between lit and shaded came out as dots);
        // the crown's own light and dark side come from its roundness (below)
        float flat2 = max(length(vLit.xz), 0.05), ahead = position.x * aSize.x * grow * vLit.x / flat2;
        vFarAt = (viewMatrix * vec4(transformed - ahead * vec3((right.x * vLit.x + toCam.x * vLit.z) / flat2, min(vLit.y / flat2, 4.0), (right.z * vLit.x + toCam.z * vLit.z) / flat2), 1.0)).xyz;
        vOnCrown = vec2(position.x * 2.0, position.y * uTall[int(aCell + 0.5)] * 2.0 - 1.16);
        if (view > 0.5) { vFarAt = (viewMatrix * vec4(aPos + vec3(0.0, high * 0.9 * grow, 0.0), 1.0)).xyz; vOnCrown = vec2(position.x, position.y - 0.5) * 2.0 * half2; }`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        ${BARE_GLSL}
        float high = aSize.y / uTall[int(aCell + 0.5)]; vec3 fromTree = uCamF - aPos - vec3(0.0, high * 0.5, 0.0); fromTree /= max(length(fromTree), 0.01);
        float view = seenFrom(fromTree.y, aRand); vBare = bare; vUv = onPicture(aCell, bare, view, uv);`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        // autumn: the broadleaf trees (not pines) turn orange, red and gold
        vColor.r -= 2.0 * eighths;
        vBloss = aLeafy < -0.5 ? 1.0 - bare : 0.0; // (a blossom tree: its card glows by night as the tree does)
        if (aLeafy > 0.5) vColor.rgb = mix(vColor.rgb, mix(vec3(0.85, 0.36, 0.14), vec3(0.95, 0.72, 0.26), aRand), uAutumn * 0.85);`);
    sh.uniforms.uNeon = neonU; sh.uniforms.uLeaf = leafU;
    sh.fragmentShader = THROUGH_GLSL + 'uniform float uNeon; varying float vBloss; varying vec3 vFarAt; varying vec3 vLit; varying vec2 vOnCrown; varying float vBare;\n#define FAR_AT vFarAt\n#define FAR_GAP( g ) smoothstep( 1.0, 5.0, g )\n' + sh.fragmentShader.replace('getShadowMask();', `1.0;
      float lightHere = getShadowMask(); reflectedLight.directDiffuse *= lightHere;
      #ifdef USE_SHADOWMAP
      if (farLook.z > 0.5) { // (its clumps of leaves break the line between the two sides)
        float side = dot(vec3(vOnCrown, sqrt(max(0.0, 1.0 - dot(vOnCrown, vOnCrown)))), vLit) + (texelColor.g / covers - 0.55) * 0.9;
        reflectedLight.directDiffuse *= mix(0.25, 1.0, smoothstep(-0.25, 0.4, side));
      }
      #endif
      #if NUM_DIR_LIGHTS > 0
      if (uLeaf.y > 0.0) { // (light through the crown toward the sun, as the trees near you have it: core/materials.js leafLight. The more the nearer its rim, where it is thin)
        float toward = max(dot(normalize(vFogPos), directionalLights[0].direction), 0.0), deep = mix(2.5, 3.5 * sqrt(max(0.0, 1.0 - dot(vOnCrown, vOnCrown))), uLeaf.w); toward *= toward;
        reflectedLight.directDiffuse += leafThrough(diffuseColor.rgb) * directionalLights[0].color * (lightHere * uLeaf.y * toward * toward * exp(-0.6 * deep));
      }
      #endif`);
    sh.fragmentShader = asBlossom(hazeOfTwigs(sh.fragmentShader));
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
    sh.vertexShader = growHead(far) + 'uniform vec3 uCamF; uniform vec2 uToSun; attribute vec3 aPos; attribute vec2 aSize; attribute float aCell; attribute float aRand; attribute vec3 color; varying vec2 vCard;\n' + cardGLSL(cells) + sh.vertexShader.replace('#include <begin_vertex>', `${growGLSL(far)}
      vec3 transformed = aPos + (vec3(uToSun.y, 0.0, -uToSun.x) * position.x * aSize.x + vec3(0.0, position.y * aSize.y, 0.0)) * grow;
      ${BARE_GLSL}
      vCard = onPicture(aCell, bare, 0.0, uv);`);
    sh.fragmentShader = 'uniform sampler2D uAtlas; varying vec2 vCard;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (texture2D(uAtlas, vCard).a < 0.35) discard;');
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
/** The pictures themselves, for whoever sets the trees out some other way (world/skywoods.js): `{ atlas, idx: which column a kind has, aspects, above }`, and what greens a kind is and how tall. Null without them. */
export const cardPictures = () => set && { atlas: set.atlas, idx: set.idx, aspects: set.aspects, above: set.above, greens: (fam) => GREENS[fam] || GREENS.common, high: (fam) => (TREE_HEIGHT[fam] || 6.2) * (fam === 'giant' ? 1.7 : 1) };
/** A mesh of cards for a stretch of the woods beyond (world/farwoods.js): the same pictures, each card with the moment it was grown. */
export function cardBlock(slots) {
  if (!beyond) beyond = [softEdges(weatherize(cardMaterial(set.atlas, set.aspects.length, true, set.aspects, set.above), 'lam')), cardShadow(set.atlas, set.aspects.length, true)];
  return cards(slots, Object.assign({ aBorn: 1 }, SIZES), ...beyond);
}

const GREENS = { oak: ['#58823a', '#4f7834'], japanesemaple: ['#e04a30', '#c9402a'], cloudpine: ['#517f4a', '#47733f'], baobab: ['#6f9447'], acacia: ['#9db354', '#8fa64a'], wisteria: ['#bba2f2'], bamboo: ['#8fba55', '#7fae4a'], deadtree: ['#ffffff'], pine: ['#3d6b45', '#4a7a4c', '#355f40'], slimpine: ['#3f6e47', '#4b7d4e'], common: ['#6fa04a', '#7fb050', '#5d9142'], normal: ['#7aab4e', '#8ab85a'], maple: ['#76a64c', '#86b356'], birch: ['#9cc061', '#8db857'], blossom: ['#f0b8c8', '#e9a6bc'] };
const tmp = new THREE.Color();
/** The card that stands for a tree: its picture, size and tint (fixed by where the tree stands). */
function cardOf(t) {
  const fam = set.idx[t.family] !== undefined ? t.family : t.type === 'pine' ? 'pine' : t.type === 'blossom' && set.idx.blossom !== undefined ? 'blossom' : 'common';
  const cell = set.idx[fam] !== undefined ? set.idx[fam] : 0;
  const r1 = lot(t.x, t.z, 7, 11), r2 = lot(t.x, t.z, 7, 0, 23), r3 = lot(t.x, t.z, 7, -5, -9), greens = GREENS[fam] || GREENS.common;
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
    const season = t.type !== 'pine' && t.family !== 'wisteria' && t.shown; // (the wisteria's tint is its flowers': the green of its leaves is in its picture)
    a.aLeafy[i] = t.type === 'blossom' ? -1 : season ? 0 : c.leafy;
    a.color[i * 3] = season ? redOf(t.shown.r, t.bare) : c.c[0]; a.color[i * 3 + 1] = season ? t.shown.g : c.c[1]; a.color[i * 3 + 2] = season ? t.shown.b : c.c[2];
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
  const { texture, fams, aspects, above } = bakeAtlas(renderer);
  set = cards(CARD_SLOTS, SIZES, softEdges(weatherize(cardMaterial(texture, fams.length, false, aspects, above), 'lam')), cardShadow(texture, fams.length, false));
  set.mesh.frustumCulled = false; scene.add(set.mesh); set.atlas = texture;
  set.idx = Object.fromEntries(fams.map((f, i) => [f.name, i]));
  set.aspects = aspects; set.above = above;
  farForest.push(set.mesh);
}
