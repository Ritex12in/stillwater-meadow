// Shaders built beside the page, many at a time.
//
// three builds a material's shader when something that wears it is first drawn, and the page waits until it is done: the picture stood still for a tenth
// of a second to one and a half each time something new came into view, and at the start a hundred of them were built one after another. Here the browser
// is asked for a shader and goes on building it beside the page, several at once (KHR_parallel_shader_compile). What waits for its shader is left out of
// the picture until it is ready, mostly a few frames; what only changes its shader wears the old one until then. Where the browser cannot do this,
// or with `?noahead`, three's own way stays.
//
// (three r128 asks a program for its uniforms as soon as it has set it going, and that question is what makes the page wait. While we ask, it is told that
// there are none; when the program is done its true uniforms are put in their place, and the materials that asked for it are made to look again.)
import { query } from './env.js';
import { scene } from './render.js';
import { remember } from './gl2.js';

let R = null, gl = null, ext = null, Uniforms = null, tell = null;
let world = null, lights = null, hollow = false, dry = false, made = 0, missed = 0, slowest = 0, rest = null, round = 0;
const building = new Map(); // program → { since, wait: [[material, what three is to know of it then]] }
// (the start's shaders are asked for only as many at a time as the browser has helpers to make them, and one. It draws the page's own letters with shaders too, and whenever it needs a new one everything stands still, the opening's picture too,
// until a helper has made it: with a hundred of ours in line before it, that was seven seconds in the middle of the story; with 16, one; with 8, a third of one, and the world was ready as soon)
const line = []; let many = Math.max(3, navigator.hardwareConcurrency || 4), eyes = null, going = 0; // (`line`: what is still to be asked for: [material, object, scene]; `eyes`: the camera; `going`: the timer that sees to it whenever the page has a moment)

/** Set it going (main.js, before anything of the world is drawn). */
export function buildAhead(renderer) {
  gl = renderer.getContext(); ext = renderer.capabilities.isWebGL2 && !query.has('noahead') && gl.getExtension('KHR_parallel_shader_compile');
  if (!ext) return;
  R = renderer; tell = gl.getProgramParameter.bind(gl);
  gl.getProgramParameter = (p, what) => (hollow && what === gl.ACTIVE_UNIFORMS ? 0 : tell(p, what));
  const draw = R.renderBufferDirect, before = scene.onBeforeRender, after = scene.onAfterRender;
  R.renderBufferDirect = (cam, sc, geometry, material, object, group) => {
    if (dry && sc) { line.push([material, object, sc]); return; }
    if (world && (!readyFor(material, object, sc) || dry)) { missed++; return; }
    draw(cam, sc, geometry, material, object, group);
  };
  scene.onBeforeRender = (r, s, cam) => { before(r, s, cam); world = cam; lights = null; tend(2); if (rest) askNext(3); };
  scene.onAfterRender = (...a) => { world = null; after(...a); };
}

/** Is the shader ready with which this material draws this object? If nobody has asked for it yet, it is asked for now. (`sc`: null for a shadow.) */
function readyFor(m, o, sc) {
  const c = m.vertexColors === true && o.geometry.attributes.color, v = (o.isInstancedMesh ? (o.instanceColor !== null ? 3 : 1) : 0) | (o.isSkinnedMesh ? 4 : 0) | (c && c.itemSize === 4 ? 8 : 0);
  let a = m.ahead;
  if (a === undefined) { a = m.ahead = []; a.version = m.version; a.round = round; m.addEventListener('dispose', forget); }
  else if (a.version !== m.version || a.round !== round) { a.version = m.version; a.round = round; a.length = 0; }
  let p = a[v];
  if (p === undefined) p = a[v] = ask(m, o, sc);
  return p.waits !== true;
}
/**
 * Is the shader ready of a mesh that is drawn apart from the scene, in a pass of its own ahead of the picture? If nobody has asked for it yet, it is asked for now. (Its material a raw one: into the shader of any other
 * three writes how many lights the scene has, and it would be made a second time, with the page waiting, when it is drawn where there are none.)
 */
export function readyApart(mesh, camera) {
  if (!ext) return true; const was = world, lit = lights; world = camera; lights = null;
  try { return readyFor(mesh.material, mesh, scene); } finally { world = was; lights = lit; }
}
const forget = (e) => { e.target.removeEventListener('dispose', forget); e.target.ahead = undefined; };

