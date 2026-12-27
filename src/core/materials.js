// Shared materials, shader tweaks and instancing helpers.
import * as THREE from 'three';
import { scene } from './render.js';
import { redOf } from './bare.js';
import { lensU, GRAIN } from './lens.js';

export const timeU = { value: 0 };                            // drives grass and reed sway
export const windU = { value: 1 };                            // sway strength
/**
 * One wind (docs/beauty-and-discovery.md step 3): its way (that of the weather where you are, systems/weather.js: the way the grass bends, the gusts roll, the rain slants, the pollen, petals and
 * mist drift), the same for the shaders (`windWayU`: x, z, and how far the gusts' bands are shifted), and whether its gusts roll across the land (the full form) or every plant only sways (Low).
 */
export const WIND_DIR = [0.894, 0.447], windWayU = { value: new THREE.Vector3(WIND_DIR[0], WIND_DIR[1], 0) };
/** Turn the one wind to blow toward an angle (radians from +x toward +z). The bands of the gusts turn about the spot (x, z): turned about the middle of the plane, they would race by far from it. */
export function turnWind(angle, x, z) {
  const u = Math.cos(angle), v = Math.sin(angle), w = windWayU.value;
  w.set(u, v, (w.z + (x * (WIND_DIR[0] - u) + z * (WIND_DIR[1] - v)) * 0.075) % (Math.PI * 2)); WIND_DIR[0] = u; WIND_DIR[1] = v;
}
export const gustU = { value: 1 };
export const wxU = { wet: { value: 0 }, fresh: { value: 0 }, shine: { value: 1 } };  // how wet surfaces are, how much of the sun's or moon's disc is out to shine on them (main.js), and how much snow has fallen on them from the sky (the season's own comes by place: snowU, and the ground's and the grass's own reckoning)
/** Where the season's snow lies on things round you (world/snowmap.js keeps it): a map from above; `at`: its corner (x, z), and 1 / its width. */
/**
 * GLSL: the light on snow. Snow throws back nearly all the light that falls on it, and what it throws up falls back on it from everything about: under a polar winter's sun it came out grey (a player, 2026-12-27:
 * "it looks like bare rock"). So on snow there is a little more light where there is much of it already: what faces the sun is white, and the shade, where most of it is the sky's, stays a clear blue. (Much more
 * than this and the drifts are gone, all is the one white. uSnowLit: by day, and most under a low sun; under a high one there is light enough. By night nothing: snow is bright enough by the moon.)
 */
export const SNOW_LIGHT_GLSL = `uniform float uSnowLit;
  vec3 snowLit(vec3 c) { return c + 0.08 * uSnowLit * smoothstep(vec3(0.55), vec3(0.85), c); }
`;
export const snowLitU = { value: 0 };
export const snowU = { map: { value: new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RedFormat) }, at: { value: new THREE.Vector3() } };
export const camU = { value: new THREE.Vector3() };            // camera position, for distance fades

export const col = (hex) => new THREE.Color(hex);
export const std = (color, extra) => new THREE.MeshStandardMaterial(Object.assign({ color, flatShading: true, roughness: 0.95, metalness: 0 }, extra || {}));

/**
 * Wind sway in the vertex shader; taller vertices move more. With `fade` ([near, far] metres),
 * each instance shrinks into the ground between those distances from the camera, so small
 * plants can stop being drawn far away without popping; `fadeIn` does the reverse, growing
 * them in with distance (a cheap far version taking over from a detailed near one). (Lambert materials don't get three's
 * own cameraPosition in r128, hence camU.)
 */
export function addWind(mat, k, fade = null, fadeIn = null, sheen = 0.2) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = timeU;
    sh.uniforms.uWind = windU;
    sh.uniforms.uCam = camU;
    sh.uniforms.uGusts = gustU; sh.uniforms.uWay = windWayU; if (fade) sh.uniforms.uOpen = windowU;
    sh.vertexShader = (fade ? 'uniform vec4 uOpen;\n' : '') + 'uniform vec3 uWay;\nuniform float uTime;\nuniform float uWind;\nuniform vec3 uCam;\nuniform float uGusts;\nvarying float vGust;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec2 ip = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xz, lean = vec2(dot(instanceMatrix[0].xz, uWay.xy), dot(instanceMatrix[2].xz, uWay.xy)) * 1.12 / max(length(instanceMatrix[0].xyz), 0.001); // (the wind's way as the plant itself is turned)
      #else
        vec2 ip = vec2(0.0), lean = uWay.xy * 1.12;
      #endif
      float wv = sin(uTime * 1.7 + ip.x * 0.31 + ip.y * 0.23) * 0.6 + sin(uTime * 3.1 + ip.x * 0.8 - ip.y * 0.5) * 0.25;
      // gusts: broad soft bands that roll across the meadow with the wind, pressing plants over
      float gb = dot(ip, uWay.xy) * 0.075 + uWay.z - uTime * 0.9 + sin(ip.x * 0.043 - ip.y * 0.061 + uTime * 0.13) * 2.2;
      float gust = pow(0.5 + 0.5 * sin(gb), 4.0) * (0.55 + 0.45 * sin(ip.y * 0.021 + ip.x * 0.013 + uTime * 0.07)) * uGusts;
      vGust = gust * min(uWind, 1.6);
      float hh = max(position.y, 0.0);
      transformed.xz += lean * ((wv + gust * 1.8) * hh * hh * ${k.toFixed(4)} * uWind);
      ${fade || fadeIn ? `
        float pd = distance(ip, uCam.xz);
        float ph = fract(sin(dot(ip, vec2(12.9898, 78.233))) * 43758.5453);` : ''}
      ${fade ? `
        // thinning with distance: each plant has its own cut-off between the two distances
        // (more of them reach the far end), shrinking away over the last few metres before it;
        // the ones still standing grow a little wider so the ground stays covered
        float pCut = mix(${fade[0].toFixed(1)}, ${fade[1].toFixed(1)}, sqrt(ph));
        float pFar = smoothstep(${fade[0].toFixed(1)}, ${fade[1].toFixed(1)}, pd);
        transformed *= 1.0 - smoothstep(pCut - 5.0, pCut, pd);
        transformed.xz *= 1.0 + pFar * 0.6;
        // (and right before the lens it ducks: half a metre off, one flower filled a third of the picture)
        #ifdef USE_INSTANCING
          if (uOpen.w > 0.0 && pd < 1.3) { float foot = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).y; transformed *= smoothstep(0.45, 1.25, length(vec2(pd, max(0.0, uCam.y - foot - 0.8)))); }
        #endif` : ''}
      ${fadeIn ? `
        // filling in with distance, the reverse: each plant appears at its own distance
        float pIn = mix(${fadeIn[0].toFixed(1)}, ${fadeIn[1].toFixed(1)}, ph);
        transformed *= smoothstep(pIn - 3.0, pIn, pd);` : ''}`);
    // bent-over blades show their paler side: the gust reads as a light wave moving through
    sh.fragmentShader = 'varying float vGust;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= 1.0 + vGust * ${sheen.toFixed(3)};`);
  };
  mat.customProgramCacheKey = () => 'wind' + k + '-' + sheen + (fade ? '-fade' + fade.join('-') : '') + (fadeIn ? '-in' + fadeIn.join('-') : '');
  return mat;
}

