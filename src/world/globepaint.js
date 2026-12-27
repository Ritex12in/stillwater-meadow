// The planet painted as it looks from space, by the same rules the land under your feet is made by
// (core/lie.js): the coast you see here is the coast you walk. The graphics card does it once, in a moment, into
// two cube maps and a closer picture of the country round home; after that the globe costs next to nothing to
// draw (world/globelook.js; the map has a look of its own: ui/globemap.js). Plain WebGL2 (core/gl2.js), so the opening can run it in a worker.
//
// The cube maps lie along home's own axes, as the folded sheet does (core/fold.js): their x is east at home, y
// south, z out of the ground there. So each face of the sheet is one face of the cube, and every point of it is
// worked out in the sheet's own metres, where the noise of the land lives.
import { SIDE, BALL, COAST_BY, FOOT_BY, WARM_BY, WET_BY, DEEP, RANGE_FROM, RANGE_FULL } from '../core/measures.js';
import { LW, LH, CW, CH } from '../core/planet.js';
import { program, remember, blank, table, mesh } from '../core/gl2.js';
import { GRAIN3 } from './globelook.js';

const HALF = SIDE / 2, n1 = (v) => v.toFixed(1), n5 = (v) => v.toFixed(5);
/** How far the closer picture reaches round home, as a share of its face (its middle quarter: 2.5 km each way). */
export const NEAR_SPAN = 0.25;
/** How a way out (home's axes) lies on each face of a cube map, as WebGL lays them: +x, -x, +y, -y, +z, -z. */
export const CUBE = [(d) => [-d[2], -d[1]], (d) => [d[2], -d[1]], (d) => [d[0], d[2]], (d) => [d[0], -d[2]], (d) => [d[0], -d[1]], (d) => [-d[0], -d[1]]];

const VERT = `#version 300 es
layout(location=0) in vec2 aAt; layout(location=1) in vec2 aSheet; layout(location=2) in vec3 aOut; layout(location=3) in vec3 aSx; layout(location=4) in vec3 aSz;
uniform float uZoom; out vec2 vSheet; out vec3 vOut, vSx, vSz;
void main() { vSheet = aSheet; vOut = aOut; vSx = aSx; vSz = aSz; gl_Position = vec4(aAt * uZoom, 0.0, 1.0); }`;

