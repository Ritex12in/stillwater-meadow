// Trees far off, faked. A grown tree is thousands of leaves; past a hundred metres each is one flat card, turned to you, with a picture of that very tree on it. The pictures are taken
// once, at the start, of the trees as they are drawn near you (world/kitplants.js formsOf): each shape of each kind from several ways round, and from four heights: along the ground, as from a
// hilltop, as from the air, and straight down. So a card shows the tree's own shape, turned as it is turned, and what a wood looks like from above.
// A picture holds no light, only what the light needs: what is there (wood, leaf or flower) and how bright, which way it faces, and how much of the dot it covers. The card is then lit dot by
// dot by the game's own sun, sky and haze, with the sums the trees themselves are lit by, so a wood has its sunny side and its shady side and does not change as its trees give way to cards.
// (The owner, 2026-12-26: "how to render far tree by faking, check best algorithm on internet": it is the way of Unreal's impostors, which Epic draws the trees of Fortnite with, but the views set in rings,
// since trees are mostly seen from the side.)
//
// Three draw them: the cards here, the woods out to the horizon (world/farwoods.js: tree for tree) and the woods from the air (world/skywoods.js: set out by the graphics card).
import * as THREE from 'three';
import { scene, camera } from '../core/render.js';
import { lot } from '../core/fold.js';
import { camU, timeU, wxU, snowU, neonU, leafU, farCasters, farShade, pinkOf, THROUGH_GLSL } from '../core/materials.js';
import { kit } from '../core/assets.js';
import { world } from '../core/state.js';
import { SEEN_GLSL } from '../core/atmosphere.js';
import { redOf, twigPicture } from '../core/bare.js';
import { CLOUD_LIGHT_GLSL } from './cloudshade.js';
import { FAM_KEYS, PINE_KINDS } from './species.js';
import { groundU } from './terrain.js';
import { treeShade } from './treeshade.js';

/** The card meshes, so the distant-forest setting can hide them. */
export const farForest = [];
/** Cards come in across this band of distance (metres, as the crow flies: from high up there are only cards); nearer than it, the real tree models stand. */
export const cardIn = { value: new THREE.Vector2(96, 114) };
/**
 * Once a frame, with the height of the picture in dots: how far off the last grown trees are drawn just now (world/vegetation.js TREE_REACH), `most` at the furthest; the band goes with it. It is where a metre of tree comes
 * to ten dots of the screen: the pictures have as many, and a card looks as good as the tree. (With 1080 lines 97 m. On Low 72, where it saves the most: not nearer than the trees that lie in the sun's own shadow map. Through
 * a longer lens further off.)
 */
export function cardsFrom(most, dots) {
  const far = Math.min(most, Math.max(72, dots / (20 * Math.tan(camera.fov * Math.PI / 360))));
  cardIn.value.set(far - 21, far - 5); return far;
}
const CARD_SLOTS = 6000;   // how many cards can be drawn at once
/** The woods beyond (world/farwoods.js): how far they reach, and from how far off a square is theirs (world/wilds.js keeps the nearer ones, from 235 m in: over a few metres both show the same cards). */
export const woodsU = { value: 0 }, NEAR_WOODS = 225;

// ───────────── the pictures ─────────────
/** From how steeply above they are taken, in degrees, and how steep a look at a tree (its sine) goes over from one height to the next. */
const RINGS = [5, 33, 62, 90].map((a) => [Math.sin(a * Math.PI / 180), Math.cos(a * Math.PI / 180)]), OVER = [0.326, 0.737, 0.97];
/** How many are taken at each height, in leaf and bare: of how many of a kind's shapes, and from how many ways round. (From the side over half a turn: from behind, a tree's outline is the same one mirrored.) */
const TAKE = { leaf: [[5, 4], [2, 5], [2, 3], [2, 1]], bare: [[5, 4], [1, 4], [1, 2], [1, 1]] };
/** How large: dots to a metre of tree, at each height (they are all made smaller alike if they do not fit), the largest picture, and the empty edge round each (there the graphics card mixes in what lies beside it, the more so the smaller a tree is drawn). */
const FINE = [14, 11, 10, 10], TILE = 192, EDGE = 6;
/** The sheet with all of them; the numbers that go with them, in rows of this many; and rows for each kind, and for each picture. */
const SHEET = [4096, 2048], ROW = 64, OF_KIND = 12, OF_PICTURE = 3;
/** How the red of a picture tells wood, leaf and flower apart: from where to where each goes, and what is darkest and what brightest there (of its own mean). A kind with flowers has less room for its leaves. (Wood goes the other way round, its darkest
 * beside the darkest leaf: a dot of the picture on the border between the two is something between them. Both going up, each branch had a black rim, and a white one inside it. And no more room than they need: flowers had a rim round them, light and dark.) */
const WOOD = [0.22, 0.02, 0.65, 1.6], LEAF = [0.26, 1, 0.4, 1.8], LEAF_F = [0.26, 0.58, 0.5, 1.5], FLOWER = [0.62, 1, 0.6, 1.5];

const f1 = (v) => v.toFixed(4), brightOf = ([from, to, dark, light]) => `mix(${f1(dark)}, ${f1(light)}, clamp((c.r - ${f1(from)}) / ${f1(to - from)}, 0.0, 1.0))`; // (and back again, in GLSL: how bright, from the red `c.r`)
/** What a part of a tree is. */
const partOf = (f) => (!(f.mat.alphaTest > 0) ? 'wood' : f.colored ? 'leaf' : 'flower');