/** Surfaces turn darker and glossier when wet, and white on upward faces as snow settles. */
export function weatherize(mat, mode) {
  const prev = mat.onBeforeCompile;
  const baseKey = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.uniforms.uWet = wxU.wet; if (mode === 'std') sh.uniforms.uShine = wxU.shine;
    // how much snow lies on it: what the season gives the place where it stands, or what has fallen from the sky. The ground and the grass know theirs, spot by spot
    if (!sh.fragmentShader.includes('#define SNOW_AMOUNT')) {
      if (mode === 'std') opensThings(sh); // (not the ground, which knows its own snow)
      sh.uniforms.tSnowLies = snowU.map; sh.uniforms.uSnowLies = snowU.at; sh.uniforms.uSnowFell = wxU.fresh;
      sh.vertexShader = 'uniform sampler2D tSnowLies;\nuniform vec3 uSnowLies;\nuniform float uSnowFell;\nvarying float vSnowOn;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vSnowOn = max(uSnowFell, texture2D(tSnowLies, (((mvPosition.xyz - viewMatrix[3].xyz) * mat3(viewMatrix)).xz - uSnowLies.xy) * uSnowLies.z).r);`);
      sh.fragmentShader = 'varying float vSnowOn;\n#define SNOW_AMOUNT vSnowOn\n' + sh.fragmentShader;
    }
    // a material can paint its own snow by defining SNOW_COLOR (the ground does), and say where it lies, however steep, with SNOW_HOLDS; otherwise plain white, on what faces up
    sh.uniforms.uSnowLit = snowLitU;
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', '#ifndef SNOW_COLOR\n#define SNOW_COLOR vec3(0.93, 0.95, 0.99)\n#endif\n#ifndef SNOW_HOLDS\n#define SNOW_HOLDS 0.0\n#endif\n' + SNOW_LIGHT_GLSL + 'float snowOn = 0.0;\nvoid main() {')
      .replace(/(vec3 outgoingLight = [^;]+;)/, '$1\n  if (snowOn > 0.0) outgoingLight = mix(outgoingLight, snowLit(outgoingLight), snowOn);');
    sh.fragmentShader = 'uniform float uWet;\n' + (mode === 'std'
      ? 'uniform float uShine;\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 wN = inverseTransformDirection(normal, viewMatrix);
          float sAmt = SNOW_AMOUNT * max(smoothstep(0.3, 0.75, wN.y), SNOW_HOLDS); snowOn = sAmt;
          diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - uWet * 0.38), SNOW_COLOR, sAmt);
          roughnessFactor = mix(roughnessFactor, mix(max(0.88, roughnessFactor), 0.52, uShine), uWet * (1.0 - sAmt)); // (under a covered sky wet ground is dark and dull: the light that comes through the clouds has no disc to mirror, and there lay a glaring white patch on the grass in the rain, by day and by the hidden moon)
        }`)
      : sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        snowOn = SNOW_AMOUNT * 0.85; diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - uWet * 0.3), vec3(0.93, 0.95, 0.99), snowOn);`));
  };
  mat.customProgramCacheKey = () => baseKey + '|wx-' + mode;
  return mat;
}

/**
 * What is low lies under the season's snow, by how much there is of it where the plant stands: a fern, clover, a cushion of heather, the petals on a bush sink into it (in the winter of the
 * pole ferns stood summer green in the deep snow, and heather in flower). `'straw'`: what is tall enough stands out of it, dry (reeds). Laid on after addWind and weatherize.
 */
export function underSnow(mat, mode = 'sinks') {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r); sh.uniforms.tSnowLies = snowU.map; sh.uniforms.uSnowLies = snowU.at;
    if (!sh.vertexShader.includes('uniform sampler2D tSnowLies')) sh.vertexShader = 'uniform sampler2D tSnowLies;\nuniform vec3 uSnowLies;\n' + sh.vertexShader;
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      float snowDeep = smoothstep(0.2, 0.5, texture2D(tSnowLies, ((modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xz - uSnowLies.xy) * uSnowLies.z).r);
      ${mode === 'straw' ? 'vColor.rgb = mix(vColor.rgb, vec3(1.3, 1.06, 0.7) * (0.05 + 1.2 * dot(vColor.rgb, vec3(0.3, 0.59, 0.11))), snowDeep);' : 'transformed *= 1.0 - snowDeep;'}
      #endif`);
  };
  mat.customProgramCacheKey = () => key + '|under-' + mode;
  return mat;
}

/**
 * Light through a leaf (docs/beauty-and-discovery.md U4): seen against the sun, blades, petals and leaves glow in a brighter colour of their
 * own, green ones yellow-green. x: through blades and petals, y: through the crowns of trees, z: how far the shaded side of a crown is lifted from
 * black (light that has come down through the leaves), w: 1 where a crown is asked how thick it is (High and Ultra; below, every leaf glows a little, alike).
 * Set by the graphics level (main.js).
 */
export const leafU = { value: new THREE.Vector4(0, 0, 0, 0) };
/** The colour light takes on its way through a leaf of colour `c`. */
export const THROUGH_GLSL = `uniform vec4 uLeaf;
  vec3 leafThrough(vec3 c) { float m = max(c.r, max(c.g, c.b)) + 1e-4, green = clamp((c.g - max(c.r * 0.9, c.b)) / m * 5.0, 0.0, 1.0); return c * mix(vec3(0.85, 0.75, 0.8), vec3(1.35, 1.3, 0.45), green); }
`;

/** For grass, leaves and petals: the shadow map read at four points, not sixteen (world/lights.js). A blade is too thin to show how soft a shadow's edge is. */
const fewTaps = (mat) => { mat.defines = Object.assign({}, mat.defines, { FEW_TAPS: '' }); };
/**
 * Thin things (grass, petals, leaves) drawn from both sides with the same light on each face.
 * Plain double-sided Lambert lights the back with a flipped normal, which turns it black.
 */
export function bothSides(mat) {
  const prev = mat.onBeforeCompile, baseKey = mat.customProgramCacheKey();
  mat.side = THREE.DoubleSide; fewTaps(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.uniforms.uLeaf = leafU;
    // (light through the blade: the more, the more you look toward the sun; none in a shadow, for the sun's light is kept out there. `leafThin`: how thin it is here, the grass sets it)
    sh.vertexShader = 'float leafThin = 1.0;\n' + THROUGH_GLSL + sh.vertexShader.replace('#include <lights_lambert_vertex>', `#include <lights_lambert_vertex>
      #if NUM_DIR_LIGHTS > 0
      {
        float toward = max(dot(normalize(mvPosition.xyz), directionalLights[0].direction), 0.0); toward *= toward;
        #ifdef USE_MAP
        vec3 lit = vec3(1.15, 1.05, 0.8);
        #else
        vec3 lit = leafThrough(vec3(vColor)) / max(vec3(vColor), vec3(0.04));
        #endif
        vLightFront += PI * directionalLights[0].color * lit * (uLeaf.x * leafThin * toward * toward);
      }
      #endif`);
    sh.fragmentShader = sh.fragmentShader.split(': vLightBack').join(': vLightFront').split(': vIndirectBack').join(': vIndirectFront');
  };
  mat.customProgramCacheKey = () => baseKey + '|both';
  return mat;
}

export function mergeGeos(geos) {
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0;
  parts.forEach((g) => { n += g.attributes.position.array.length; });
  const pos = new Float32Array(n);
  let o = 0;
  parts.forEach((g) => { pos.set(g.attributes.position.array, o); o += g.attributes.position.array.length; });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.computeVertexNormals();
  return out;
}

export function enableShadows(obj) { obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); }

export const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
function composeItem(it, cx = 0, cz = 0) {
  E.set(it.rx || 0, it.ry || 0, it.rz || 0);
  Q.setFromEuler(E);
  V.set(it.x - cx, it.y, it.z - cz);
  S.set(it.sx || it.s || 1, it.sy || it.s || 1, it.sz || it.s || 1);
  return M4.compose(V, Q, S);
}