// (one shader for each of the two pictures it makes. A single one that fills both at once has less to draw; but the browser makes it anew when it is first used, whatever was made of it beside the page before, and everything waits for that: five seconds)
const frag = (last) => `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
in vec2 vSheet; in vec3 vOut, vSx, vSz;
out vec4 oOut;
uniform sampler2D uLand, uAir; uniform bool uHome; uniform mat3 uAxes; uniform ivec3 uM; uniform int uThree;
// noise1 and noise4 of core/fold.js: the same sums in whole numbers, so it is the same land
struct Field { ivec4 n; vec4 f; ivec4 s; };
uniform Field uCoast, uFoot, uWarm, uWetter;
float scr(int h) { uint a = uint(h); a = (a ^ (a >> 13)) * 1274126177u; return float(a ^ (a >> 16)) / 4294967296.0; }
float noise1(Field F, vec2 p, int o) {
  vec2 q = p * F.f[o], c = floor(q), t = q - c; ivec2 i = ivec2(c); t = t * t * (3.0 - 2.0 * t);
  int A = uM.x * i.x, B = uM.y * i.y, C = (uM.z * F.n[o]) ^ F.s[o], A1 = A + uM.x, B1 = B + uM.y;
  return mix(mix(scr(A ^ B ^ C), scr(A1 ^ B ^ C), t.x), mix(scr(A ^ B1 ^ C), scr(A1 ^ B1 ^ C), t.x), t.y);
}
float noise4(Field F, vec2 p) { return (0.5 * noise1(F, p, 0) + 0.25 * noise1(F, p, 1) + 0.125 * noise1(F, p, 2) + 0.0625 * noise1(F, p, 3)) / 0.9375; }
// a smooth reading of one of the planet's grids (core/planet.js aim and read)
vec4 grid(sampler2D g, float lat, float lon) {
  ivec2 z = textureSize(g, 0); vec2 p = vec2((lon + 180.0) / 360.0 * float(z.x), clamp((90.0 - lat) / 180.0 * float(z.y), 0.5, float(z.y) - 0.5)), c = floor(p), a = p - c; ivec2 i = ivec2(c); i.y = min(i.y, z.y - 1);
  vec3 wx = vec3(0.5 * (1.0 - a.x) * (1.0 - a.x), 0.0, 0.5 * a.x * a.x), wy = vec3(0.5 * (1.0 - a.y) * (1.0 - a.y), 0.0, 0.5 * a.y * a.y); wx.y = 1.0 - wx.x - wx.z; wy.y = 1.0 - wy.x - wy.z;
  vec4 s = vec4(0.0);
  for (int b = 0; b < 3; b++) for (int d = 0; d < 3; d++) s += wx[d] * wy[b] * texelFetch(g, ivec2((i.x + d - 1 + z.x) % z.x, clamp(i.y + b - 1, 0, z.y - 1)), 0);
  return s;
}
// (finer, for the painting alone: the ridges of the mountains, the rolling of the hills, the patches of wood and field)
${GRAIN3}
// (three grains at once. Only the page knows that the loop has three rounds (uThree): what it knows for certain the browser writes out one by one, and it was four times as long at making these shaders, with the planet waiting for them)
vec3 grains(vec3 q, vec3 by, vec3 add) { vec3 g = vec3(0.0); for (int k = 0; k < uThree; k++) { vec3 on = vec3(k == 0, k == 1, k == 2); g += on * grain3(q * dot(on, by) + dot(on, add)); } return g; }
float ridges(vec3 q) { q += grains(q, vec3(13.0), vec3(0.0, 5.0, -5.0)) * 0.022; vec3 r = 1.0 - abs(grains(q, vec3(17.0, 41.0, 97.0), vec3(0.0, 9.0, -4.0)) * vec3(1.5, 1.7, 1.8)); r = max(r, 0.0); r *= r; return clamp(r.x * 0.46 + (0.25 + 0.75 * r.x) * r.y * (0.36 + 0.34 * r.z) + r.z * 0.10, 0.0, 1.2); }
float hills(vec3 q) { return grain3(q * 52.0) * 0.4 + grain3(q * 110.0) * 0.2; }
vec3 rgb(float r, float g, float b) { return vec3(r, g, b) / 255.0; }
void main() {
  vec2 p = vSheet * ${n1(HALF)}; vec3 o = normalize(vOut), h = o * uAxes; float lat = degrees(asin(clamp(o.y, -1.0, 1.0))), lon = degrees(atan(o.z, o.x));
  // the country here, by the rules of core/lie.js (countryAt)
  vec4 land = grid(uLand, lat, lon), air = grid(uAir, lat, lon); float foot = noise4(uFoot, p) - 0.5, d = uHome ? length(p - 210.0) : 1e5, corner = length(${n1(HALF)} - abs(p));
  float rag = (noise4(uCoast, p) - 0.5) * ${n5(COAST_BY)}, s = land.x + rag + 0.2 * (1.0 - smoothstep(500.0, 1200.0, d));
  if (corner < 4200.0) s = min(s, ${n5(DEEP * 1.5)} + 0.4 * smoothstep(1700.0, 3000.0, corner + foot * 2400.0) + rag * smoothstep(1200.0, 2600.0, corner));
  float range = smoothstep(${n1(RANGE_FROM)}, ${n1(RANGE_FULL)}, land.y + foot * ${n1(FOOT_BY)}) * smoothstep(300.0, 1000.0, d) * smoothstep(-0.02, 0.06, s);
  float mild = smoothstep(140.0, 500.0, d), t = air.x + (noise4(uWarm, p) - 0.5) * ${n1(WARM_BY)}, cold = clamp((18.0 - t) / 30.0, -0.6, 1.6) * (0.3 + 0.7 * mild), wet = 0.52 + (air.z + (noise4(uWetter, p) - 0.5) * ${n5(WET_BY)} - 0.52) * mild;
  vec3 G = grains(o, vec3(40.0, 83.0, 210.0), vec3(3.0, 0.0, 0.0)); float broad = 0.5 + 0.55 * (G.x * 0.62 + G.y * 0.38), fine = 0.5 + 0.6 * G.z, dryLand = smoothstep(-0.005, 0.005, s);
${last}
}`;
const COLOURS = frag(`  // what grows on it
  float crest = ridges(o);
  float dry = smoothstep(0.45, 0.37, wet), desert = smoothstep(0.31, 0.21, wet), lush = smoothstep(0.55, 0.66, wet), hot = smoothstep(-0.18, -0.36, cold), taiga = smoothstep(0.05, 0.2, cold), tundra = smoothstep(0.24, 0.3, cold);
  float wood = smoothstep(0.42, 0.6, broad + (fine - 0.5) * 0.14);
  vec3 c = mix(rgb(112.0, 132.0, 76.0), rgb(58.0, 88.0, 48.0), wood * 0.85); c = mix(c, rgb(42.0, 82.0, 46.0), lush * (0.55 + 0.45 * wood)); c = mix(c, mix(rgb(156.0, 142.0, 100.0), rgb(116.0, 114.0, 74.0), wood), dry);
  c = mix(c, mix(rgb(204.0, 172.0, 126.0), rgb(180.0, 134.0, 94.0), smoothstep(0.35, 0.65, broad)), desert * (0.45 + 0.55 * max(hot, 0.25))); c = mix(c, mix(rgb(38.0, 78.0, 40.0), rgb(22.0, 58.0, 34.0), wood), lush * hot);
  c = mix(c, mix(rgb(84.0, 100.0, 76.0), rgb(40.0, 66.0, 54.0), wood), taiga * (1.0 - desert)); c = mix(c, mix(rgb(142.0, 138.0, 110.0), rgb(116.0, 122.0, 102.0), broad), tundra);
  c = mix(c, mix(rgb(94.0, 86.0, 80.0), rgb(134.0, 122.0, 106.0), crest), smoothstep(0.12, 0.62, range) * (0.55 + 0.45 * crest)); c = mix(c, mix(rgb(44.0, 37.0, 38.0), rgb(82.0, 68.0, 64.0), crest), land.w * smoothstep(0.06, 0.25, range) * 0.88); c *= 0.93 + 0.14 * fine; // (last, the black country round a volcano)
  c = mix(rgb(186.0, 174.0, 142.0), c, smoothstep(0.0, 0.010, s)); // (the beach)
  // the sea: turquoise over the shallows, then blue, darker the deeper it is
  float shallow = smoothstep(${n5(DEEP * 1.25)}, 0.0, s), deep = smoothstep(-400.0, -4300.0, land.z), warmSea = smoothstep(8.0, 24.0, t);
  vec3 w = mix(rgb(16.0, 54.0, 96.0), rgb(7.0, 30.0, 68.0), deep * (0.7 + 0.3 * broad)); w = mix(w, rgb(18.0, 58.0, 86.0), 0.45 * (1.0 - warmSea)); w = mix(w, mix(rgb(38.0, 86.0, 104.0), rgb(46.0, 124.0, 138.0), warmSea), shallow * shallow * shallow);
  oOut = vec4(mix(w, c, dryLand), dryLand);`);