/** The shapes of a kind, as the trees near you are drawn (`formsOf`: trunk, leaves, flowers). Trees are made up until each shape has come up. */
function shapesOf(fam) {
  const type = /^(blossom|bonsai)$/.test(fam) ? 'blossom' : PINE_KINDS.has(fam) ? 'pine' : 'round', found = new Map();
  for (let i = 0; i < 120 && found.size < 5; i++) { const forms = world.roundTop.formsOf({ x: i * 7.3 + 1, z: i * 3.1 + 2, type, family: fam }); if (forms.length && !found.has(forms[0].geo)) found.set(forms[0].geo, forms); }
  return [...found.values()];
}
/** The points of a shape that can lie on its outline from anywhere: of each small piece of its height and each way round, the one furthest out and the highest. Three numbers each, and how high and how low the tree and its crown are, and how wide. */
function outlineOf(forms, bare) {
  const A = 32, H = 26, far = new Float32Array(A * H * 4).fill(-1), high = new Float32Array(A * H * 4).fill(-1), all = { lo: Infinity, hi: -Infinity, crown: Infinity, wide: 0, points: [] }, use = [];
  for (const f of forms) {
    const part = partOf(f), p = f.geo.attributes.position, twig = bare && part === 'leaf' ? f.geo.attributes.aTwig : null; if (bare && (part === 'flower' || (part === 'leaf' && !twig))) continue;
    use.push([p.array, twig]); for (let i = 0; i < p.count; i++) { if (twig && twig.array[i * 4 + 3] < 0.5) continue; const y = p.array[i * 3 + 1]; if (y < all.lo) all.lo = y; if (y > all.hi) all.hi = y; if (part !== 'wood' && y < all.crown) all.crown = y; }
  }
  all.lo = Math.max(all.lo, -0.3); const k = H / Math.max(0.1, all.hi - all.lo);
  for (const [p, twig] of use) for (let i = 0; i * 3 < p.length; i++) {
    if (twig && twig.array[i * 4 + 3] < 0.5) continue;
    const x = p[i * 3], y = Math.max(p[i * 3 + 1], -0.3), z = p[i * 3 + 2], r = Math.hypot(x, z), at = (Math.min(H - 1, Math.floor((y - all.lo) * k)) * A + Math.min(A - 1, Math.floor((Math.atan2(z, x) / Math.PI + 1) * A / 2))) * 4;
    if (r > far[at]) { far[at] = r; far[at + 1] = x; far[at + 2] = y; far[at + 3] = z; } if (y > high[at] || high[at + 3] === -1) { high[at] = y; high[at + 1] = x; high[at + 2] = y; high[at + 3] = z; }
    if (r > all.wide) all.wide = r;
  }
  for (const a of [far, high]) for (let i = 0; i < a.length; i += 4) if (far[i] >= 0) all.points.push(a[i + 1], a[i + 2], a[i + 3]);
  return all;
}
/** How those points lie in a picture taken from `turn` round and as steeply as `ring`: its middle and half its size (m), and how much of each corner is empty (left and low, right and low, left and high, right and high). */
function frameOf(P, turn, [s, c]) {
  const ca = Math.cos(turn), sa = Math.sin(turn), at = new Float32Array(P.length / 3 * 2); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0, k = 0; i < P.length; i += 3, k += 2) { const x = P[i] * ca - P[i + 2] * sa, y = P[i + 1] * c - (P[i] * sa + P[i + 2] * ca) * s; at[k] = x; at[k + 1] = y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = (x1 - x0) / 2, h = (y1 - y0) / 2, m = [0, 0, 0, 0];
  for (let k = 0; k < at.length; k += 2) { const u = (at[k] - cx) / w, v = (at[k + 1] - cy) / h; m[0] = Math.max(m[0], -u - v); m[1] = Math.max(m[1], u - v); m[2] = Math.max(m[2], v - u); m[3] = Math.max(m[3], u + v); }
  return { cx, cy, w, h, cut: m.map((v) => Math.min(0.97, Math.max(0, 2 - v))) };
}
/** Set the pictures out on the sheet in rows, the tallest first. How high that comes to; Infinity if it is too much. */
function setOut(list, smaller) {
  for (const q of list) { const room = (m) => Math.min(TILE, Math.ceil((2 * m * FINE[q.ring] * smaller + 2 * EDGE) / 16) * 16); q.wide = room(q.box.w); q.high = room(q.box.h); }
  const rows = []; let top = 0;
  for (const q of [...list].sort((a, b) => b.high - a.high || b.wide - a.wide)) {
    let r = rows.find((o) => o.high >= q.high && o.x + q.wide <= SHEET[0]); if (!r) { rows.push(r = { x: 0, y: top, high: q.high }); top += q.high; }
    q.x = r.x; q.y = r.y; r.x += q.wide;
  }
  return top;
}
/** The mean colour of a picture where something is on it. */
function meanOf(tex) {
  let d = tex.image.data; if (!d) { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 32; x.drawImage(tex.image, 0, 0, 32, 32); d = x.getImageData(0, 0, 32, 32).data; }
  const m = [0, 0, 0], step = Math.max(1, Math.floor(d.length / 4 / 9000)) * 4; let n = 0;
  for (let i = 0; i < d.length; i += step) if (d[i + 3] > 127) { m[0] += d[i]; m[1] += d[i + 1]; m[2] += d[i + 2]; n++; }
  return m.map((v) => v / Math.max(1, n) / 255);
}
/** The mean colour of a part of a tree: its picture, its corners' own shade and its material's colour together. */
function colourOf(f) {
  const m = meanOf(f.mat.map), c = f.geo.attributes.color, k = f.mat.color, s = [1, 1, 1];
  if (c) { s.fill(0); let n = 0; for (let i = 0; i < c.count; i += 7) { s[0] += c.getX(i); s[1] += c.getY(i); s[2] += c.getZ(i); n++; } for (let i = 0; i < 3; i++) s[i] /= n; }
  return [m[0] * s[0] * k.r, m[1] * s[1] * k.g, m[2] * s[2] * k.b];
}