/** One InstancedMesh for a small set of things that stay close together (or always on screen). */
export function instanced(geo, mat, items, opts = {}) {
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  items.forEach((it, i) => {
    mesh.setMatrixAt(i, composeItem(it));
    if (it.color) mesh.setColorAt(i, it.color);
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = !!opts.cast;
  mesh.receiveShadow = opts.receive !== false;
  mesh.frustumCulled = false; // three r128 culls instanced meshes by the base geometry only
  scene.add(mesh);
  return mesh;
}

/**
 * Instances split into a grid of cells, each its own mesh with correct bounds, so the renderer
 * skips cells behind the camera and outside the shadow frustum. Returns a handle that edits
 * instances by their original index.
 */
export function instancedChunks(geo, mat, items, opts = {}) {
  const cell = opts.cell || 40;
  geo.computeBoundingBox();
  const gb = geo.boundingBox;
  const groups = new Map();
  items.forEach((it, i) => {
    const key = Math.floor(it.x / cell) + ',' + Math.floor(it.z / cell);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(i);
  });
  const where = new Array(items.length);
  const meshes = [];
  for (const idxs of groups.values()) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, minY = Infinity, maxY = -Infinity, maxS = 0;
    for (const i of idxs) {
      const it = items[i], s = Math.max(it.sx || it.s || 1, it.sy || it.s || 1, it.sz || it.s || 1);
      minX = Math.min(minX, it.x); maxX = Math.max(maxX, it.x);
      minZ = Math.min(minZ, it.z); maxZ = Math.max(maxZ, it.z);
      minY = Math.min(minY, it.y); maxY = Math.max(maxY, it.y);
      maxS = Math.max(maxS, s);
    }
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    // a geometry that shares the GPU buffers but carries this cell's bounds
    const g = new THREE.BufferGeometry();
    for (const name in geo.attributes) g.setAttribute(name, geo.attributes[name]);
    if (geo.index) g.setIndex(geo.index);
    const ext = Math.max(Math.abs(gb.min.x), Math.abs(gb.max.x), Math.abs(gb.min.z), Math.abs(gb.max.z)) * maxS;
    const halfY = ((maxY - minY) + gb.max.y * maxS - Math.min(0, gb.min.y * maxS)) / 2;
    const cy = (minY + Math.min(0, gb.min.y * maxS) + maxY + gb.max.y * maxS) / 2;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, cy, 0), Math.hypot((maxX - minX) / 2 + ext, (maxZ - minZ) / 2 + ext, halfY) + 0.5);
    const mesh = new THREE.InstancedMesh(g, mat, idxs.length);
    mesh.position.set(cx, 0, cz);
    idxs.forEach((i, k) => {
      mesh.setMatrixAt(k, composeItem(items[i], cx, cz));
      if (items[i].color) mesh.setColorAt(k, items[i].color);
      where[i] = [meshes.length, k];
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = !!opts.cast;
    mesh.receiveShadow = opts.receive !== false;
    if (opts.depthMat) mesh.customDepthMaterial = opts.depthMat;
    if (!opts.cast) mesh.layers.set(1); // small plants live on layer 1
    if (opts.shadowRange) mesh.userData.castsFar = false; // (its shadow is wanted near you only: world/lights.js)
    scene.add(mesh);
    meshes.push(mesh);
  }
  if (opts.far || (opts.cast && opts.shadowRange)) ranged.push({ meshes, far: opts.far || 0, shadow: opts.cast ? opts.shadowRange || 0 : 0 });
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const dirtyM = new Set(), dirtyC = new Set();
  return {
    meshes,
    material: mat,
    count: items.length,
    setColorAt(i, color) { const [m, k] = where[i]; meshes[m].setColorAt(k, color); dirtyC.add(m); },
    /** Show or hide one instance without rebuilding anything. */
    setVisibleAt(i, on) { const [m, k] = where[i]; meshes[m].setMatrixAt(k, on ? composeItem(items[i], meshes[m].position.x, meshes[m].position.z) : zero); dirtyM.add(m); },
    commit() {
      dirtyM.forEach((m) => { meshes[m].instanceMatrix.needsUpdate = true; });
      dirtyC.forEach((m) => { if (meshes[m].instanceColor) meshes[m].instanceColor.needsUpdate = true; });
      dirtyM.clear(); dirtyC.clear();
    },
    set visible(v) { meshes.forEach((m) => { m.userData.off = !v; m.visible = v && !m.userData.far; }); },
  };
}

/**
 * Several shapes drawn as one set: `variantOf(item, i)` picks the geometry for each item (or -1
 * for none). The handle edits instances by their index in `items`, like instancedChunks.
 */
export function instancedVariants(geos, mat, items, variantOf, opts = {}) {
  const lists = geos.map(() => []), where = [];
  items.forEach((it, i) => { const v = variantOf(it, i); where[i] = v < 0 ? null : [v, lists[v].length]; if (v >= 0) lists[v].push(it); });
  const hs = lists.map((l, v) => (l.length ? instancedChunks(geos[v], mat, l, opts) : null));
  return {
    material: mat,
    count: items.length,
    setColorAt(i, color) { const w = where[i]; if (w) hs[w[0]].setColorAt(w[1], color); },
    setVisibleAt(i, on) { const w = where[i]; if (w) hs[w[0]].setVisibleAt(w[1], on); },
    commit() { hs.forEach((h) => h && h.commit()); },
    set visible(v) { hs.forEach((h) => { if (h) h.visible = v; }); },
  };
}

/**
 * Things that come and go as you walk (the wilds' rocks, bushes and flowers): one InstancedMesh
 * per shape with a fixed number of slots, refilled with `setItems(items, variantOf)`. Nothing is
 * allocated or thrown away after it is made; items past the last slot are counted in `dropped`.
 * Meant for things that only exist near the camera, so the meshes are never culled as a whole.
 */
export function slotSet(geos, mat, capacity, opts = {}) {
  const meshes = geos.map((geo) => {
    const m = new THREE.InstancedMesh(geo, mat, capacity);
    if (opts.colored) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3);
    m.count = 0; m.visible = false;
    m.frustumCulled = false;
    m.castShadow = !!opts.cast;
    m.receiveShadow = opts.receive !== false;
    if (opts.depthMat) m.customDepthMaterial = opts.depthMat;
    if (!opts.cast) m.layers.set(1); // small plants live on layer 1
    scene.add(m);
    return m;
  });
  const fill = new Int32Array(geos.length);
  let dropped = 0, on = true;
  return {
    meshes,
    material: mat,
    get dropped() { return dropped; },
    setItems(items, variantOf) {
      fill.fill(0); dropped = 0;
      for (const it of items) {
        const v = variantOf(it);
        if (v < 0) continue;
        const m = meshes[v], k = fill[v];
        if (k >= capacity) { dropped++; continue; }
        fill[v]++;
        if (!it.m16) it.m16 = composeItem(it).toArray(new Float32Array(16)); // (kept on the item: refills only copy it)
        m.instanceMatrix.array.set(it.m16, k * 16);
        if (m.instanceColor && it.color) it.color.toArray(m.instanceColor.array, k * 3);
      }
      meshes.forEach((m, v) => {
        m.count = fill[v];
        m.visible = on && m.count > 0;
        if (!m.count) return;
        m.instanceMatrix.updateRange.offset = 0; m.instanceMatrix.updateRange.count = m.count * 16;
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) { m.instanceColor.updateRange.offset = 0; m.instanceColor.updateRange.count = m.count * 3; m.instanceColor.needsUpdate = true; }
      });
    },
    set visible(v) { on = v; meshes.forEach((m) => { m.visible = v && m.count > 0; }); },
  };
}

// ───────────── distance: what gets drawn, and what casts shadows ─────────────
const ranged = [], lodSets = [];
/**
 * What the second, wider shadow map of Ultra (world/lights.js) treats unlike the first: each says by `userData.castsNear` and `castsFar` in
 * which of the two it casts. (The trees' far forms and the cards beyond them only in the far one, their near forms and the ground only in the near one.)
 * `farShade`: whether that map is on; where a tall tree's shadow falls from its foot (the middle of it, x and z, and half its length r); how far
 * from you (squared) a tree must stand for its shadow to reach beyond the near map; the way to the light over the ground (`toSun`, y for z).
 */
export const farCasters = new Set(), farShade = { on: false, x: 0, z: 0, r: 0, from2: 0, toSun: { x: 0, y: 1 } };
const faded = new WeakMap(); // materials already given a cross-fade (several sets share one)
const FR = new THREE.Frustum(), FM = new THREE.Matrix4(), SPH = new THREE.Sphere();