const LIE = frag(`  // which way it falls, for the light, along two ways of its own at every spot; and for the snow, which comes and goes with the year (world/globelook.js), how warm its warmest month is and its coldest, up on its heights
  const float e = 24.0; vec3 R = vec3(0.0), H = vec3(0.0); // (here, a little to the east, a little to the south)
  for (int k = 0; k < uThree; k++) { vec3 on = vec3(k == 0, k == 1, k == 2), q = o + (on.y * vSx + on.z * vSz) * (e / ${n1(BALL)}); R += on * ridges(q); H += on * hills(q); }
  float crest = R.x; vec2 fall = (range * 250.0 * (R.yz - R.x) + 34.0 * (H.yz - H.x)) / e;
  float up = range * (0.35 + 0.65 * crest) * 15.0 + (fine - 0.5) * 1.6 + (broad - 0.5) * 4.0; vec3 g = (normalize(vSx) * fall.x + normalize(vSz) * fall.y) * dryLand * uAxes;
  float a = 1.0 / (1.0 + max(h.z, -0.9999)), b = -h.x * h.y * a; vec2 k = vec2(dot(g, vec3(1.0 - h.x * h.x * a, b, -h.x)), dot(g, vec3(b, 1.0 - h.y * h.y * a, -h.y)));
  oOut = vec4(clamp((vec2(t, air.y) - up + 60.0) / 100.0, 0.0, 1.0), 0.5 + 0.5 * clamp(k, -1.0, 1.0));`);