/** Have three set the program going that it will want for this. Returns the program to draw with: the new one, or the old until that is ready. */
function ask(m, o, sc) {
  const P = R.properties.get(m), old = P.currentProgram && P.currentProgram.waits !== true && P.instancing === (o.isInstancedMesh === true) ? Object.assign({}, P) : null;
  const n = R.info.programs.length, { fog, environment } = scene, check = R.debug.checkShaderErrors, it = Object.create(o, { material: { value: m } });
  // (three's compile() takes its lights from the scene and goes through all that is in it: we show it this one thing, and the lights it saw before in this frame)
  scene.traverseVisible = (fn) => { if (!lights) { lights = []; delete scene.traverseVisible; scene.traverseVisible((q) => { if (q.isLight) lights.push(q); }); } lights.forEach(fn); };
  scene.traverse = (fn) => fn(it);
  if (!sc) scene.fog = scene.environment = null; // (as three has it for a shadow)
  hollow = true; R.debug.checkShaderErrors = false;
  try { R.compile(scene, world); } finally { hollow = false; R.debug.checkShaderErrors = check; delete scene.traverse; delete scene.traverseVisible; scene.fog = fog; scene.environment = environment; }
  const p = P.currentProgram;
  if (R.info.programs.length > n) { made++; p.waits = true; building.set(p, { since: performance.now(), wait: [] }); }
  const b = building.get(p); if (!b) return p;
  if (old && old.currentProgram !== p) { // (it goes on in what it wore)
    b.wait.push([m, Object.assign({}, P)]); for (const k in P) delete P[k]; Object.assign(P, old); P.__version = m.version;
    return old.currentProgram;
  }
  b.wait.push([m, null]);
  return p;
}

// Kept for the next visit. Chrome forgets what it made beside the page when it is closed, and each visit waited for the same shaders again, some ten seconds. But it can be made to write them down
// (core/gl2.js remember), once for each, and for as long as that takes every picture stops: some 50 ms mostly, up to half a second for the largest (2026-12-27: 143 shaders, eleven seconds in all). So it is done while the opening
// lies over everything, and what is left then one by one while a page lies over the picture and nothing has been touched for a moment, or when nothing has been touched for a minute (keepShaders). (It was done in every calm moment: on a
// first visit the picture stopped a hundred times, once a second, while you strolled.) What was there almost at once had been written down on an earlier visit, and is let be.
const fresh = []; let start = [], jotted = 0, stirred = 0; // (those to be written down; those of the start, until we know whether they are; when one last was; when anything was last touched)
for (const kind of ['keydown', 'pointerdown', 'pointermove', 'wheel']) window.addEventListener(kind, () => { stirred = performance.now(); }, { passive: true, capture: true });
function jot(ms) { const t = performance.now(); if (t - jotted < ms) return; jotted = t; const p = fresh.shift(); if (p.program !== undefined) { R.state.useProgram(null); remember(gl, p.program); } }
/** Have one more written down, if this is a moment for it (each frame: main.js). `under()`: does a page lie over the picture? */
export function keepShaders(under) { if (!fresh.length || building.size) return; const still = performance.now() - stirred; if (still > 60000) jot(1500); else if (still > 400 && under()) jot(400); }

/** See which programs are done, for up to `ms` milliseconds. */
function tend(ms) {
  const until = performance.now() + ms; let left = building.size;
  for (const [p, b] of building) {
    if (left-- === 0) return; // (each once)
    if (p.program !== undefined && !tell(p.program, ext.COMPLETION_STATUS_KHR)) { if (performance.now() - b.since > (start ? 1000 : 250)) b.late = true; building.delete(p); building.set(p, b); if (performance.now() > until) return; continue; } // (to the end of the line)
    building.delete(p); p.waits = false;
    if (p.program === undefined) continue; // (let go of before it was done)
    const took = performance.now() - b.since; slowest = Math.max(slowest, took);
    if (start && took < 1500 && b.wait.some(([m]) => m.userData.slow)) many = Infinity; // (what takes ten seconds to make is there at once: they come out of the browser's store, and all may be asked for)
    if (tell(p.program, gl.LINK_STATUS)) { if (b.late) fresh.push(p); else if (start) start.push(p); } else console.error('Shader not built (' + p.name + '):', gl.getProgramInfoLog(p.program), ...(gl.getAttachedShaders(p.program) || []).map((s) => gl.getShaderInfoLog(s)));
    if (!Uniforms) Uniforms = p.getUniforms().constructor;
    let u = null; p.getUniforms = () => { if (!u) { const h = hollow; hollow = false; u = new Uniforms(gl, p.program); hollow = h; } return u; }; // (never while we tell it that there are none: another material may ask for this same program, and what wears it would be drawn with no place and no colour. The balloon was without its envelope)
    for (const [m, next] of b.wait) { const P = R.properties.get(m); if (next && P.programs === next.programs) Object.assign(P, next); if (P.currentProgram === p) { P.currentProgram = undefined; P.__version = -1; } } // (three looks the program up again, and takes the uniforms that are in it)
    if (performance.now() > until) return;
  }
}