/** How long a tree takes to change from one shape to the other (s), and the clock it goes by: real time, whatever the game's does. */
const SWAP = 0.6, lodClock = { value: 1 };
/**
 * Cross-fade between a detailed shape and a cheaper one, as a fine dither: one thins out while the
 * other fills in, so nothing switches in one frame. It goes by time (`lodSwap`, one number an instance:
 * the moment this shape began to come, or, below 0, to go; 0 while it stands): by distance, as it was,
 * the trees 45 to 60 m away stood there in dots for as long as you did.
 * Far geometries carry a `lodSide` attribute of 1; near ones have none (it reads as 0). Wraps any
 * shader changes the material already has, and works on depth materials too, so shadows fade.
 */
export function lodFade(mat) {
  const prev = mat.onBeforeCompile, baseKey = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.uniforms.uLodNow = lodClock;
    sh.vertexShader = 'uniform float uLodNow;\nattribute float lodSide;\nattribute float lodSwap;\nvarying float vLodT;\nvarying float vLodGo;\nvarying float vLodSide;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vLodT = lodSwap == 0.0 ? 1.0 : clamp((uLodNow - abs(lodSwap)) / ${SWAP.toFixed(2)}, 0.0, 1.0);
      vLodGo = lodSwap < 0.0 ? 1.0 : 0.0; vLodSide = lodSide;`);
    sh.fragmentShader = 'varying float vLodT;\nvarying float vLodGo;\nvarying float vLodSide;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      {
        float lodD = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        #ifdef DEPTH_PACKING
        if (vLodSide < 0.5 && (vLodGo > 0.5 ? lodD < vLodT : lodD >= vLodT)) discard; // (the far shape casts in Ultra's far shadow map only, and whole at every distance)
        #else
        if (vLodGo > 0.5 ? lodD < vLodT : lodD >= vLodT) discard;
        #endif
      }`);
  };
  mat.customProgramCacheKey = () => baseKey + '|lod';
  return mat;
}

const depths = new WeakMap(); // leaf materials' own first pass
/**
 * Leaves lie many deep, and each was lit and looked up in the shadow map before the next covered it: in a wood on High that was a quarter of the
 * frame. So their depth is laid down first, by the same shader cut short after its leaf shape is known; the leaves themselves are then lit only
 * where nothing nearer covers them. The picture is the same. (A hair further off, so a leaf still passes its own depth, whatever the rounding.)
 */
function depthFirst(mat) {
  let d = depths.get(mat); if (d) return d;
  d = mat.clone(); depths.set(mat, d);
  d.alphaToCoverage = mat.alphaToCoverage; d.colorWrite = false;
  d.polygonOffset = true; d.polygonOffsetFactor = 1; d.polygonOffsetUnits = 1;
  d.onBeforeCompile = (sh, r) => {
    mat.onBeforeCompile(sh, r);
    const f = sh.fragmentShader, i = f.indexOf('#include <roughnessmap_fragment>'); if (i < 0) { console.warn('depthFirst: the leaf shader is not as expected'); return; }
    sh.fragmentShader = f.slice(0, i) + 'gl_FragColor = vec4(0.0, 0.0, 0.0, diffuseColor.a);\n}';
  };
  d.customProgramCacheKey = () => mat.customProgramCacheKey() + '|depth';
  return d;
}

/**
 * Trees and other big things with two shapes: the detailed one near the camera (casting
 * shadows; one out of view goes into the shadow map only), a cheaper one further away (skipped when off screen; it casts on Ultra alone, in the
 * far shadow map, and is then kept, for that map only, also for a tree just out of view whose shadow falls into it and for a near one whose shadow
 * reaches far). An item
 * goes over to its far shape past `opts.band[1]` and back within `opts.band[0]`; for a moment both are drawn and cross-fade (see lodFade).
 * Instances are re-sorted only when something crosses a boundary. The handle edits by index in `items`; `variantOf` may return -1
 * for items this set doesn't draw.
 *
 * The items can be swapped for another list at any time (`setItems`): trees come and go as you
 * walk. For that, give `opts.capacity` (slots per shape; nothing is ever reallocated, and items
 * past it are counted in `dropped`) and say whether the items carry colours (`opts.colored`).
 * `opts.maxDist` stops drawing the far shape beyond that distance (something cheaper takes over);
 * give it as `{ value }` to change it while running.
 */
