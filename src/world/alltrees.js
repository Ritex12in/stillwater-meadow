// All the trees that are grown from code, together, and how they are handed from one thread to another. To grow and paint them takes the page two seconds and more, in one go; so a helper
// does it beside the page (core/beside.js, beside.worker.js) from the first moment on, while the opening plays, and what it sends is what the page would have grown. Where there is no
// helper for it the page grows them itself (core/assets.js). (Nothing here may need core/beside.js: the helper itself reads this file.)
import * as THREE from 'three';
import { procTrees, pixels } from './proctrees.js';
import { newTrees, GROWN } from './newtrees.js';
import { procPines } from './procpines.js';
import { blossomTrees, takeBlossom } from './blossomtrees.js';
import { heathSprays } from './heathsprays.js';
import { berrySprays } from './berrybush.js';

/** Every one of them, and the pictures the heather, the dry shrubs and the berry bushes are made of (world/undergrowth.js), in the kit's shape (core/assets.js): { models: { Oak_1: { Oak_Bark: a shape, … }, … }, tex: { oak_leaves: a picture, … } }. */
export function growAll() {
  const all = { models: {}, tex: {} };
  for (const { models, tex } of [procTrees(), blossomTrees(), newTrees(Object.values(GROWN)), procPines()]) { Object.assign(all.models, models); Object.assign(all.tex, tex); }
  all.tex.heath_sprays = heathSprays(); all.tex.berry_sprays = berrySprays(); return all;
}
/** The same as plain numbers: `sent`, and `goes`, the buffers that are handed over with it, not copied. */
export function packed({ models, tex }) {
  const goes = new Set(), own = (a) => { goes.add(a.buffer); return a; }, shapes = [], pictures = [];
  for (const [tree, parts] of Object.entries(models)) for (const [part, g] of Object.entries(parts)) {
    const { min, max } = g.boundingBox, { center, radius } = g.boundingSphere;
    shapes.push({ tree, part, index: own(g.index.array), has: Object.entries(g.attributes).map(([name, a]) => [name, own(a.array), a.itemSize]), box: [min.toArray(), max.toArray()], ball: [center.toArray(), radius] });
  }
  for (const [name, t] of Object.entries(tex)) pictures.push({ name, data: own(t.image.data), w: t.image.width, h: t.image.height, again: t.wrapS === THREE.RepeatWrapping });
  return { sent: { shapes, pictures }, goes: [...goes] };
}
/** And back: shapes and pictures again, as growAll has them. */
export function unpacked({ shapes, pictures }) {
  const models = {}, tex = {};
  for (const { tree, part, index, has, box, ball } of shapes) {
    const g = (models[tree] ||= {})[part] = new THREE.BufferGeometry(); g.setIndex(new THREE.BufferAttribute(index, 1));
    for (const [name, a, size] of has) g.setAttribute(name, new THREE.BufferAttribute(a, size));
    g.boundingBox = new THREE.Box3(new THREE.Vector3(...box[0]), new THREE.Vector3(...box[1])); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...ball[0]), ball[1]);
  }
  for (const { name, data, w, h, again } of pictures) tex[name] = pixels(data, w, h, again);
  takeBlossom(tex); return { models, tex };
}