/** The camera that takes them: each copy of a shape is turned for its own picture and put into its own place on the large sheet they are first drawn on. `what`: a part of a tree (partOf), 'twig' (a spray of twigs in place of leaves) or 'cane' (a bamboo's: as green and as bright as its leaves, and taken for one of them; as wood, each dot between the two came out dark). */
const taker = (f, what, mean) => new THREE.ShaderMaterial({
  extensions: { derivatives: true }, side: THREE.DoubleSide,
  uniforms: { map: { value: what === 'twig' ? twigPicture() : f.mat.map }, tone: { value: new THREE.Vector4(...(what === 'wood' ? WOOD : what === 'flower' ? FLOWER : f.few ? LEAF_F : LEAF)) }, mean: { value: what === 'twig' ? 1 : 3 / Math.max(0.02, mean[0] + mean[1] + mean[2]) }, how: { value: new THREE.Vector4(/wood|cane/.test(what) ? 0 : what === 'twig' ? 2 : 1, /\|round/.test(f.mat.customProgramCacheKey()) ? 1 : 0, ...(/\|crownshade/.test(f.mat.customProgramCacheKey()) ? [0.14, 0.44] : /\|edgeon/.test(f.mat.customProgramCacheKey()) ? [0.07, 0.24] : [-2, -1])) }, ink: { value: f.mat.color } },
  vertexShader: `attribute vec3 color; attribute vec4 aTwig, aTurn, aPlace, aFrame; uniform vec4 how; varying vec2 vAt; varying vec3 vShade, vN, vP;
    void main() {
      vec3 right = vec3(aTurn.x, 0.0, -aTurn.y), up = vec3(-aTurn.y * aTurn.w, aTurn.z, -aTurn.x * aTurn.w), toward = vec3(aTurn.y * aTurn.z, aTurn.w, aTurn.x * aTurn.z);
      vP = vec3(dot(position, right), dot(position, up), dot(position, toward)); vN = vec3(dot(normal, right), dot(normal, up), dot(normal, toward)); vShade = color; vAt = uv;
      gl_Position = vec4(aPlace.xy + (vP.xy - aFrame.xy) * aFrame.zw * aPlace.zw, -vP.z / 30.0, 1.0);
      if (how.x > 1.5) { float k = floor(fract(aTwig.z * 41.7) * 4.0); vAt = vec2(mod(k, 2.0), floor(k * 0.5)) * 0.5 + 0.5 * aTwig.xy; if (aTwig.w < 0.5) gl_Position = vec4(0.0, 0.0, 2.0, 1.0); } // (a spray of twigs where the leaves were: core/bare.js)
    }`,
  // (what a tree shows a hundred metres off, not close to: there its leaves' picture is read from one of its small versions, and its leaves are the fuller for it, core/materials.js edgeOn)
  fragmentShader: `uniform sampler2D map; uniform vec4 tone; uniform float mean; uniform vec4 how; uniform vec3 ink; varying vec2 vAt; varying vec3 vShade, vN, vP;
    void main() {
      vec4 c = texture2D(map, vAt, ${f1(AWAY)}); vec3 face = normalize(cross(dFdx(vP), dFdy(vP))), n = normalize(vN); float b = dot(c.rgb * vShade * ink, vec3(0.3333)) * mean;
      if (how.x < 0.5) { if (!gl_FrontFacing) discard; }
      else {
        vec2 ux = dFdx(vAt) * 1024.0, uy = dFdy(vAt) * 1024.0; float p = dot(ux, ux), q = dot(uy, uy);
        if (how.x > 1.5) { b = 0.8 * vShade.g; if (c.a * 2.0 < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; } // (the same dots for all of them, as near you: two thin sprays one over the other are no thicker than one)
        else if (c.a * (1.0 + 0.125 * max(0.0, log2(max(max(min(p, q), max(p, q) / 16.0), 1e-6)) + ${f1(2 * AWAY)})) * smoothstep(how.z, how.w, abs(face.z)) < 0.5) discard;
        if (how.y < 0.5 && !gl_FrontFacing) n = -n;
      }
      vec2 p = n.xy / max(1.0 + n.z, 0.001); p *= min(1.0, 1.7 / max(length(p), 0.001)); // (the whole ball of ways laid flat, but for the last bit straight away from you)
      gl_FragColor = vec4(mix(tone.x, tone.y, clamp((b - tone.z) / (tone.w - tone.z), 0.0, 1.0)), p / 3.5 + 0.5, 1.0);
    }`,
});
/** How many of its smaller versions further down a leaf's picture is read. */
const AWAY = 2.3;
/** Each is drawn four times as wide and as high as it is kept, and brought down: what is there times how much of the dot it covers. */
const BIG = 2048, PLACES = 4; // (the large sheet, and how many places it has along each side at the most; for larger pictures fewer)
const bringDown = () => {
  const g = new THREE.BufferGeometry(), n = PLACES * PLACES; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 8), 2));
  g.setIndex(Array.from({ length: n * 6 }, (_, i) => Math.floor(i / 6) * 4 + [0, 1, 2, 2, 1, 3][i % 6]));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { big: { value: null } }, blending: THREE.NoBlending, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D big; varying vec2 at; void main() { vec2 o = vec2(1.0, -1.0) / ${f1(BIG)}; gl_FragColor = 0.25 * (texture2D(big, at + o.xx) + texture2D(big, at + o.xy) + texture2D(big, at + o.yx) + texture2D(big, at + o.yy)); }`,
  }));
  m.frustumCulled = false; return m;
};

/**
 * Take all the pictures. `rest`: awaited now and then, so that the page is not held up (ui/loading.js paint). Gives the sheet (`sheet`), the numbers that go with it (`numbers`, read by CARD_GLSL),
 * the kinds in order (`kinds`: their names), the colour of the flowers of the one kind that has any (`flowers`: the wisteria), and for each shape (its trunk) which kind and which of its shapes it is (`of`: kind * 8 + shape).
 */
async function takePictures(renderer, rest) {
  const kinds = [], flowers = new THREE.Color(1, 1, 1), of = new Map(), list = [], numbers = new Float32Array(ROW * ROW * 4), put = (row, ...v) => numbers.set(v, row * 4);
  let since = performance.now(); const pause = async (ms = 24) => { if (rest && performance.now() - since > ms) { await rest(); since = performance.now(); } };
  for (const fam of [...FAM_KEYS, 'blossom', 'bonsai']) {
    const shapes = shapesOf(fam); if (!shapes.length) continue;
    const kind = kinds.length, at = kind * OF_KIND, first = shapes[0], has = (p) => first.find((f) => partOf(f) === p), leaf = has('leaf'), flower = has('flower'), wood = has('wood'), sets = []; kinds.push(fam);
    shapes.forEach((forms, i) => { of.set(forms[0].geo, kind * 8 + i); if (flower) forms.forEach((f) => { f.few = true; }); });
    if (leaf) sets.push('leaf'); if (!leaf || (leaf.geo.attributes.aTwig && !/bamboo|wisteria/.test(fam))) sets.push('bare'); // (the evergreens are never bare)
    const sum = { hi: 0, wide: 0, crown: 0 };
    for (const set of sets) {
      const outlines = shapes.map((forms) => outlineOf(forms, set === 'bare')); if (set === sets[0]) for (const o of outlines) { sum.hi += o.hi / shapes.length; sum.wide += o.wide * 0.85 / shapes.length; sum.crown += (o.crown === Infinity ? 0 : o.crown) / shapes.length; }
      TAKE[set].forEach(([n, views], ring) => {
        const count = Math.min(n, shapes.length), step = (ring ? 2 : 1) * Math.PI / views; put(at + (set === 'bare' ? 4 : 0) + ring, list.length, count, views, step); if (sets.length === 1) put(at + (set === 'bare' ? 0 : 4) + ring, list.length, count, views, step);
        for (let shape = 0; shape < count; shape++) for (let v = 0; v < views; v++) list.push({ kind, set, shape, ring, turn: v * step, n: list.length, forms: shapes[shape], box: frameOf(outlines[shape].points, v * step, RINGS[ring]) });
      });
      await pause();
    }
    const c = (f) => (f ? colourOf(f) : [1, 1, 1]), C = { wood: c(wood), leaf: c(leaf), flower: c(flower) }; if (fam === 'bamboo') C.wood = C.leaf.map((v) => v * 0.7); // (its leaves are tinted yet, its canes are not)
    for (const f of shapes.flat()) f.mean = C[partOf(f)];
    put(at + 8, ...C.leaf, PINE_KINDS.has(fam) ? 1 : /^(blossom|bonsai)$/.test(fam) ? 2 : 0); put(at + 9, ...C.wood, flower ? 1 : 0); if (flower) flowers.setRGB(...C.flower); put(at + 11, sum.hi * 0.5, sum.hi, sum.wide, sum.crown);
  }
  let smaller = 1; while (setOut(list, smaller) > SHEET[1]) smaller *= 0.985;
  const begin = kinds.length * OF_KIND;
  for (const q of list) {
    const row = begin + q.n * OF_PICTURE, b = q.box, inner = [(q.wide / 2 - EDGE), (q.high / 2 - EDGE)];
    put(row, (q.x + q.wide / 2) / SHEET[0], (q.y + q.high / 2) / SHEET[1], inner[0] / SHEET[0], inner[1] / SHEET[1]); put(row + 1, b.cx, b.cy, b.w, b.h); put(row + 2, ...b.cut);
  }
  const table = new THREE.DataTexture(numbers, ROW, ROW, THREE.RGBAFormat, THREE.FloatType); table.needsUpdate = true;

  const rt = new THREE.WebGLRenderTarget(SHEET[0], SHEET[1], { format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: false, depthBuffer: false, stencilBuffer: false }), big = new THREE.WebGLRenderTarget(BIG, BIG, { format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, stencilBuffer: false });
  const stage = new THREE.Scene(), print = new THREE.Scene(), down = bringDown(), cam = new THREE.Camera(), takers = new Map(), own = 'aTurn aPlace aFrame'.split(' '); print.add(down); down.material.uniforms.big.value = big.texture;
  const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), target = renderer.getRenderTarget(), auto = renderer.autoClear, set = () => { renderer.autoClear = false; renderer.setClearColor(0x000000, 0); }, back = () => { renderer.setRenderTarget(target); renderer.setClearColor(clear, alpha); renderer.autoClear = auto; };
  set(); renderer.setRenderTarget(rt); renderer.clear();
  const P = down.geometry.attributes.position, U = down.geometry.attributes.uv, room = (q) => Math.min(PLACES, Math.floor(BIG / 4 / Math.max(q.wide, q.high)));
  for (let i = 0, next = 0; i < list.length; i = next) {
    const side = room(list[i]), groups = new Map(); while (next < list.length && next - i < side * side && room(list[next]) === side) next++;
    const some = list.slice(i, next), last = next >= list.length;
    some.forEach((q, k) => {
      const px = (k % side + 0.5) / side, py = (Math.floor(k / side) + 0.5) / side, w = q.wide * 4 / BIG, h = q.high * 4 / BIG, [s, c] = RINGS[q.ring]; // (the middle and the size of its place, 0..1)
      const g = q.forms[0].geo.uuid + q.set, o = groups.get(g) || groups.set(g, { q, aTurn: [], aPlace: [], aFrame: [] }).get(g);
      o.aTurn.push(Math.cos(q.turn), Math.sin(q.turn), c, s); o.aPlace.push(px * 2 - 1, py * 2 - 1, (q.wide * 4 - 8 * EDGE) / BIG, (q.high * 4 - 8 * EDGE) / BIG); o.aFrame.push(q.box.cx, q.box.cy, 1 / q.box.w, 1 / q.box.h);
      for (let v = 0; v < 4; v++) { const x = v & 1, y = v >> 1; P.setXYZ(k * 4 + v, ((q.x + x * q.wide) / SHEET[0]) * 2 - 1, ((q.y + y * q.high) / SHEET[1]) * 2 - 1, 0); U.setXY(k * 4 + v, px + (x - 0.5) * w, py + (y - 0.5) * h); }
    });
    for (const o of groups.values()) for (const f of o.q.forms) {
      const part = partOf(f), bare = o.q.set === 'bare'; if (bare && (part === 'flower' || (part === 'leaf' && !f.geo.attributes.aTwig))) continue;
      const what = bare && part === 'leaf' ? 'twig' : part === 'wood' && kinds[o.q.kind] === 'bamboo' ? 'cane' : part, key = f.mat.uuid + what; if (!takers.has(key)) takers.set(key, taker(f, what, f.mean));
      const g = new THREE.InstancedBufferGeometry(); g.index = f.geo.index; for (const name of ['position', 'normal', 'uv', 'color', 'aTwig']) if (f.geo.attributes[name]) g.setAttribute(name, f.geo.attributes[name]);
      for (const name of own) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(o[name]), 4)); g.instanceCount = o.aTurn.length / 4;
      const m = new THREE.Mesh(g, takers.get(key)); m.frustumCulled = false; stage.add(m);
    }
    renderer.setRenderTarget(big); renderer.clear(); renderer.render(stage, cam);
    P.needsUpdate = U.needsUpdate = true; down.geometry.setDrawRange(0, some.length * 6); rt.texture.generateMipmaps = last; // (its smaller versions are made once, with the last picture)
    renderer.setRenderTarget(rt); renderer.render(print, cam);
    for (const m of [...stage.children]) { stage.remove(m); const g = m.geometry; g.index = null; for (const name in g.attributes) if (!own.includes(name)) g.deleteAttribute(name); g.dispose(); } // (the shapes themselves belong to the trees)
    if (!last) { back(); await pause(); set(); }
  }
  { const gl = renderer.getContext(), t = renderer.properties.get(rt.texture).__webglTexture; if (renderer.capabilities.isWebGL2 && t) { renderer.state.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 4); renderer.state.unbindTexture(); } } // (smaller still, and one tree would run into the next)
  back(); big.dispose(); down.geometry.dispose(); down.material.dispose(); takers.forEach((m) => m.dispose());
  return { sheet: rt.texture, numbers: table, kinds, flowers, of, begin, smaller, count: list.length };
}

// ───────────── how a card is drawn ─────────────
/** What a card's shader hands on to its dots. */
const HANDED = `varying vec3 vAt; varying vec4 vHaze; varying vec4 vLamp; varying vec3 vFarAt; varying vec4 vLeaf; varying vec4 vWood; varying vec4 vSun; varying vec4 vTop; varying vec4 vWhat;
    #ifdef TWO_VIEWS
    varying vec3 vAt2; varying vec4 vIn; varying vec4 vSpin;
    #endif
  `;
/** The numbers that go with the pictures, and which of a tree's is to be seen. */
const READ = (begin) => `uniform highp sampler2D tNumbers;
    vec4 row(float i) { return texture2D(tNumbers, (vec2(mod(i, ${ROW}.0), floor(i / ${ROW}.0)) + 0.5) / ${ROW}.0); }
    // (Q: a kind's pictures at one height: the first, of how many shapes, from how many ways round, the angle between two; m: which way round, counted from the tree's own front; flip: -1 where it is to be shown mirrored)
    float pictureOf(vec4 Q, float ring, float shape, float twin, float m, out float flip) {
      float v = mod(m, ring < 0.5 ? 2.0 * Q.z : Q.z); flip = twin; if (ring < 0.5 && v > Q.z - 0.5) { v -= Q.z; flip = -twin; }
      return ${begin}.0 + ${OF_PICTURE}.0 * (Q.x + mod(shape, Q.y) * Q.z + v);
    }
    // One picture of a tree, and how it is to lie on the card, seen from the direction 'to' (toward you) and 'way' round (from the tree's front): at the height 'ring' the nearest one, or ('next') the one beside that
    struct View { float p, off, flip, tall; vec2 spin, mid, wide; vec4 where; }; // (its number; how far from it you are, from one to the next; mirrored; how much taller it is shown than it was taken; how far it is turned in its own plane (cosine and sine); its middle and half its size on the card (m); where it lies on the sheet)
    View viewOf(float at, float ring, float shape, vec3 to, float way, bool next, vec4 about) {
      vec2 steep = ring < 0.5 ? vec2(${RINGS[0].map(f1)}) : ring < 1.5 ? vec2(${RINGS[1].map(f1)}) : ring < 2.5 ? vec2(${RINGS[2].map(f1)}) : vec2(${RINGS[3].map(f1)});
      View V; vec4 Q = row(at + ring); float twin = shape > Q.y - 0.5 && mod(floor(shape / Q.y), 2.0) > 0.5 ? -1.0 : 1.0, x = twin * way / Q.w, m = floor(x + 0.5); V.off = x - m; if (next) m += V.off < 0.0 ? -1.0 : 1.0;
      V.p = pictureOf(Q, ring, shape, twin, m, V.flip); V.where = row(V.p); vec4 box = row(V.p + 1.0);
      float a = ring > 1.5 ? twin * (x - m) * Q.w * steep.x : 0.0; V.spin = vec2(cos(a), sin(a)); // (from high up it turns under you as you fly round it)
      // (seen a little steeper or less steeply than it was taken, it is that much shorter or taller: so a tree keeps its height as one picture gives way to the next)
      float flat1 = length(to.xz); vec2 half1 = vec2(about.z, about.y - about.x); V.tall = ring > 1.5 ? length(half1 * vec2(to.y, flat1)) / length(half1 * steep) : 1.0; // (from high up as an egg would be)
      float up1 = ring > 1.5 ? 1.0 : ((about.y - about.x) * flat1 + about.z * max(to.y, 0.0)) / ((about.y - about.x) * steep.y + about.z * steep.x), down1 = ring > 1.5 ? 1.0 : flat1 / steep.y;
      vec2 e = vec2(box.y - box.w, box.y + box.w) - about.x * steep.y; e *= vec2(e.x < 0.0 ? down1 : up1, e.y < 0.0 ? down1 : up1); V.mid = vec2(V.flip * box.x, 0.5 * (e.x + e.y)); V.wide = vec2(box.z, 0.5 * (e.y - e.x)); return V;
    }
  `;
/** Every tree its own lean, twist and stretch, as core/materials.js treeWarp gives them to the trees near you (word for word: the card must stand as its tree does). */
const WARP = `
    float twHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float twNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(twHash(i), twHash(i + vec2(1.0, 0.0)), f.x), mix(twHash(i + vec2(0.0, 1.0)), twHash(i + vec2(1.0, 1.0)), f.x), f.y); }
  `;
/** The haze, worked out at a card's corners: its colour, and how much of it. Where the trees near you give way to the cards it is theirs, with what pools in low ground (core/atmosphere.js); further off, by degrees, that of the far land they stand on (world/terrain.js farHaze). */
const HAZE = `vec4 landHaze() {
      #ifdef USE_FOG
      float off = length(vFogPos), fog0 = smoothstep(fogNear, fogFar, fogDepth), near0 = fogHeight.w > 0.5 ? 1.0 - (1.0 - fog0) * exp(-lowHaze(vFogPos)) : fog0;
      float gFog = max(mix(near0, fog0 * uHazeCap + (1.0 - uHazeCap) * (1.0 - exp(-off / 3500.0)), smoothstep(100.0, 240.0, off)), seaMist());
      ${SEEN_GLSL}return vec4(meadowHazeCool(meadowHaze(fogColor, fogGlow, seen, fogSunView), seen, fogSunView, fogCool), gFog);
      #else
      return vec4(0.0);
      #endif
    }
  `;
/**
 * A card's vertex shader. `place`: GLSL that says which tree it is: `foot` (where it stands), `turn` (how it is turned), `own` (a number of its own), `kind`, `shape`, `size` (how wide, how high, how far
 * bent), `tint`, `bare` (0 or 1), `show` (how much of it is there, 0..1) and `snow` (how much lies on it).
 */
const vertexOf = (begin, head, place) => `${HANDED}${head}
    uniform vec3 uCamF; uniform float uHazeCap; uniform vec4 uLeaf;
    #include <common>
    #include <packing>
    #include <bsdfs>
    #include <lights_pars_begin>
    #include <fog_pars_fragment>
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
    ${CLOUD_LIGHT_GLSL}
    #endif
    ${HAZE}${READ(begin)}${WARP}
    void main() {
      ${place}
      if (show <= 0.004) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
      float at = kind * ${OF_KIND}.0; vec4 leafy = row(at + 8.0), woody = row(at + 9.0), about = row(at + 11.0); // (about: the height of its middle and of its top, half its width, and where its crown begins)
      vec2 lean = vec2(0.0); float stretch = 0.0;
      if (leafy.w != 1.0) { // (firs stand as they were made)
        vec2 ip = foot.xz; turn += (twHash(ip + 7.7) - 0.5) * 1.5 * smoothstep(1.0, 5.0, about.y * 0.7); stretch = (twHash(ip + 11.3) - 0.5) * 0.2;
        lean = (vec2(twNoise(ip * 0.018), twNoise(ip * 0.018 + 17.3)) - 0.5) * 1.6 + (vec2(twHash(ip), twHash(ip + 3.1)) - 0.5) * 1.1;
      }
      vec3 middle = foot + vec3(0.0, about.x * size.y, 0.0), to = uCamF - middle; float away = max(length(to), 0.01); to /= away; to = normalize(to + vec3(0.0, 0.0, 1e-4));
      // from how steeply above, and which way round, it is seen: the pictures nearest to that (each tree goes over from one height to the next at a moment of its own)
      vec3 over = to.y - vec3(${f1(OVER[0])}, ${f1(OVER[1])}, ${f1(OVER[2])}) - (fract(own * 57.31) - 0.5) * vec3(0.09, 0.09, 0.03); float ring = dot(step(0.0, over), vec3(1.0)), way = atan(to.x, to.z) - turn; at += bare * 4.0;
      View A = viewOf(at, ring, shape, to, way, false, about); vec2 lo = A.mid - A.wide, hi = A.mid + A.wide, trim = vec2(0.0);
      #ifdef TWO_VIEWS
      // (near the middle between two of them, beside one another or one above the other, the second comes in: so a tree turns as you pass it, and does not jump. k2: how far that has gone, 1 at the middle, where they change places)
      vec3 close = 1.0 - abs(over) / vec3(0.035, 0.035, 0.012); float k2 = smoothstep(0.4, 0.5, abs(A.off)) * step(ring, 2.5), k3 = smoothstep(0.0, 1.0, max(close.x, max(close.y, close.z))), ring2 = ring;
      if (k3 > k2) { k2 = k3; vec3 o = step(over, vec3(0.0)); ring2 = close.x > 0.0 ? o.x : close.y > 0.0 ? 1.0 + o.y : 2.0 + o.z; }
      View B = viewOf(at, ring2, shape, to, way, ring2 == ring, about); mat2 unA = mat2(A.spin.x, A.spin.y, -A.spin.y, A.spin.x), unB = mat2(B.spin.x, B.spin.y, -B.spin.y, B.spin.x), spin = unA * mat2(B.spin.x, -B.spin.y, B.spin.y, B.spin.x); float t2 = B.tall / A.tall; // (spin: from the second's own plane to that of the first)
      if (k2 > 0.0) { mat2 back = unA * mat2(B.spin.x, -B.spin.y * t2, B.spin.y, B.spin.x * t2); vec2 mid = back * B.mid, wide = abs(back[0]) * B.wide.x + abs(back[1]) * B.wide.y; lo = min(lo, mid - wide); hi = max(hi, mid + wide); } else
      #endif
      if (position.z > 0.5) { vec4 c = row(A.p + 2.0); bool r = A.flip * position.x > 0.0; float k = position.y < 0.0 ? (r ? c.y : c.x) : (r ? c.w : c.z); trim = position.z > 1.5 ? vec2(k, 0.0) : vec2(0.0, k); } // (the empty corners left out)
      vec2 dot2 = mix(lo, hi, position.xy * (1.0 - trim) * 0.51 + 0.5), in1 = vec2(A.flip, 1.0) * (dot2 - A.mid) / A.wide; vAt.xy = A.where.xy + in1 * A.where.zw; // (where on the card: metres from its tree's middle, to the right as you see it and up)
      #ifdef TWO_VIEWS
      vec2 in2 = vec2(B.flip, 1.0) * (unB * vec2(A.spin.x * dot2.x + A.spin.y * dot2.y, (A.spin.x * dot2.y - A.spin.y * dot2.x) / t2) - B.mid) / B.wide; vAt2 = vec3(B.where.xy + in2 * B.where.zw, k2); vIn = vec4(in1, in2); vSpin = vec4(A.flip * B.flip * spin[0].x, B.flip * spin[0].y, A.flip * spin[1].x, spin[1].y);
      #endif
      // the card faces you, about the middle of its tree; seen from along the ground it stands upright
      vec3 side = normalize(vec3(to.z, 0.0, -to.x)), up = cross(to, side), stand = normalize(mix(vec3(0.0, 1.0, 0.0), up, smoothstep(0.08, 0.26, to.y))); vec2 on = vec2(A.spin.x * dot2.x + A.spin.y * dot2.y, (A.spin.x * dot2.y - A.spin.y * dot2.x) * A.tall);
      float flat1 = length(to.xz), tall = clamp(about.x + on.y * flat1, 0.0, about.y), h = clamp(tall / 6.5, 0.0, 1.4);
      vec3 from = side * (on.x * size.x) + stand * (on.y * mix(size.x, size.y, flat1) / max(dot(stand, up), 0.3));
      vec3 transformed = middle + from; transformed.xz += lean * h * h; transformed.y += tall * size.y * stretch * smoothstep(0.3, 0.75, h);
      if (size.z != 0.0) { float t = tall * size.y; transformed.z += t * sin(size.z); transformed.y -= t * (1.0 - cos(size.z)); } // (bent by the wind)
      #include <project_vertex>
      // (one distance for the whole of a card, its tree's middle, or from above a little nearer: of two trees one stands before the other. Each at its own, two that touch cut each other along a straight line)
      { float vz = (viewMatrix * vec4(middle, 1.0)).z + 0.6 * about.z * size.x * smoothstep(0.1, 0.5, to.y); gl_Position.z = (projectionMatrix[2].z * vz + projectionMatrix[3].z) / -vz * gl_Position.w; }
      // the light, as the card sees it: from its right, from above, from your side; and how much of it the clouds let through
      vec3 L = vec3(0.0, 1.0, 0.0);
      #if NUM_DIR_LIGHTS > 0
      L = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
      #endif
      { vec3 r = A.flip * (A.spin.x * side - A.spin.y * up), u = A.spin.y * side + A.spin.x * up; vSun = vec4(dot(L, r), dot(L, u), dot(L, to), 1.0); vTop = vec4(r.y, u.y, to.y, snow); }
      #ifdef USE_FOG
      vFogPos = (viewMatrix * vec4(middle, 1.0)).xyz;
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      vSun.w = cloudLight( directionalShadowMap[ 0 ] );
      #endif
      fogDepth = -mvPosition.z; vFogPos = mvPosition.xyz;
      #endif
      vHaze = landHaze();
      vLamp = vec4(0.0);
      #ifdef USE_FOG
      vLamp.rgb = meadowLamps(vFogPos) * 1.4;
      #endif
      #if NUM_POINT_LIGHTS > 0
      {
        GeometricContext g; IncidentLight lamp; g.position = mvPosition.xyz; g.normal = vec3(0.0, 0.0, 1.0); g.viewDir = vec3(0.0, 0.0, 1.0);
        #pragma unroll_loop_start
        for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) { getPointDirectLightIrradiance( pointLights[ i ], g, lamp ); if ( lamp.visible ) vLamp.rgb += lamp.color * 0.5; }
        #pragma unroll_loop_end
      }
      #endif
      vLamp.w = (tall - about.w - 0.3) / max(about.y - about.w - 0.3, 0.1); // (how high in its crown)
      if (bare > 0.5) tint = mix(vec3(dot(tint, vec3(0.3333))), tint, 0.65); // (grey-brown wood)
      vLeaf = vec4((bare > 0.5 ? tint : tint * leafy.rgb) * (1.0 - 0.07 * smoothstep(0.2, 0.6, to.y)), 1.0 - bare); vWood = vec4(woody.rgb, leafy.w > 1.5 ? -leafy.g : woody.w); // (w: over 0, it has flowers; under it, how bright a blossom's petals are)
      float through = max(-vSun.z, 0.0), sheen = 1.0 - sqrt(max(0.0, 0.5 + 0.5 * vSun.z)); through *= through; sheen *= sheen; sheen *= sheen * (1.0 - sqrt(max(0.0, 0.5 + 0.5 * vSun.z)));
      vAt.z = 0.46 * (0.04 + 0.96 * sheen); // (what the sun glances off them)
      vWhat = vec4(show, leafy.w > 1.5 ? 1.0 - bare : leafy.w > 0.5 ? -1.0 : 0.0, smoothstep(0.2, 0.5, to.y), uLeaf.y * through * through * 0.32); // (light through its leaves, toward the sun: core/materials.js leafLight, through the metres of crown it takes where no shadow map says)
      // for the far shadows (Ultra, world/lights.js) a place on the card asks for its shade where the card turned to the light stands (cardShadow), so that a tree never lies in its own, and one just behind another does so a little
      // (all those cards are parallel: a sharp line between lit and shaded came out as dots); the crown's own light and dark side come from its roundness
      if (to.y < 0.33) { vec3 v = vec3(dot(L, side), dot(L, up), dot(L, to)), out1 = normalize(vec3(to.x, 0.0, to.z)); float flat2 = max(length(v.xz), 0.05), ahead = on.x * size.x * v.x / flat2; vFarAt = (viewMatrix * vec4(transformed - ahead * vec3((side.x * v.x + out1.x * v.z) / flat2, min(v.y / flat2, 4.0), (side.z * v.x + out1.z * v.z) / flat2), 1.0)).xyz; }
      else vFarAt = (viewMatrix * vec4(foot + vec3(0.0, about.y * size.y * 0.9, 0.0), 1.0)).xyz;
    }`;
/** Its dots: what is there and how it lies, from the picture; then the light the trees near you are lit by (world/kitplants.js crownStd and crownShade, core/materials.js weatherize, leafLight and blossomGlow). */
const FRAGMENT = `${HANDED}
    #define FAR_AT vFarAt
    #define FAR_GAP( g ) smoothstep( 1.0, 5.0, g )
    #define SNOW_AMOUNT vTop.w
    uniform sampler2D map; uniform float uNeon; uniform float uWet; uniform vec3 uFlower; ${THROUGH_GLSL}
    #include <common>
    #include <packing>
    #include <bsdfs>
    #include <lights_pars_begin>
    #include <fog_pars_fragment>
    #include <shadowmap_pars_fragment>
    void main() {
      vec4 t = texture2D(map, vAt.xy, -0.7); // (a little sharper than it would be read of itself: at the nearest a dot of it is a dot of the screen)
      #ifdef TWO_VIEWS
      vec2 dx = dFdx(vAt.xy) * vec2(${SHEET.map((v) => v.toFixed(1))}), dy = dFdy(vAt.xy) * vec2(${SHEET.map((v) => v.toFixed(1))});
      if (vAt2.z > 0.0) { // (on the whole of a card or nowhere: so it is told how small it is read, and all the others are spared the second look)
        vec4 u = textureLod(map, vAt2.xy, 0.5 * log2(max(max(dot(dx, dx), dot(dy, dy)), 1e-6)) - 0.7), on = step(abs(vIn), vec4(1.06)); u.gb = 0.5 * u.a + mat2(vSpin.xy, vSpin.zw) * (u.gb - 0.5 * u.a); t *= on.x * on.y; u *= on.z * on.w;
        // (the second comes in spray by spray, the brightest first, until at the middle of each place the brighter of the two is seen, whichever is the first: so a crown is whole and sharp all the while. Blended it was blurred, and where only the second had leaves a ghost of a tree)
        // (at a rim the one shows behind the other: else a thin line of ground ran between them)
        vec2 come = clamp(10.0 * (u.r + 0.1 * u.a + 1.2 * (vAt2.z - 1.0) - vec2(0.0, t.r + 0.1 * t.a)) + 0.5, 0.0, 1.0); t = mix(t + (1.0 - t.a) * come.x * u, u + (1.0 - u.a) * t, come.y);
      }
      #endif
      float cover = (vLeaf.w < 0.5 ? clamp(1.3 * t.a - 0.08, 0.0, 1.0) : t.a) * clamp(8.0 * (vLeaf.w < 0.5 ? -t.r / max(t.a, 0.004) : t.r / max(t.a, 0.004) - 1.0) + 9.2 * vWhat.x, 0.0, 1.0); // (twigs are thinner than a dot of the picture: a little more there, a little less between, or a bare crown was a cloud. And as a card comes or goes it is there spray by spray, the brightest first and the wood last, or where it is bare the wood first: as a veil it was a ghost beside its own tree, wherever the two outlines differ)
      #if __VERSION__ >= 300
      cover += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) * 0.24 * (1.0 - abs(2.0 * cover - 1.0)); // (each dot has four samples to fill: between two fifths and three, now the one, now the other)
      if (cover < 0.1) discard;
      #else
      if (cover < 0.42) discard;
      #endif
      vec3 c = t.rgb / t.a; vec2 p = (c.gb - 0.5) * 3.5; float q = dot(p, p); vec3 n = vec3(2.0 * p, 1.0 - q) / (1.0 + q); // (many leaves face away from you: those of a crown's far side, through its gaps)
      float leaf = smoothstep(0.2, 0.28, c.r), nl = dot(n, vSun.xyz), sunny = 0.5 * (nl + sqrt(nl * nl + 0.015)), up = dot(n, vTop.xyz); // (one dot holds many leaves that lie this way and that: where the sun only grazes them as a whole, some still catch it)
      float bright = vWood.w > 0.5 ? ${brightOf(LEAF_F)} : ${brightOf(LEAF)};
      float hue = vWhat.y > 0.5 || vLeaf.w < 0.5 ? 0.0 : clamp(0.25 * (bright - 1.0), -0.12, 0.12); // (as on the trees: the brighter a spray of leaves, the yellower)
      vec3 d = mix(vWood.rgb * ${brightOf(WOOD)}, vLeaf.rgb * bright * vec3(1.0 + hue, 1.0 + 0.25 * hue, 1.0 - hue), leaf);
      if (vWood.w > 0.5) d = mix(d, uFlower * ${brightOf(FLOWER)}, smoothstep(0.56, 0.64, c.r));
      vec3 own = vec3(0.0); bool blossom = vWhat.y > 0.5 && c.r > 0.24;
      if (blossom) { // (in one soft mass, rose underneath and paler on top; a little light of its own)
        float h = clamp(mix(vLamp.w, 0.5 + 0.55 * up, vWhat.z), 0.0, 1.0);
        d *= mix(vec3(0.94, 0.88, 0.91), vec3(1.0), smoothstep(0.0, 0.8, h)); d = mix(d, vec3(dot(d, vec3(0.3333))), 0.42 * ${pinkOf('d')} * (1.0 - uNeon)) * 0.74;
        d = mix(d, vec3(max(d.r, max(d.g, d.b))) * vec3(1.0, 0.93, 1.0), 0.22 * smoothstep(0.55, 1.0, h) + 0.36 * smoothstep(0.55, 1.0, -vWood.w * bright)); own = d * 0.12 * (1.0 - uNeon);
      }
      d = mix(d * (1.0 - uWet * 0.38), vec3(0.93, 0.95, 0.99), SNOW_AMOUNT * (vWhat.y < -0.5 ? smoothstep(0.22, 0.74, up * 0.55 + 0.14 + 0.27 * vTop.z) : smoothstep(0.3, 0.75, up)));
      vec3 light = ambientLightColor + vLamp.rgb;
      #if NUM_HEMI_LIGHTS > 0
      light += mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, 0.5 + 0.5 * up);
      #endif
      vec3 lit = own;
      #if NUM_DIR_LIGHTS > 0
      float here = vSun.w; vec3 sun = directionalLights[0].color;
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      if (farLook.z > 0.5) here *= farMapLight(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, 0.0) * mix(0.25, 1.0, smoothstep(-0.25, 0.4, nl)); // (where there are shadows in the middle distance a crown lies in its own on the side away from the sun)
      #endif
      light += sun * (sunny * here); lit += sun * (sunny * here * vAt.z);
      lit += leafThrough(d) * sun * (leaf * (uLeaf.z * (1.0 - min(sunny, 1.0)) + vWhat.w));
      #endif
      lit += d * light;
      if (blossom) { // (held below white in its own hue, and never below a rose; by night it glows)
        lit = max(lit, d * 0.88 * (1.0 - uNeon)); float m = max(lit.r, max(lit.g, lit.b)); if (m > 0.86) lit *= (0.86 + 0.12 * (1.0 - exp(-(m - 0.86) / 0.12))) / m;
        lit = max(lit, mix(d, vec3(dot(d, vec3(0.3333))), 0.35) * 0.513 * uNeon);
      }
      gl_FragColor = vec4(meadowGrade(mix(lit, vHaze.rgb, vHaze.a)), cover);
    }`;

/** The material of a mesh of cards: `head` and `place` as in vertexOf, `uniforms` those they ask for. `key`: its name. (Without WebGL2 a tree goes over from one of its views to the next at once.) */
export function cardMaterial(key, head, place, uniforms = {}) {
  const mat = new THREE.MeshLambertMaterial({ map: set.sheet, side: THREE.DoubleSide }); mat.alphaToCoverage = true; if (set.gl2) mat.defines = { TWO_VIEWS: '' };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tNumbers: { value: set.numbers }, uCamF: camU, uHazeCap: groundU.haze, uLeaf: leafU, uNeon: neonU, uWet: wxU.wet, uFlower: { value: set.flowers }, uSnowFell: wxU.fresh, tSnowLies: snowU.map, uSnowLies: snowU.at }, uniforms);
    sh.vertexShader = vertexOf(set.begin, head, place); sh.fragmentShader = FRAGMENT;
  };
  mat.customProgramCacheKey = () => key; return mat;
}

/** Which tree a card stands for, from the numbers it is given (writeCard). A tree's red says how bare it is (core/bare.js redOf); each card changes at its own moment. */
const TREE = `vec3 foot = aPos.xyz, size = aSize.xyz; float turn = aPos.w, own = aSize.w, kind = floor(aTint.w / 8.0 + 0.01), shape = aTint.w - kind * 8.0, eighths = floor(aTint.r * 0.5 + 0.001), bare = step(0.1 + 0.8 * fract(own * 31.7), eighths / 8.0);
      vec3 tint = vec3(aTint.r - 2.0 * eighths, aTint.gb);`;
const HEAD = 'attribute vec4 aPos; attribute vec4 aSize; attribute vec4 aTint; uniform sampler2D tSnowLies; uniform vec3 uSnowLies; uniform float uSnowFell;', SNOW = 'float snow = max(uSnowFell, texture2D(tSnowLies, (foot.xz - uSnowLies.xy) * uSnowLies.z).r);';
/**
 * How much of a card is there. Near you it comes in as you leave its tree behind and goes as you come near, where the real tree stands (each at its own distance, so a wood doesn't change as one). In the
 * woods beyond (`far`) it stands only while its square is too far off to be one of those kept round you; it comes when its square has just been grown; and the further off, the fewer stand, each the
 * larger, down to none at the woods' reach.
 */
const shown = (far) => (far ? `vec2 sq = floor(foot.xz / 57.6) * 57.6; float off0 = distance(foot.xz, uCamF.xz), few = smoothstep(450.0, 1000.0, off0), lot1 = fract(own * 57.31);
      float show = step(${NEAR_WOODS.toFixed(1)}, length(max(max(sq - uCamF.xz, uCamF.xz - sq - 57.6), 0.0))) * (1.0 - smoothstep(0.0, 0.06, lot1 - 1.0 + 0.55 * few)) * (1.0 - smoothstep(0.97, 1.0, off0 / (uReach * (0.75 + 0.25 * lot1)))) * smoothstep(0.0, 1.5, uTimeF - aBorn);
      size.xy *= 1.0 + 0.4 * few;` : 'float show = smoothstep(uCardIn.x, uCardIn.y, distance(foot, uCamF) + (own - 0.5) * 8.0);');
const headOf = (far) => HEAD + (far ? ' uniform float uReach; uniform float uTimeF; attribute float aBorn;' : ' uniform vec2 uCardIn;');

/** The cards as the far shadow map sees them (Ultra, world/lights.js): each turned to the light, so that it casts the whole tree, with the picture taken from there. */
function cardShadow(far) {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uCamF: camU, uToSun: { value: farShade.toSun }, uSheet: { value: set.sheet }, tNumbers: { value: set.numbers }, uReach: woodsU, uTimeF: timeU, uCardIn: cardIn });
    sh.vertexShader = headOf(far).replace(/uniform sampler2D tSnowLies.*?uSnowFell;/, '') + 'uniform vec3 uCamF; uniform vec2 uToSun; varying vec2 vCard;\n' + READ(set.begin) + WARP + sh.vertexShader.replace('#include <begin_vertex>', `${TREE} ${shown(far)}
      float at = kind * ${OF_KIND}.0; vec4 about = row(at + 11.0), Q = row(at + bare * 4.0); float flip, m = floor((atan(uToSun.x, uToSun.y) - turn) / Q.w + 0.5), p = pictureOf(Q, 0.0, shape, 1.0, m, flip); vec4 where = row(p), box = row(p + 1.0);
      vec3 transformed = foot + (vec3(uToSun.y, 0.0, -uToSun.x) * ((flip * box.x + position.x * box.z) * size.x) + vec3(0.0, (box.y + position.y * box.w) * size.y, 0.0)) * step(0.5, show); vCard = where.xy + position.xy * vec2(flip, 1.0) * where.zw;`);
    sh.fragmentShader = 'uniform sampler2D uSheet; varying vec2 vCard;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (texture2D(uSheet, vCard).a < 0.35) discard;');
  };
  mat.customProgramCacheKey = () => 'farforest-shadow' + (far ? '-far' : ''); mat.side = THREE.DoubleSide;
  return mat;
}

// ───────────── the cards ─────────────
const SIZES = { aPos: 4, aSize: 4, aTint: 4 }; // (where it stands and how it is turned; how wide and how high, how far bent, a number of its own; its colour, and which kind and shape)
let set = null, beyond = null;
/** A card's shape: a square less its corners (each corner of a picture is as empty as it is), or a plain one. `z`: 0 the corner itself, 1 and 2 the two ends of the edge that cuts it off. */
const shape = (eight) => {
  const g = new THREE.BufferGeometry(), v = eight ? [[-1, -1, 1], [-1, -1, 2], [1, -1, 2], [1, -1, 1], [1, 1, 1], [1, 1, 2], [-1, 1, 2], [-1, 1, 1]] : [[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0]];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3)); g.setIndex(eight ? [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 7, 4, 5, 6, 4, 6, 7] : [0, 1, 2, 0, 2, 3]); return g;
};
const EIGHT = shape(true), FOUR = shape(false);
/** The plain card, for whoever sets the trees out some other way (world/skywoods.js). */
export const plainCard = () => shape(false);

/** One mesh of `slots` cards, all its buffers made once at full size (their contents are rewritten as trees come and go). */
function cards(slots, sizes, base, mat, shadow) {
  const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position);
  const arr = {}; for (const k in sizes) { arr[k] = new Float32Array(slots * sizes[k]); g.setAttribute(k, new THREE.InstancedBufferAttribute(arr[k], sizes[k])); }
  g.instanceCount = 0;
  const m = new THREE.Mesh(g, mat);
  m.customDepthMaterial = shadow; m.userData.castsFar = true; farCasters.add(m);
  m.receiveShadow = true;
  return { mesh: m, geo: g, arr };
}
/** The same cards laid on the land away from the light, each with the picture of its tree as the light sees it: the shade of the trees past the sun's own shadow map (world/treeshade.js). */
function laidOut(geo) {
  const g = new THREE.InstancedBufferGeometry(); g.index = FOUR.index; g.setAttribute('position', FOUR.attributes.position); for (const k in SIZES) g.setAttribute(k, geo.attributes[k]); g.instanceCount = 0;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { tNumbers: { value: set.numbers }, uSheet: { value: set.sheet }, uSquare: treeShade.uSquare, uSun: treeShade.uSun },
    side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, // (where two shades fall on one another it is no darker)
    vertexShader: `attribute vec4 aPos, aSize, aTint; uniform vec3 uSquare; uniform vec4 uSun; varying vec2 vCard; ${READ(set.begin)}
    void main() {
      ${TREE}
      float at = kind * ${OF_KIND}.0; vec4 about = row(at + 11.0); vec3 to = vec3(uSun.x * uSun.w, uSun.z, uSun.y * uSun.w), over = step(vec3(${f1(OVER[0])}, ${f1(OVER[1])}, ${f1(OVER[2])}), vec3(to.y));
      View A = viewOf(at + bare * 4.0, dot(over, vec3(1.0)), shape, to, atan(to.x, to.z) - turn, false, about); vec2 dot2 = A.mid + position.xy * A.wide, off = vec2(A.spin.x * dot2.x + A.spin.y * dot2.y, (A.spin.x * dot2.y - A.spin.y * dot2.x) * A.tall); vCard = A.where.xy + vec2(A.flip, 1.0) * position.xy * A.where.zw;
      // (seen along the light; what stands so high over the foot in that picture lies on level ground that much further behind it)
      float high = about.x * uSun.w + off.y;
      vec2 land = foot.xz + size.x * off.x * vec2(uSun.y, -uSun.x) - uSun.xy * (size.y * max(high, -about.z * uSun.z) / uSun.z); gl_Position = vec4((land - uSquare.xy) * uSquare.z, 0.0, 1.0);
    }`,
    fragmentShader: 'uniform sampler2D uSheet; varying vec2 vCard; void main() { gl_FragColor = vec4(min(1.0, texture2D(uSheet, vCard).a * 1.1)); }',
  }));
  m.frustumCulled = false; return m;
}
/** Are there pictures of the trees at all? (Without the nature models there are none, and nothing far off can be drawn with them.) */
export const hasCards = () => !!set;
/** Which kinds there are pictures of, by number (world/skywoods.js), and how large they came out (for tests). Null without them. */
export const cardPictures = () => set && { kinds: set.kinds, sheet: set.sheet, smaller: set.smaller, count: set.count, took: set.took, numbers: set.numbers.image.data, begin: set.begin };
/** A mesh of cards for a stretch of the woods beyond (world/farwoods.js): the same pictures, each card with the moment it was grown. */
export function cardBlock(slots) {
  if (!beyond) beyond = [cardMaterial('farforest-far', headOf(true), TREE + SNOW + shown(true), { uReach: woodsU, uTimeF: timeU }), cardShadow(true)];
  return cards(slots, Object.assign({ aBorn: 1 }, SIZES), FOUR, ...beyond);
}

/** Write one tree's card into slot `i` of a mesh's arrays: the tree's own shape, turn, size and colour. */
export function writeCard(a, i, t) {
  if (t.card === undefined) { const forms = world.roundTop.formsOf(t), of = forms.length ? set.of.get(forms[0].geo) : undefined; t.card = of === undefined ? Math.max(0, set.kinds.indexOf(t.type === 'pine' ? 'pine' : 'common')) * 8 : of; }
  // (the broadleaf and blossom trees wear the colour the season gives that very tree, so it does not change as you walk up and its card gives way to the real thing)
  if (t.type !== 'pine' && world.tintTree) world.tintTree(t);
  const c = t.shown || t.color, k = i * 4; a.aPos[k] = t.x; a.aPos[k + 1] = t.y; a.aPos[k + 2] = t.z; a.aPos[k + 3] = t.ry || 0;
  a.aSize[k] = t.sx || t.s; a.aSize[k + 1] = t.sy || t.s; a.aSize[k + 2] = t.rx || 0; a.aSize[k + 3] = lot(t.x, t.z, 7, -5, -9);
  a.aTint[k] = redOf(c.r, t.shown ? t.bare : 0); a.aTint[k + 1] = c.g; a.aTint[k + 2] = c.b; a.aTint[k + 3] = t.card;
}
const NEARER = 48, rank = new Uint8Array(65536), begins = new Uint32Array(NEARER + 1);
/** Show a card for each of these trees (replacing the last lot), the nearest first: what they hide need not be drawn. Returns how many found no free slot. */
export function setFarTrees(trees) {
  if (!set) return 0;
  const n = Math.min(trees.length, CARD_SLOTS), { x, z } = camU.value; begins.fill(0);
  for (let i = 0; i < n; i++) { rank[i] = Math.min(NEARER - 1, Math.hypot(trees[i].x - x, trees[i].z - z) / 6); begins[rank[i] + 1]++; }
  for (let k = 0; k < NEARER; k++) begins[k + 1] += begins[k];
  for (let i = 0; i < n; i++) writeCard(set.arr, begins[rank[i]]++, trees[i]);
  set.geo.instanceCount = treeShade.mesh.geometry.instanceCount = n; treeShade.stale = true;
  if (n) for (const k in SIZES) { const at = set.geo.attributes[k]; at.updateRange.offset = 0; at.updateRange.count = n * SIZES[k]; at.needsUpdate = true; }
  return trees.length - n;
}

/** Take the tree pictures (this needs the renderer, once) and make the cards. They stay empty until setFarTrees. `rest`: see takePictures. */
export async function buildFarForest(renderer, rest) {
  if (!kit || !world.roundTop || !world.roundTop.formsOf) return;
  const t0 = performance.now(), taken = await takePictures(renderer, rest); set = Object.assign(taken, { took: Math.round(performance.now() - t0), gl2: renderer.capabilities.isWebGL2 });
  Object.assign(set, cards(CARD_SLOTS, SIZES, EIGHT, cardMaterial('farforest', headOf(false), TREE + SNOW + shown(false), { uCardIn: cardIn }), cardShadow(false)));
  set.mesh.frustumCulled = false; scene.add(set.mesh); farForest.push(set.mesh); treeShade.mesh = laidOut(set.geo);
}