export function lodSet(nearGeos, farGeos, mat, items, variantOf, opts = {}) {
  const band = opts.band || [(opts.near || 55) - 5, (opts.near || 55) + 2];
  const in2 = band[0] ** 2, out2 = band[1] ** 2, mid2 = (band[0] + band[1]) ** 2 / 4, lift = opts.lift || 3, radius = opts.radius || 3.5;
  const reach = typeof opts.maxDist === 'object' ? opts.maxDist : { value: opts.maxDist || Infinity };
  let n = 0, kind = [], mats = new Float32Array(0), colors = [], state = new Uint8Array(0), dirty = true, dropped = 0;
  const load = (list) => {
    items = list; n = list.length; kind = list.map(variantOf);
    if (mats.length < n * 16) mats = new Float32Array(Math.ceil(n * 1.4) * 16);
    // (a tree's matrix is kept on the tree: several sets draw the same one, and a refill then copies 16 numbers instead of composing them)
    list.forEach((it, i) => { if (it.m16) mats.set(it.m16, i * 16); else { composeItem(it).toArray(mats, i * 16); if (opts.capacity) it.m16 = mats.slice(i * 16, i * 16 + 16); } });
    colors = list.map((it) => { const c = it.shown || it.color, own = c ? c.clone() : null; if (own && it.bare) own.r = redOf(own.r, it.bare); return own; }); // (`shown`: the colour the season gives it; `bare`: its leaves are gone, core/bare.js)
    state = new Uint8Array(n).fill(255);
    dirty = true;
  };
  load(items);
  const counts = nearGeos.map((_, v) => opts.capacity || kind.filter((k) => k === v).length);
  const colored = opts.colored !== undefined ? opts.colored : !!colors[0];
  const fade = (m) => {
    const was = faded.get(m);
    if (!was) { lodFade(m); faded.set(m, true); }
    return m;
  };
  const depth = fade(opts.depthMat || new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
  fade(mat);
  if (opts.farMat) fade(opts.farMat);
  farGeos.forEach((g) => { if (!g.attributes.lodSide) g.setAttribute('lodSide', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1)); });
  const mk = (shape, cap, cast, material = mat, castsFar = false) => {
    const geo = new THREE.BufferGeometry(); geo.index = shape.index; for (const k in shape.attributes) geo.setAttribute(k, shape.attributes[k]); // (the same shape, with each slot's own `lodSwap`)
    geo.setAttribute('lodSwap', new THREE.InstancedBufferAttribute(new Float32Array(Math.max(cap, 1)), 1));
    const m = new THREE.InstancedMesh(geo, material, Math.max(cap, 1));
    if (cast || castsFar) m.customDepthMaterial = depth;
    if (cast || castsFar) { m.userData.castsNear = cast; m.userData.castsFar = castsFar; farCasters.add(m); }
    if (colored) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(cap, 1) * 3), 3);
    m.userData.cap = Math.max(cap, 1);
    m.count = 0; m.visible = false;
    m.frustumCulled = false; // placement is handled here
    m.castShadow = cast; m.receiveShadow = true;
    scene.add(m);
    if (material.alphaTest && material.isMeshStandardMaterial) {
      const p = new THREE.InstancedMesh(geo, depthFirst(material), 1);
      p.instanceMatrix = m.instanceMatrix; p.instanceColor = m.instanceColor; // (the same trees, as bare)
      p.visible = false; p.frustumCulled = false; p.renderOrder = -1; // (before everything else)
      scene.add(p); m.userData.first = p;
    }
    // (the shadow map asks nobody and takes them all; the picture takes those in view, which come first)
    m.onBeforeRender = () => { m.count = m.userData.seen; }; m.onAfterRender = () => { m.count = m.userData.all; };
    return m;
  };
  const wide = nearGeos.map((g) => { g.computeBoundingBox(); const b = g.boundingBox; return Math.hypot(Math.max(-b.min.x, b.max.x), Math.max(-b.min.z, b.max.z), Math.max(b.max.y - lift, lift - b.min.y)) + 1.5; }); // (with room for its lean: treeWarp)
  const nearM = nearGeos.map((g, v) => mk(g, counts[v], !!opts.cast));
  const farM = farGeos.map((g, v) => mk(g, counts[v], false, opts.farMat || mat, !!opts.cast));
  // state per item: bit 1 = near shape drawn, bit 2 = far shape drawn (both while it changes: bit 16 to the far one, 32 to the near), bit 4 = near and in view, bit 8 = far shape for its shadow only, bit 64 and 128 = the far shape coming and going at the end of its reach
  const fill = new Int32Array(nearGeos.length * 2);
  let on = true;
  const set = {
    get count() { return n; },
    /** How many items found no free slot at the last re-sort (0 unless `capacity` is too small). */
    get dropped() { return dropped; },
    /** Draw another list of items instead. */
    setItems: load,
    /** The full shape an item is drawn with, or null if this set does not draw it (for one that is to be moved by itself: a tree that falls, features/gather.js). */
    formOf(it) { const v = variantOf(it); return v < 0 ? null : { geo: nearM[v].geometry, mat, depth, colored }; },
    /** Draw one item leaning for a moment (its matrix `m16`; none: as it stands): a tree that was struck. */
    lean(it, m16) { const i = items.indexOf(it), m = m16 || it.m16; if (i >= 0 && m && kind[i] >= 0) { mats.set(m, i * 16); dirty = true; } },
    material: mat,
    update(cam) {
      let changed = dirty;
      const max2 = reach.value ** 2, now = lodClock.value;
      for (let i = 0; i < n; i++) {
        const it = items[i], dx = it.x - cam.x, dz = it.z - cam.z, d2 = dx * dx + dz * dz, dy = it.y - cam.y, seen = d2 + dy * dy < max2, sc = it.s || 1; // (`seen`: near enough as the crow flies; from high up something cheaper stands for it, and it is there for its shadow only)
        if (seen !== it.lodSeen) { if (it.lodSeen !== undefined) it.seenAt = now; it.lodSeen = seen; } const turn = now - it.seenAt < SWAP; // (it goes and comes bit by bit, as it changes its shape)
        let st = 0;
        if (on && kind[i] >= 0) {
          // (which shape it has is kept on the item: its trunk and its crown are two sets, and change together. A tree well inside a wood, `amid` others, changes at 40 m where the rest do at 55: it is hardly
          // seen there, and a thick wood has half of its near trees between the two. Not on Ultra, where the shadow it casts until then would be missed)
          const dn = it.amid && !farShade.on ? d2 * 1.9 : d2, far = dn > out2 || (dn > in2 && (it.lodFar === undefined ? dn > mid2 : it.lodFar));
          if (far !== it.lodFar) { if (it.lodFar !== undefined) it.lodAt = now; it.lodFar = far; }
          const swap = now - it.lodAt < SWAP;
          if (!far || swap) { SPH.center.set(it.x, it.y + lift * sc, it.z); SPH.radius = wide[kind[i]] * sc; st |= seen && FR.intersectsSphere(SPH) ? 5 : 1; }
          const shade = farShade.on && opts.cast && d2 > farShade.from2;
          if ((far || swap || shade) && (seen || turn)) {
            SPH.center.set(it.x, it.y + lift * sc, it.z); SPH.radius = radius * sc;
            if ((far || swap) && FR.intersectsSphere(SPH)) st |= 2;
            else if (shade) { SPH.center.x += farShade.x; SPH.center.z += farShade.z; SPH.radius += farShade.r; if (FR.intersectsSphere(SPH)) st |= 8; }
          }
          if (swap && st) st |= far ? 16 : 32; if (turn && st & 2) st |= seen ? 64 : 128;
        }
        if (st !== state[i]) { state[i] = st; changed = true; }
      }
      if (!changed) return;
      dirty = false;
      dropped = 0;
      fill.fill(0);
      for (const part of [5, 1, 2, 8]) { // near and in view, then near and out of it, then far, then far for the shadow only
        const f = part === 2 || part === 8 ? 1 : 0;
        for (let i = 0; i < n; i++) {
          if (f ? !(state[i] & part) : (state[i] & 5) !== part) continue;
          const m = f === 0 ? nearM[kind[i]] : farM[kind[i]], k = fill[kind[i] * 2 + f];
          if (k >= m.userData.cap) { if (part !== 8) dropped++; continue; }
          fill[kind[i] * 2 + f]++;
          m.instanceMatrix.array.set(mats.subarray(i * 16, i * 16 + 16), k * 16);
          if (colors[i] && m.instanceColor) colors[i].toArray(m.instanceColor.array, k * 3);
          m.geometry.attributes.lodSwap.array[k] = f && state[i] & 192 ? (state[i] & 64 ? items[i].seenAt : -items[i].seenAt) : state[i] & 48 ? (f === (state[i] & 16 ? 1 : 0) ? items[i].lodAt : -items[i].lodAt) : 0;
        }
        if (part === 5) nearM.forEach((m, v) => { m.userData.seen = fill[v * 2]; }); else if (part === 2) farM.forEach((m, v) => { m.userData.seen = fill[v * 2 + 1]; });
      }
      [nearM, farM].forEach((list, f) => list.forEach((m, v) => {
        m.count = m.userData.all = fill[v * 2 + f];
        m.visible = m.count > 0;
        const first = m.userData.first; if (first) { first.count = m.userData.seen; first.visible = first.count > 0; }
        if (!m.count) return;
        // (send the graphics card only the slots in use, not the whole of a buffer sized for a forest)
        m.instanceMatrix.updateRange.offset = 0; m.instanceMatrix.updateRange.count = m.count * 16;
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) { m.instanceColor.updateRange.offset = 0; m.instanceColor.updateRange.count = m.count * 3; m.instanceColor.needsUpdate = true; }
        const sw = m.geometry.attributes.lodSwap; sw.updateRange.offset = 0; sw.updateRange.count = m.count; sw.needsUpdate = true;
      }));
    },
    setColorAt(i, c) { if (colors[i]) { colors[i].copy(c); dirty = true; } },
    commit() {},
    set visible(v) { on = v; dirty = true; },
  };
  lodSets.push(set);
  return set;
}

/**
 * Once a frame, after the camera has moved: hide plant chunks beyond their fade distance,
 * let only chunks near `focus` (the shadow box follows it) cast shadows, and re-sort trees.
 */
export function updateDetail(camera, focus) {
  camU.value.copy(camera.position); lodClock.value = 1 + performance.now() / 1000;
  const cx = camera.position.x, cz = camera.position.z;
  for (const r of ranged) {
    for (const m of r.meshes) {
      const s = m.geometry.boundingSphere, x = m.position.x + s.center.x, z = m.position.z + s.center.z;
      if (r.far) { m.userData.far = Math.hypot(x - cx, z - cz) - s.radius > r.far; m.visible = !m.userData.off && !m.userData.far; }
      if (r.shadow) m.castShadow = Math.hypot(x - focus.x, z - focus.z) - s.radius < r.shadow;
    }
  }
  camera.updateMatrixWorld(); for (const [u, at] of [[windowU, youAt], [bodyU, bodyAt]]) { youSeen.copy(at).applyMatrix4(camera.matrixWorldInverse); u.value.x = youSeen.x; u.value.y = youSeen.y; u.value.z = youSeen.z; }
  FR.setFromProjectionMatrix(FM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const l of lodSets) l.update(camera.position);
}