/** One face of the sheet as a mesh over a face of the cube: where each point lies on the cube's face, on the sheet, on the ball, and which ways the sheet runs there. (All told by the face itself: what the plane shows there just now does not come into it.) */
function faceMesh(gl, q, { outIn, HOME_AXES }, cells) {
  const W = cells + 1, data = new Float32Array(W * W * 13), index = new Uint16Array(cells * cells * 6), axis = q.f.n[0], side = axis * 2 + (q.f.n[1] < 0 ? 1 : 0), e = 2e-4; let o = 0, k = 0;
  const own = (h, m = 1) => [0, 1, 2].map((i) => (h[0] * HOME_AXES[0][i] + h[1] * HOME_AXES[1][i] + h[2] * HOME_AXES[2][i]) * m); // (from home's axes to the planet's)
  const run = (u0, v0, u1, v1) => { const a = outIn(q, u0, v0), b = outIn(q, u1, v1); return own(b.map((v, i) => v - a[i]), BALL / HALF / (u1 - u0 + v1 - v0)); };
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const u = i / cells * 2 - 1, v = j / cells * 2 - 1, h = outIn(q, u, v), m = Math.abs(h[axis]), at = CUBE[side](h);
    data.set([at[0] / m, at[1] / m, u, v, ...own(h), ...run(Math.max(-1, u - e), v, Math.min(1, u + e), v), ...run(u, Math.max(-1, v - e), u, Math.min(1, v + e))], o); o += 13;
  }
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) { const a = j * W + i; index.set([a, a + 1, a + W, a + 1, a + W + 1, a + W], k); k += 6; }
  return { side, mesh: mesh(gl, [2, 2, 3, 3, 3], data, index) };
}

/** The shaders that paint (`each`), which take a moment to be made and need no planet: ask for them early. */
export const paintProgram = (gl) => { const each = [COLOURS, LIE].map((f) => program(gl, VERT, f, 'globe')); return { each, done: () => each.every((S) => S.done()) }; };
/**
 * Paint this visit's planet with a WebGL2 context, with the shaders (above) and the planet's own rules (core/fold.js and core/lie.js, which can only be loaded once there is one). Gives its textures: `colour` (rgb as you would see it in summer; a: 1 land, 0 sea) and `data`
 * (r and g: the warmest and the coldest month, (degrees C + 60) / 100; b and a: which way the ground falls), cube maps `size` wide;
 * and `near` and `nearData`, the same of the country round home alone (NEAR_SPAN), `size` wide.
 */
