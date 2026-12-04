// Dev tool: the new kinds of tree grown from code (src/world/newtrees.js), none of them in the game yet.
//   /tools/studio/newtrees.html              one of each, side by side, at their own heights
//   /tools/studio/newtrees.html?kind=Oak     five of that kind
//   &night=1  under the night light
import * as THREE from 'three';
import { fit } from '/src/core/assets.js';
import { newTrees, KINDS } from '/src/world/newtrees.js';
const q = new URLSearchParams(location.search), kind = q.get('kind'), night = q.has('night'), close = q.has('close'), atlas = q.has('atlas');
const gen = newTrees();
if (atlas) { // (the leaf picture of a kind, tinted as the tree is, over a pale ground)
  const K = KINDS[kind], tx = gen.tex[kind.toLowerCase() + '_leaves'].image, cv = document.createElement('canvas'), tint = new THREE.Color(K.leaf).multiplyScalar(1.25);
  cv.width = tx.width; cv.height = tx.height; cv.style.cssText = 'height:100vh;width:100vh;display:block;margin:auto;background:#e8eef2';
  const x = cv.getContext('2d'), img = x.createImageData(tx.width, tx.height);
  for (let i = 0; i < tx.data.length; i += 4) { img.data[i] = Math.min(255, tx.data[i] * tint.r); img.data[i + 1] = Math.min(255, tx.data[i + 1] * tint.g); img.data[i + 2] = Math.min(255, tx.data[i + 2] * tint.b); img.data[i + 3] = tx.data[i + 3]; }
  x.putImageData(img, 0, 0); document.body.style.background = '#e8eef2'; document.body.appendChild(cv);
  window.__info = { kind, atlas: tx.width }; window.__ready = true;
  throw new Error('atlas only'); // (stops here: nothing in 3D)
}
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setSize(innerWidth, innerHeight); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(night ? '#1c2040' : '#a9c3d6');
scene.add(new THREE.HemisphereLight(night ? '#5a6aa0' : '#d6e6f5', night ? '#202030' : '#5d6b3a', night ? 0.5 : 0.85));
const sun = new THREE.DirectionalLight(night ? '#9fb0ff' : '#fff1d6', night ? 0.35 : 1.0); sun.position.set(-25, 40, 30); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 40, bottom: -40, far: 200 }); sun.shadow.mapSize.set(4096, 4096); scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: '#6d8a45' })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const lift = (hex) => new THREE.Color(hex);
const place = [];
const put = (name, v, x, z) => {
  const K = KINDS[name], t = name.toLowerCase();
  const parts = fit(Object.fromEntries(Object.entries(gen.models[name + '_' + v]).map(([k, g]) => [k, g.clone()])), K.h, 0.15);
  for (const [part, g] of Object.entries(parts)) {
    const leaf = /Leaves$/.test(part), flower = /Flowers$/.test(part);
    const mat = new THREE.MeshLambertMaterial({ map: gen.tex[t + (flower ? '_flowers' : leaf ? '_leaves' : '_bark')], vertexColors: true, color: flower ? lift(K.flowers) : leaf ? lift(K.leaf) : '#ffffff', alphaTest: leaf || flower ? 0.5 : 0, side: leaf || flower ? THREE.DoubleSide : THREE.FrontSide });
    if (leaf || flower) mat.color.multiplyScalar(1.25); // (the leaf pictures are grey: lifted, as the game lifts its tints)
    const m = new THREE.Mesh(g, mat); m.userData.leafy = leaf || flower; m.position.set(x, 0, z); m.castShadow = m.receiveShadow = true; scene.add(m);
  }
  place.push({ name, x, z, h: K.h, note: K.note });
};
const names = Object.keys(KINDS);
// (each tree's width, measured, so they stand apart and the camera takes them all in)
const widthOf = (name, v) => { const b = new THREE.Box3(); Object.values(gen.models[name + '_' + v]).forEach((g) => { g.computeBoundingBox(); b.union(g.boundingBox); }); const k = KINDS[name].h / (b.max.y - Math.max(0, b.min.y)); return Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * k; };
const row = (list, z) => { const w = list.map(([n, v]) => widthOf(n, v) * 0.85 + 1.5), total = w.reduce((a, b) => a + b, 0); let x = -total / 2; list.forEach(([n, v], i) => { put(n, v, x + w[i] / 2, z); x += w[i]; }); return total; };
let cam, span, tall;
if (kind && close) {
  put(kind, 2, 0, 0); span = 0; tall = KINDS[kind].h;
} else if (kind) {
  span = row([1, 2, 3, 4, 5].map((v) => [kind, v]), 0); tall = KINDS[kind].h;
} else {
  span = Math.max(row(['Ginkgo', 'Cypress', 'Bamboo', 'Baobab', 'Oak'].map((n) => [n, 2]), -24), row(names.filter((n) => !['Ginkgo', 'Cypress', 'Bamboo', 'Baobab', 'Oak'].includes(n)).map((n) => [n, 2]), 4)); tall = 11;
}
{
  const fov = 34, aspect = innerWidth / innerHeight, d = Math.max(span * 0.56 / (Math.tan((fov / 2) * Math.PI / 180) * aspect), tall * 1.15 / Math.tan((fov / 2) * Math.PI / 180)) + (kind ? 4 : 14);
  cam = new THREE.PerspectiveCamera(fov, aspect, 0.1, 800); cam.position.set(0, tall * 0.55 + d * (kind ? 0.12 : 0.3), d); cam.lookAt(0, tall * 0.42, kind ? 0 : -8);
  if (close) { // (near the crown, a little below it, as you would stand under it)
    const b = new THREE.Box3(); scene.traverse((o) => { if (o.isMesh && o.userData.leafy) b.expandByObject(o); });
    if (b.isEmpty()) scene.traverse((o) => { if (o.isMesh && o !== ground) b.expandByObject(o); });
    const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
    cam = new THREE.PerspectiveCamera(50, aspect, 0.05, 200); cam.position.set(c.x + sz.x * 0.1, Math.max(1.6, c.y - sz.y * 0.3), c.z + Math.max(sz.x, sz.z) * 0.5 + 0.8); cam.lookAt(c.x, c.y + sz.y * 0.1, c.z);
  }
}
renderer.render(scene, cam);
// names under each tree
for (const p of place) {
  if (close || (kind && p !== place[2])) continue;
  const s = new THREE.Vector3(p.x, 0, p.z + 1.5).project(cam), el = document.createElement('div');
  el.className = 'tag'; el.style.left = ((s.x + 1) / 2 * innerWidth) + 'px'; el.style.top = ((1 - s.y) / 2 * innerHeight + 6) + 'px';
  el.innerHTML = p.name.replace(/([a-z])([A-Z])/g, '$1 $2') + (kind ? '<small>' + p.note + '</small>' : '');
  document.body.appendChild(el);
}
let tris = 0; scene.traverse((o) => { if (o.isMesh && o !== ground) tris += o.geometry.index.count / 3; });
window.__info = { trees: place.length, trianglesEach: Math.round(tris / place.length) };
window.__ready = true;