/** Shadow material for leaf and grass cards: three r128 ignores alphaTest when drawing shadows. */
/**
 * Every tree its own shape, though they share a handful of models: each one leans, twists and
 * stretches by noise read at its own spot. A smooth noise field gives neighbouring trees a shared,
 * wind-sculpted lean; a hash of the spot adds each tree's own lean, a twist that turns its crown
 * further round the higher it goes (so limbs reach new ways), and a taller or squatter crown.
 * Apply it to a tree's bark, its leaves and both their shadow materials, so all four agree.
 * `hung`: for what hangs from the twigs (the wisteria's flowers): each piece goes as a whole with the spot it hangs from (`drop`: how far below that a corner is), and still hangs straight.
 */
const TREE_WARP_HEAD = `
  float twHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float twNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(twHash(i), twHash(i + vec2(1.0, 0.0)), f.x), mix(twHash(i + vec2(0.0, 1.0)), twHash(i + vec2(1.0, 1.0)), f.x), f.y); }
  float twTwist(vec2 ip, float y) { return (twHash(ip + 7.7) - 0.5) * 1.5 * smoothstep(1.0, 5.0, y); }`;
export function treeWarp(mat, hung = false) {
  const prev = mat.onBeforeCompile, baseKey = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.vertexShader = TREE_WARP_HEAD + (hung ? '\nattribute float drop;\n' : '\nconst float drop = 0.0;\n') + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      #ifdef USE_INSTANCING
      { float twA = twTwist((modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xz, position.y + drop), twC = cos(twA), twS = sin(twA);
        objectNormal.xz = mat2(twC, -twS, twS, twC) * objectNormal.xz; }
      #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      {
        vec2 twIp = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xz; transformed.y += drop;
        float twH = clamp(transformed.y / 6.5, 0.0, 1.4);
        float twA = twTwist(twIp, transformed.y), twC = cos(twA), twS = sin(twA);
        transformed.xz = mat2(twC, -twS, twS, twC) * transformed.xz;
        transformed.y *= 1.0 + (twHash(twIp + 11.3) - 0.5) * 0.2 * smoothstep(0.3, 0.75, twH);
        // lean, in metres at the top: the meadow's slow field plus this tree's own, turned into the model's frame
        vec2 twLean = (vec2(twNoise(twIp * 0.018), twNoise(twIp * 0.018 + 17.3)) - 0.5) * 1.6 + (vec2(twHash(twIp), twHash(twIp + 3.1)) - 0.5) * 1.1;
        vec3 twL = transpose(mat3(instanceMatrix)) * vec3(twLean.x, 0.0, twLean.y) / max(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), 1e-4);
        transformed.xz += twL.xz * twH * twH; transformed.y -= drop;
      }
      #endif`);
  };
  mat.customProgramCacheKey = () => baseKey + '|treewarp' + (hung ? 'hung' : '');
  return mat;
}

export function cutoutDepth(map, alphaTest = 0.5) {
  return new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest });
}

/**
 * Soft leaf edges: cut-out leaves, petals and grass cards get antialiased edges through
 * alpha-to-coverage instead of a hard alpha test. The texture's alpha is first sharpened to a
 * one-pixel ramp around the cut-off (so leaves keep their shape and thickness), then the
 * multisampled buffer turns that ramp into partial coverage. Without multisampling the
 * sharpened alpha behaves just like the old alpha test. Apply it last (after addWind, which
 * replaces onBeforeCompile).
 */
/**
 * Leaf cards that go as they turn their edge to you: seen edge on a spray of leaves was a long thin streak. And far off they keep their leaves: in the small versions of the picture a
 * thin leaf is only half there, and the cut at one half took it away. (Before softEdges, which looks at how much of it is left.)
 */
export function edgeOn(mat) {
  const prev = mat.onBeforeCompile, baseKey = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `{ vec2 ux = dFdx(vUv) * 1024.0, uy = dFdy(vUv) * 1024.0; float a = dot(ux, ux), b = dot(uy, uy); diffuseColor.a *= 1.0 + 0.125 * max(0.0, log2(max(min(a, b), max(a, b) / 16.0))); } // (as the picture is read: up to four times finer along a slant)
      diffuseColor.a *= smoothstep(0.07, 0.24, abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), normalize(vViewPosition))));
      #include <alphatest_fragment>`);
  };
  mat.customProgramCacheKey = () => baseKey + '|edgeon';
  return mat;
}
export function softEdges(mat) {
  const prev = mat.onBeforeCompile, baseKey = mat.customProgramCacheKey();
  mat.alphaToCoverage = true; fewTaps(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `#ifdef ALPHATEST
      #if __VERSION__ >= 300
        diffuseColor.a = clamp((diffuseColor.a - ALPHATEST) / max(fwidth(diffuseColor.a), 1e-4) + 0.5, 0.0, 1.0);
        /*opens*/if (diffuseColor.a < 0.01) discard;
      #else
        if (diffuseColor.a < ALPHATEST) discard;
      #endif
      #endif`);
  };
  mat.customProgramCacheKey = () => baseKey + '|soft';
  return mat;
}

/**
 * What stands between the camera and you, and what stands right before the lens. The camera is some metres behind you, and what you take from a tree, or build beside it, you do beneath its crown: that hung
 * before the lens, and of yourself there was nothing to be seen. So the leaves between the camera and you open, a round way through them as wide as you are and a good deal more, and so do those before the lens:
 * a spray three metres off is a third of the picture (in the woods a player had nothing but leaves before them for whole walks, 2026-12-27). Trunks open the same way, but only right before the lens; their thin
 * branches go with the leaves, or they would hang there bare.
 * windowU: xyz: where you are as the camera sees it; w: how wide the way is (m; 0: all is shut). How far before the lens it is open: core/lens.js.
 */
export const windowU = { value: new THREE.Vector4(0, 0, -8, 0) };
const bodyU = { value: new THREE.Vector4(0, 0, -8, 0) }; // (bodyU: the same for what is built: it opens only where it covers you from the hips up)
const youAt = new THREE.Vector3(), bodyAt = new THREE.Vector3(), youSeen = new THREE.Vector3();
/** Open the leaves toward this spot, `wide` metres round it (systems/camera.js, each frame; 0: shut, for a picture that has you not in its middle), and `lens` metres before the lens; trunks `bark` metres. What is built stays shut, and a figure whole: openThings, after this. */
export const openLeaves = (x, y, z, wide, lens = 2, bark = 2) => { youAt.set(x, y, z); windowU.value.w = wide; lensU.value.set(lens, bark, 0, 0); bodyU.value.w = 0; };
/** Open what is built (a wall, a roof, a wing, a workshop) where it covers this spot, `wide` metres round it, and `lens` metres before the lens; and let a figure go that is nearer to the lens than `figure` metres. */
export const openThings = (x, y, z, wide, lens, figure) => { bodyAt.set(x, y, z); bodyU.value.w = wide; lensU.value.z = lens; lensU.value.w = figure; };
/** For tests: how all this stands. */
export const openView = () => ({ leaves: windowU.value.w, lens: lensU.value.x, bark: lensU.value.y, things: bodyU.value.w, thingsLens: lensU.value.z, figure: lensU.value.w });
/** What is built opens so (weatherize puts it into every solid thing but the ground, and windowed takes it out again of what opens as trees do). */
const THINGS = `
      /*things*/if (uBody.w > 0.0 && !isOrthographic) {
        vec3 at = -vViewPosition; float off = dot(at, at), to = dot(uBody.xyz, uBody.xyz);
        if (off < max(to, uLens.z * uLens.z)) {
          float away = sqrt(to), along = dot(at, uBody.xyz) / away;
          vec3 by = at - uBody.xyz * (along / away); by.y *= by.y < 0.0 ? 1.4 : 1.0; // (less far down: a bench before your feet stays whole)
          float open = max(smoothstep(uBody.w * 1.12, uBody.w * 0.78, length(by)) * smoothstep(away - 0.8, away - 1.4, along), smoothstep(uLens.z, uLens.z * 0.78, sqrt(off)));
          if (open > 0.002 && ${GRAIN} < open) discard;
        }
      }/*things.*/`;