export function paintGlobe(gl, S, fold, lie, size = 1024) { const work = paintSteps(gl, S, fold, lie, size); for (;;) { const r = work.next(); if (r.done) return r.value; } }
/** The same a step at a time, for a page that is busy with other things: call `next()` till it is `done` (with `parts` over 1 other things may be drawn with this context in between). `cells`: how finely the bend of the ball is followed; `parts`: each face in so many squares by so many, a step each, for where the graphics card has a game to draw as well; the shaders are kept if `S.keep` is set; `close`: with the picture of home's own country, or that of another spot: `{ side, x, y, span }`, the side of the cube, the spot on it (-1..1 each way) and how far the picture reaches there. */
export function* paintSteps(gl, S, fold, lie, size = 1024, cells = 72, close = true, parts = 1) {
  const land = new Float32Array(LW * LH * 4), air = new Float32Array(CW * CH * 4), P = fold.PLANET;
  for (let n = 0; n < LW * LH; n++) { land[n * 4] = P.shore[n]; land[n * 4 + 1] = P.high[n]; land[n * 4 + 2] = P.elev[n]; land[n * 4 + 3] = P.ember[n]; }
  for (let n = 0; n < CW * CH; n++) { air[n * 4] = P.warm[n]; air[n * 4 + 1] = P.cold[n]; air[n * 4 + 2] = P.wet[n]; }
  const cube = gl.TEXTURE_CUBE_MAP, flat = gl.TEXTURE_2D, tables = [table(gl, LW, LH, land), table(gl, CW, CH, air)];
  const colour = blank(gl, cube, size), data = blank(gl, cube, size), near = close ? blank(gl, flat, size) : null, nearData = close ? blank(gl, flat, size) : null, fb = gl.createFramebuffer();
  const tell = (f) => S.each.forEach((s) => { s.use(); f((name) => s.u(name)); }), begin = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, size, size); gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); tables.forEach((t, k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(flat, t); }); };
  tell((u) => {
    gl.uniform1i(u('uLand'), 0); gl.uniform1i(u('uAir'), 1); gl.uniform1i(u('uThree'), 3); gl.uniformMatrix3fv(u('uAxes'), false, fold.HOME_AXES.flat());
    for (const [name, F] of Object.entries({ uCoast: lie.COAST, uFoot: lie.FOOT, uWarm: lie.WARM, uWetter: lie.WETTER })) { gl.uniform4iv(u(name + '.n'), F.n); gl.uniform4fv(u(name + '.f'), F.f); gl.uniform4iv(u(name + '.s'), F.s); }
  });
  const rest = () => gl.bindFramebuffer(gl.FRAMEBUFFER, null); // (whoever draws between two steps draws on the page, not into the painting)
  const paint = (m, kind, a, b, zoom) => [a, b].forEach((t, k) => { const s = S.each[k]; s.use(); gl.uniform1f(s.u('uZoom'), zoom); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, kind, t, 0); m.draw(); });
  for (const q of fold.faceSquares()) {
    const f = faceMesh(gl, q, fold, cells), home = q.face === 0, side = gl.TEXTURE_CUBE_MAP_POSITIVE_X + f.side; begin(); tell((u) => { gl.uniform3i(u('uM'), q.mx, q.mz, q.mn); gl.uniform1i(u('uHome'), home ? 1 : 0); });
    if (parts > 1) for (let k = 0, w = Math.ceil(size / parts); k < parts * parts; k++) { if (k) { rest(); yield; begin(); } gl.enable(gl.SCISSOR_TEST); gl.scissor((k % parts) * w, Math.floor(k / parts) * w, w, w); paint(f.mesh, side, colour, data, 1); gl.disable(gl.SCISSOR_TEST); } else paint(f.mesh, side, colour, data, 1);
    if (home && close === true) paint(f.mesh, flat, near, nearData, 1 / NEAR_SPAN);
    if (close.span && f.side === close.side) { const V = size / close.span, at = (v) => Math.round((size - V) / 2 - v * V / 2); gl.viewport(at(close.x), at(close.y), V, V); paint(f.mesh, flat, near, nearData, 1); gl.viewport(0, 0, size, size); }
    f.mesh.free(); rest(); yield;
  }
  gl.deleteFramebuffer(fb); if (!S.keep) { remember(gl, ...S.each.map((s) => s.p)); S.each.forEach((s) => gl.deleteProgram(s.p)); } tables.forEach((t) => gl.deleteTexture(t)); gl.bindVertexArray(null);
  for (const [kind, t] of [[cube, colour], [cube, data], [flat, near], [flat, nearData]]) if (t) { gl.bindTexture(kind, t); gl.generateMipmap(kind); }
  return { colour, data, near, nearData, size };
}