/**
 * Ask for the shaders of all that is in the scene so far, and of what is not there yet (`soon`: a mesh that wears it). Called before the slowest work of the start (main.js, and buildGround
 * in world/terrain.js): the browser builds them while the page goes on with the world. First those that take long (`slow` in the material's userData), not to be the last to come.
 */
export function askAll(camera, ...soon) {
  if (!ext) return;
  const add = (o) => { if (!o.material) return; for (const m of [].concat(o.material)) if (m.visible !== false) line.push([m, o, scene]); if (o.castShadow && o.customDepthMaterial) line.push([o.customDepthMaterial, o, null]); };
  eyes = camera; soon.forEach(add); scene.traverseVisible(add); line.sort((a, b) => !!b[0].userData.slow - !!a[0].userData.slow); // (what is hidden comes later: askRest)
  feed(400); if (line.length && !going) going = setInterval(() => tendShaders(eyes), 16);
}
/** The next ones in line, as long as there is room, for up to `ms` milliseconds. */
function feed(ms) {
  if (!line.length || building.size >= many) return;
  const until = performance.now() + ms, had = made; world = eyes; lights = null;
  while (line.length && building.size < many && performance.now() < until) readyFor(...line.shift());
  world = null; if (made > had) gl.flush();
}
/** Ask for the shaders of all that is to be seen just now, and draw nothing: the picture on the screen stays. (Each is asked for anew: what was asked for early may have been changed since.) */
export function rehearse(camera) {
  if (!ext) return; round++; eyes = camera; line.length = 0;
  const clear = R.autoClear; dry = true; R.autoClear = false;
  try { R.render(scene, camera); } finally { dry = false; R.autoClear = clear; }
}
/** From now on ask, a few each frame, for the shaders of all else that is in the scene, out of sight or not shown yet: what is met later then finds them ready. */
export function askRest() {
  if (!ext) return;
  rest = []; scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) rest.push([m, o]); });
}
/** Ask in the same way for the shaders of what will be shown before long (its meshes). */
export function askSoon(meshes) { if (ext) rest = (rest || []).concat(meshes.map((o) => [o.material, o])); } // (the last in the list is asked for first)
/** (While few are being built, and for up to `ms` milliseconds: to put a shader's text together takes the page a few.) */
function askNext(ms) {
  const until = performance.now() + ms;
  while (rest.length && building.size < 6 && performance.now() < until) { const [m, o] = rest.pop(); if (m.visible !== false) readyFor(m, o, scene); }
  if (!rest.length) rest = null;
}
/** While nothing is drawn (between the steps of the start, and while the opening lies over it all): go on with what is being built, and what is to be asked for. */
export function tendShaders(camera) { if (!ext) return; if (fresh.length && !start) jot(150); if (!building.size && !rest && !line.length) return; world = camera; lights = null; tend(2); if (rest) askNext(6); world = null; feed(30); }
/** Wait until every shader asked for is ready. */
export async function shadersReady(most = 60) {
  const end = performance.now() + most * 1000;
  while (ext && (building.size || line.length) && performance.now() < end) { tend(12); feed(40); if (building.size || line.length) await new Promise((done) => setTimeout(done, line.length && building.size < many ? 0 : 8)); }
  clearInterval(going); going = 0; if (start) { if (fresh.length) fresh.push(...start); start = null; }
}
/** For tests and the debug panel: how many were built beside the page, how many are being built, how often something was left out for want of one, and how long the slowest took (ms). */
export const shadersView = () => ({ beside: !!ext, made, building: building.size, toAsk: rest ? rest.length : 0, missed, slowest: Math.round(slowest), toKeep: fresh.length });