function opensThings(sh) {
  sh.uniforms.uBody = bodyU; sh.uniforms.uLens = lensU;
  sh.fragmentShader = 'uniform vec4 uBody; uniform vec4 uLens;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>' + THINGS);
}
/** Something built that takes no weather (a chart on a wall, the painted inside of a dome) opens with the wall it hangs on. */
export function opensToo(mat) {
  const prev = mat.onBeforeCompile, baseKey = mat.customProgramCacheKey(); mat.onBeforeCompile = (sh, r) => { prev.call(mat, sh, r); opensThings(sh); }; mat.customProgramCacheKey = () => baseKey + '|things'; return mat;
}
/** Leaves, and trunks, that open as trees do. */
export function windowed(mat) {
  const prev = mat.onBeforeCompile, baseKey = mat.customProgramCacheKey(), leaf = mat.alphaToCoverage;
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.uniforms.uYou = windowU; if (!sh.uniforms.uLens) { sh.uniforms.uLens = lensU; sh.fragmentShader = 'uniform vec4 uLens;\n' + sh.fragmentShader; }
    let f = sh.fragmentShader.replace(THINGS, '').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      float opens = 0.0; ${leaf ? '' : '// (how thin the wood is here: how fast its roundness turns, 1 / its radius)\n      float thin = 0.0;\n      #if __VERSION__ >= 300\n        thin = smoothstep(4.5, 9.0, length(fwidth(vNormal)) / max(length(fwidth(vViewPosition)), 1e-5));\n      #endif'}
      if (uYou.w > 0.0) {
        vec3 at = -vViewPosition; float off = dot(at, at), to = dot(uYou.xyz, uYou.xyz);
        if (off < max(to * 1.2, uLens.x * uLens.x)) {
          float away = sqrt(to), along = dot(at, uYou.xyz) / away, lens = ${leaf ? 'uLens.x' : 'mix(uLens.y, max(uLens.y, uLens.x * 0.86), thin)'};
          // (it is in the way if it is nearer than you, and no further beside the line from the lens to you than the way through is wide: as wide all along; but to what is far off, the rocket at its start, it widens from the lens on)
          float wide = uYou.w * max(along / away, min(1.0, 8.5 / away));
          opens = max(smoothstep(wide, wide * 0.68, length(at - uYou.xyz * (along / away))) * smoothstep(away - 0.3, away - 0.9, along), smoothstep(lens, lens * 0.55, sqrt(off)));
        }
      }
      ${leaf ? '#if __VERSION__ < 300\n      ' : ''}if (opens > 0.002 && ${GRAIN} < opens) discard;${leaf ? '\n      #else\n      if (opens > 0.995) discard; // (nothing is left of it: its picture need not be looked at)\n      #endif' : ''}`);
    // (leaves have soft edges, out of the picture's four samples: they go the same way, and no grain is seen in them)
    if (leaf) f = f.replace('/*opens*/', `diffuseColor.a *= clamp(1.0 - opens + (${GRAIN} - 0.5) * 0.25 * min(1.0, opens * 8.0), 0.0, 1.0); `);
    sh.fragmentShader = 'uniform vec4 uYou;\n' + f;
  };
  mat.customProgramCacheKey = () => baseKey + '|window';
  return mat;
}

/** A tree's crown with light through its leaves (leafU). How much crown the light has come through is read from the shadow map: the metres between what it met first and this leaf. */
export function leafLight(mat) {
  const prev = mat.onBeforeCompile, baseKey = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.uniforms.uLeaf = leafU;
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', THROUGH_GLSL + 'void main() {').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      {
        vec3 toSun = directionalLights[0].direction, glow = leafThrough(material.diffuseColor) * directionalLights[0].color;
        reflectedLight.indirectDiffuse += glow * (uLeaf.z * (1.0 - saturate(dot(geometry.normal, toSun))));
        float toward = dot(-geometry.viewDir, toSun);
        if (uLeaf.y > 0.0 && toward > 0.0) {
          float deep = 1.9; // (metres of leaves, where no map says: what lets as much through as a crown does on the whole, measured on four kinds. The far trees' cards take the same: world/farforest.js)
          #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && __VERSION__ >= 300
          vec3 at = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w;
          float inside = uLeaf.w * smoothstep(0.0, 0.1, min(min(at.x, 1.0 - at.x), min(at.y, 1.0 - at.y))) * (1.0 - smoothstep(40.0, 54.0, length(vViewPosition))); // (trees further off do not cast into it: lodSet's band)
          if (inside > 0.0) deep = mix(deep, max(0.0, at.z - unpackRGBAToDepth(textureLod(directionalShadowMap[0], vec2(at.x * farLook.x, at.y), 0.0))) * 319.0, inside);
          #endif
          toward *= toward;
          reflectedLight.directDiffuse += glow * (uLeaf.y * toward * toward * exp(-0.6 * deep));
        }
      }
      #endif`);
  };
  mat.customProgramCacheKey = () => baseKey + '|leaflight';
  return mat;
}

/** How far a blossom's colour (the shader's variable `c`) is a pink, 0..1: only the pinks are softened by day. Yellow and red blossom, taken half-way to grey, was brown. */
export const pinkOf = (c) => `smoothstep(0.0, 0.12, (${c}.b - ${c}.g) / max(max(${c}.r, ${c}.g), max(${c}.b, 0.001)))`;
/**
 * Blossom that glows by night (the owner: "make cherry blossom trees and leaves glow at night"): a crown
 * lights up in its own pink, soft, not white-hot as the neon flowers are, so a grove at night is a
 * field of lanterns. Before the haze, so far trees still melt into the night. Apply after addWind and treeWarp.
 */
export function blossomGlow(mat, k = 1) {
  const prev = mat.onBeforeCompile, baseKey = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.uniforms.uNeon = neonU;
    sh.fragmentShader = 'uniform float uNeon;\n' + sh.fragmentShader.replace('#include <fog_fragment>', `if (uNeon > 0.001) {
        // (in step with the petals' own picture, so the light and dark of the blossom still show: the owner, 2026-12-03,
        // "glow too much which hides the texture". It was one flat pink from the hue alone, at 0.6 to 0.9, the same over every petal.)
        // (a third of the way to grey: the petals' own colour alone glowed a hard crimson, not the soft pink)
        vec3 bc = diffuseColor.rgb, soft = mix(bc, vec3(dot(bc, vec3(0.3333))), 0.35);
        gl_FragColor.rgb = max(gl_FragColor.rgb, soft * 0.38 * uNeon * ${(1.0 * k).toFixed(3)});
      }
      #include <fog_fragment>`);
  };
  mat.customProgramCacheKey = () => baseKey + '|blossomglow' + k;
  return mat;
}
/** How strongly the flowers glow (0 by day, 1 deep in the night); set each frame from the time of day. */
export const neonU = { value: 0 };
/**
 * Neon flowers: at night petals light up in their own colour, pushed to full saturation and
 * bright enough for the glow (bloom) to catch them. Green parts of a texture (stems, sepals) stay dark. Near by it is a flower with a light in it: veins and folds stay, and what is turned from the sky is dimmer.
 * Added before the haze, so far-off flowers still melt into the night. Apply after addWind.
 */
export function neonAtNight(mat, k = 1) {
  const prev = mat.onBeforeCompile, baseKey = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.uniforms.uNeon = neonU;
    sh.fragmentShader = 'uniform float uNeon;\n' + sh.fragmentShader.replace('#include <fog_fragment>', `if (uNeon > 0.001) {
        vec3 nc = diffuseColor.rgb;
        float nm = max(max(nc.r, nc.g), nc.b), nl = min(min(nc.r, nc.g), nc.b);
        vec3 vivid = nc / max(nm, 1e-3);
        vivid = mix(vec3(0.75, 0.85, 1.0), (vivid - nl / max(nm, 1e-3) * 0.6) / (1.0 - nl / max(nm, 1e-3) * 0.6 + 1e-3), smoothstep(0.04, 0.25, (nm - nl) / max(nm, 1e-3)));
        float petal = 1.0 - smoothstep(0.0, 0.06, nc.g - max(nc.r, nc.b));
        // from afar a white-hot core under the colour, like a neon tube, so the glow (bloom) haloes even deep violets; within some paces that was cut out of bright paper
        float near = smoothstep(24.0, 8.0, 1.0 / gl_FragCoord.w), lit = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.3333)) / max(dot(nc, vec3(0.3333)), 0.02);
        vec3 lamp = vivid * 1.5 + 0.3, flower = mix(nc, vivid * nm, 0.5) * (0.22 + 0.7 * nm * nm) * (0.65 + 0.6 * smoothstep(0.03, 0.22, lit));
        gl_FragColor.rgb = max(gl_FragColor.rgb, mix(lamp, flower, near) * petal * uNeon * ${(1.0 * k).toFixed(3)}); // (max, not add: petals still lit by the dusk do not blow out)
      }
      #include <fog_fragment>`);
  };
  mat.customProgramCacheKey = () => baseKey + '|neon' + k;
  return mat;
}

/**
 * One material for all plain pieces: what tells one from another (its colour, how rough and how metallic it is, and whether rain and snow show on it) is in the
 * corners of its shape, and its edges in its normals. So a thing of nine materials is drawn in two or three goes, and a row of such things without a change between them.
 */
const PLAIN = new THREE.MeshStandardMaterial().customProgramCacheKey(), COMMON = new Map();
function common(side) {
  let m = COMMON.get(side); if (m) return m;
  m = weatherize(new THREE.MeshStandardMaterial({ vertexColors: true, side }), 'std'); const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.vertexShader = 'attribute vec3 aSurf;\nvarying vec3 vSurf;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSurf = aSurf;');
    sh.fragmentShader = 'varying vec3 vSurf;\n' + sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('float sAmt = SNOW_AMOUNT', 'float sAmt = vSurf.z * SNOW_AMOUNT').replace('uWet * 0.38', 'vSurf.z * uWet * 0.38').replace('uWet * (1.0 - sAmt)', 'vSurf.z * uWet * (1.0 - sAmt)');
  };
  m.customProgramCacheKey = () => key + '|common';
  COMMON.set(side, m); return m;
}
/** Can it be drawn with the common one? Not what is see-through, wears a picture, glows, has a way of its own to be drawn, or is marked as one that is changed later on (`userData.own`). */
function isPlain(m) {
  if (m.type !== 'MeshStandardMaterial' || m.userData.own || m.transparent || m.opacity !== 1 || m.alphaTest || m.wireframe || m.polygonOffset || !m.depthWrite || !m.depthTest || !m.fog || m.emissive.getHex() || ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'bumpMap', 'alphaMap', 'envMap', 'lightMap', 'emissiveMap', 'displacementMap'].some((k) => m[k])) return false;
  const key = m.customProgramCacheKey(); return key === PLAIN || key === PLAIN + '|wx-std';
}
/** Its piece of the merged shape: a copy laid where it hangs (`at`: a matrix), in one of a common material with all that this has to know of it. */
function pieceOf(m, at, plain) {
  const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(at);
  if (at.determinant() < 0) for (const name in g.attributes) { const { array: a, itemSize: s } = g.attributes[name]; for (let i = 0; i < a.length; i += 3 * s) for (let k = 0; k < s; k++) { const q = a[i + s + k]; a[i + s + k] = a[i + 2 * s + k]; a[i + 2 * s + k] = q; } } // (a mirrored piece is turned inside out by it: its corners the other way round)
  if (!plain) return g;
  const t = m.material, n = g.attributes.position.count, was = t.vertexColors && g.attributes.color, C = new Float32Array(n * 3), F = new Float32Array(n * 3), c = t.color, wx = t.customProgramCacheKey() === PLAIN ? 0 : 1;
  const k = was && was.normalized ? 1 / (2 ** (8 * was.array.BYTES_PER_ELEMENT) - 1) : 1;
  for (let i = 0; i < n; i++) { C[i * 3] = c.r * (was ? was.getX(i) * k : 1); C[i * 3 + 1] = c.g * (was ? was.getY(i) * k : 1); C[i * 3 + 2] = c.b * (was ? was.getZ(i) * k : 1); F[i * 3] = t.roughness; F[i * 3 + 1] = t.metalness; F[i * 3 + 2] = wx; }
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aSurf', new THREE.BufferAttribute(F, 3));
  if (t.flatShading || !g.attributes.normal) g.computeVertexNormals(); // (each face by itself: no two share a corner here)
  return g;
}
/** Several shapes as one, with the attributes that they all have. */
function joined(geos) {
  const names = Object.keys(geos[0].attributes).filter((n) => geos.every((g) => g.attributes[n] && g.attributes[n].itemSize === geos[0].attributes[n].itemSize)), out = new THREE.BufferGeometry(); let n = 0; for (const g of geos) n += g.attributes.position.count;
  for (const name of names) {
    const size = geos[0].attributes[name].itemSize, arr = new Float32Array(n * size); let o = 0;
    for (const g of geos) { arr.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  out.computeBoundingSphere(); return out;
}

/**
 * Fewer draws: the meshes hanging straight under `group` that never move on their own are merged, one
 * mesh per material (and per shadow setting), in the group's own frame. Each draw costs a fixed amount of
 * the frame on integrated graphics, whatever its size, so a jetty of 27 planks and posts drawn as 4 meshes
 * is much cheaper. Only plain meshes (not instanced, not skinned) with the same set of attributes merge.
 * `plain`: all plain pieces become one, whatever they are of (see `common` above). `deep`: all that hangs under it, not only its own children (nothing of it may move by itself; what has
 * a name is moved or lit by somebody, and is left alone with all that hangs on it).
 */
export function mergeStatic(group, { plain = false, deep = false } = {}) {
  const sets = new Map(), all = [], at = new Map();
  if (deep) { const go = (o, M) => { for (const c of o.children) { if (!c.visible || c.name || c.userData.limb) continue; c.updateMatrix(); const K = new THREE.Matrix4().multiplyMatrices(M, c.matrix); at.set(c, K); if (c.isMesh) all.push(c); go(c, K); } }; go(group, new THREE.Matrix4()); }
  else for (const c of group.children) if (c.isMesh && !c.children.length) { c.updateMatrix(); at.set(c, c.matrix); all.push(c); }
  for (const m of all) {
    if (m.isInstancedMesh || m.isSkinnedMesh || Array.isArray(m.material) || m.customDepthMaterial || m.userData.keep || m.userData.own) continue;
    const key = [plain && isPlain(m.material) ? 'plain' + m.material.side : m.material.uuid, m.castShadow ? 'c' : '', m.receiveShadow ? 'r' : '', m.renderOrder, m.layers.mask].join('/');
    if (!sets.has(key)) sets.set(key, []);
    sets.get(key).push(m);
  }
  for (const list of sets.values()) {
    if (list.length < 2) continue;
    const first = list[0], many = plain && isPlain(first.material), geos = list.map((m) => pieceOf(m, at.get(m), many));
    const mesh = new THREE.Mesh(joined(geos), many ? common(first.material.side) : first.material);
    mesh.castShadow = first.castShadow; mesh.receiveShadow = first.receiveShadow; mesh.renderOrder = first.renderOrder; mesh.layers.mask = first.layers.mask;
    for (const m of list) { for (const c of [...m.children]) if (deep) m.parent.attach(c); m.parent.remove(m); m.geometry.dispose(); }
    group.add(mesh);
  }
  return group;
}
/** The same for a thing with limbs (the groups that are moved against each other): what hangs together is drawn as one, limb by limb. */
export function mergeLimbs(group, limbs) {
  for (const l of limbs) l.userData.limb = true;
  for (const l of [group, ...limbs]) mergeStatic(l, { plain: true, deep: true });
  return group;
}
