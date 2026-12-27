// The map's picture of the whole planet: the globe the opening shows (world/globepaint.js paints it), made to be read. No clouds, an
// even light, the land you have been in in its full colours and all the rest pale, as on a chart that is still being
// filled in, with its coasts plain: you saw them from space. The night lies on it as a soft shade.
//
// It is drawn on a canvas and with a WebGL context of its own, so it has nothing to do with the game's; none is made before
// the map is first drawn out so far that it is wanted, and it is given back some time after the map was closed. The planet is
// painted a little square at a time, one to a frame, as the graphics card has the game to draw as well: first coarsely, which is soon done, and then finely. Where the map is flat, or on its way to being a globe, each face of the ball is drawn
// as a sheet that curls (ui/mapsheet.js has the same sums for what is written over it); the globe itself is worked out dot by dot.
import * as fold from '../core/fold.js';
import * as lie from '../core/lie.js';
import { program, mesh, WHOLE } from '../core/gl2.js';
import { FRAME } from '../world/globelook.js';
import { paintProgram, paintSteps, CUBE } from '../world/globepaint.js';
import { SPAN, CELLS, eachPiece } from '../systems/explored.js';
import { POLE } from './mapsheet.js';
import './globemap.css';

const { BALL, SIDE, faceSquares, outIn } = fold, HALF = SIDE / 2, GRID = 36, SEEN = 512;

/** What a spot of the ball looks like on the map: `h` the way out to it, `nv` how much it is turned toward you. */
const CHART = `
precision highp float; precision highp samplerCube;
uniform samplerCube uColour, uData, uSeen; uniform vec3 uSun, uLamp, uPole; uniform float uYear;
${FRAME}
float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
vec3 chart(vec3 h, float nv) {
  vec4 c = texture(uColour, h), d = texture(uData, h); float seen = texture(uSeen, h).r, land = c.a;
  // the lie of the land, by a lamp up to the left, as on the map of the land about you
  vec3 a, b; ballFrame(h, a, b); vec2 fall = (d.ba - 0.5) * 2.0; vec3 n = normalize(h - (a * fall.x + b * fall.y) * 0.9 * land); float relief = clamp((dot(n, uLamp) - dot(h, uLamp)) * 1.5, -0.42, 0.42);
  // what lies under snow always, and, thinner, what does at this time of the year
  float summer = 0.5 - 0.5 * cos(6.2831853 * (uYear - 0.07)), warmest = d.r * 100.0 - 60.0, t = mix(d.g, d.r, dot(h, uPole) > 0.0 ? summer : 1.0 - summer) * 100.0 - 60.0;
  float always = smoothstep(3.6, -0.6, warmest), snow = max(always, smoothstep(3.6, -0.6, t) * 0.5) * land, ice = max(smoothstep(-1.0, -4.0, warmest), smoothstep(-3.0, -8.0, t) * 0.45) * (1.0 - land);
  // in full colour
  vec3 full = pow(c.rgb, vec3(0.74)); full = mix(vec3(lum(full)), full, 1.38) * 1.12; vec3 sea = mix(vec3(0.085, 0.235, 0.46), vec3(0.24, 0.54, 0.78), smoothstep(0.17, 0.50, lum(c.rgb))); full = mix(sea, full, land); full = mix(full, vec3(0.93, 0.95, 0.98), max(snow, ice * 0.9)); full *= 1.0 + relief;
  // and as a pale chart: old paper for land, slate for the sea, with a breath of its own colour
  float tone = lum(pow(c.rgb, vec3(0.6))); vec3 paper = vec3(0.475, 0.462, 0.420) * (0.62 + 0.66 * tone); paper = mix(paper, pow(c.rgb, vec3(0.72)) * 0.92, 0.34); vec3 slate = mix(vec3(0.130, 0.205, 0.272), vec3(0.215, 0.325, 0.400), smoothstep(0.17, 0.50, lum(c.rgb)));
  vec3 pale = mix(slate, paper, land); pale = mix(pale, vec3(0.69, 0.72, 0.745), max(snow, ice * 0.7) * 0.85); pale *= 1.0 + relief * 0.8;
  vec3 col = mix(pale, full, seen);
  float w = fwidth(land), coast = w > 0.0 ? 1.0 - smoothstep(0.5, 1.5, abs(land - 0.5) / max(w, 0.02)) : 0.0; col = mix(col, mix(vec3(0.86, 0.83, 0.74), vec3(0.97, 0.95, 0.86), seen), coast * mix(0.62, 0.38, seen));
  float up = dot(h, uSun), night = smoothstep(0.10, -0.14, up); col *= mix(vec3(1.0), vec3(0.46, 0.52, 0.72), night);
  return col;
}`;

const SHEET_VERT = `#version 300 es
layout(location=0) in vec2 aFace; layout(location=1) in vec3 aOut; uniform vec4 uFlat; uniform vec2 uAt, uHalf; uniform vec3 uRight, uUp, uCut; uniform float uR, uCurl; out vec3 vOut; out float vOwn;
void main() { vec2 f = uFlat.xy * aFace.x + uFlat.zw * aFace.y + uAt, b = vec2(dot(aOut, uRight), -dot(aOut, uUp)) * uR, p = mix(f, b, uCurl); vOut = aOut; vOwn = dot(uCut, vec3(aFace, 1.0)); gl_Position = vec4(p.x / uHalf.x, -p.y / uHalf.y, 0.0, 1.0); }`;
const SHEET_FRAG = `#version 300 es
${CHART}
in vec3 vOut; in float vOwn; out vec4 o; void main() { if (vOwn < 0.0) discard; o = vec4(chart(normalize(vOut), 1.0), 1.0); }`;
const BALL_FRAG = `#version 300 es
${CHART}
in vec2 vAt; out vec4 o; uniform vec3 uRight, uUp, uEye; uniform vec2 uHalf; uniform float uR, uDot;
void main() {
  vec2 p = vAt * uHalf / uR; float r = length(p), w = uDot / uR, on = smoothstep(1.0 + w, 1.0 - w, r), nv = sqrt(max(1.0 - r * r, 0.0)); vec3 h = normalize(uRight * p.x + uUp * p.y + uEye * nv);
  // (a little darker toward the edge, so that it is round, and a breath of air along it)
  vec3 col = chart(h, nv) * mix(0.66, 1.0, smoothstep(0.0, 0.55, nv)); float day = 0.35 + 0.65 * smoothstep(-0.2, 0.3, dot(h, uSun)); col += vec3(0.20, 0.33, 0.50) * pow(1.0 - nv, 3.5) * 0.55 * day;
  float gap = max(r - 1.0, 0.0), air = (0.42 * exp(-gap / 0.012) + 0.20 * exp(-gap / 0.06)) * day; o = vec4(mix(vec3(0.42, 0.62, 0.86) * air, col, on), mix(air, 1.0, on));
}`;
/** Where you have been, from the cells of a face to its face of a cube map, softened. */
const SEEN_VERT = `#version 300 es
layout(location=0) in vec2 aFace; layout(location=1) in vec3 aOut; uniform mat3 uSide; out vec2 vFace; void main() { vFace = aFace; vec3 p = uSide * aOut; gl_Position = vec4(p.xy, 0.0, p.z); }`;
const SEEN_FRAG = `#version 300 es
precision highp float; in vec2 vFace; out vec4 o; uniform sampler2D uCells;
void main() { vec2 t = vFace * 0.5 + 0.5; float s = 0.0; for (int k = 0; k < 9; k++) s += texture(uCells, t + vec2(k % 3 - 1, k / 3 - 1) / ${CELLS.toFixed(1)}).r; o = vec4(smoothstep(0.05, 0.62, s / 9.0)); }`;

/** What each shader is told: asked for before there is anything to paint, as the page waits for the graphics card at the first of them. */
const ASKED = { ball: 'uColour uData uSeen uLamp uSun uPole uYear uRight uUp uHalf uR uEye uDot', sheet: 'uColour uData uSeen uLamp uSun uPole uYear uRight uUp uHalf uR uCurl uFlat uAt uCut', seen: 'uSide uCells' };
/** A face as a mesh: where each point is on it (-1..1), and the way out there. */
function faceSheet(gl, q) {
  const W = GRID + 1, data = new Float32Array(W * W * 5), index = new Uint16Array(GRID * GRID * 6); let o = 0, k = 0;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const u = i / GRID * 2 - 1, v = j / GRID * 2 - 1; data.set([u, v, ...outIn(q, u, v)], o); o += 5; }
  for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const a = j * W + i; index.set([a, a + 1, a + W, a + 1, a + W + 1, a + W], k); k += 6; }
  return mesh(gl, [2, 3], data, index);
}

/**
 * The chart, on a canvas of its own (`canvas`). `size`: how large each face is painted (1024 the full look). It is not there at once: call `work()` each frame till it is
 * `ready`, and on till it is `whole`. `failed` if this browser cannot do it.
 */
export function globeChart(size = 1024) {
  const canvas = document.createElement('canvas'); canvas.className = 'map-globe'; canvas.setAttribute('aria-hidden', 'true');
  const C = { canvas, ready: false, whole: false, failed: false, size }, gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) { C.failed = true; C.work = C.look = () => false; C.draw = C.end = () => {}; return C; }
  const cube = gl.TEXTURE_CUBE_MAP, flat = gl.TEXTURE_2D, faces = faceSquares(), S = { paint: paintProgram(gl), sheet: program(gl, SHEET_VERT, SHEET_FRAG, 'sheet'), ball: program(gl, WHOLE, BALL_FRAG, 'ball'), seen: program(gl, SEEN_VERT, SEEN_FRAG, 'seen') }, none = gl.createVertexArray();
  let steps = null, paint = null, waits = null, seen = null, cells = null, bytes = null, fb = null; const sheets = [], looked = [-1, -1, -1, -1, -1, -1];
  canvas.addEventListener('webglcontextlost', () => { C.ready = false; C.failed = true; });

  /** A step of making it ready; none while the graphics card is still busy with the last one, as it has the game to draw. Ready with a coarse painting, it goes on till it has the fine one too (`whole`). Says whether there is something new to be seen. */
  const most = Math.min(size, gl.getParameter(gl.MAX_CUBE_MAP_TEXTURE_SIZE)), sizes = most > 600 ? [128, most / 2, most] : [128, most]; // (six small squares first: a globe in soft colours is there at once)
  const start = () => { const s = sizes.shift(); S.paint.keep = sizes.length > 0; return paintSteps(gl, S.paint, fold, lie, s, GRID, false, Math.ceil(s / 128)); };
  C.work = () => {
    if (C.whole || C.failed) return false;
    try {
      if (waits) { if (gl.clientWaitSync(waits, gl.SYNC_FLUSH_COMMANDS_BIT, 0) === gl.TIMEOUT_EXPIRED) return false; gl.deleteSync(waits); waits = null; }
      if (steps) {
        const r = steps.next(); waits = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); if (!r.done) return false;
        if (paint) [paint.colour, paint.data].forEach((x) => gl.deleteTexture(x)); paint = r.value; steps = null; return C.ready;
      }
      if (!paint) { if (!Object.values(S).every((p) => p.done())) return false; for (const [k, names] of Object.entries(ASKED)) { S[k].use(); names.split(' ').forEach((n) => S[k].u(n)); } steps = start(); return false; }
      if (sheets.length < 6) { sheets.push(faceSheet(gl, faces[sheets.length])); return false; }
      if (!C.ready) {
        const some = (kind) => { for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(kind, k, v); };
        seen = gl.createTexture(); gl.bindTexture(cube, seen); gl.texStorage2D(cube, 1, gl.R8, SEEN, SEEN); some(cube); cells = gl.createTexture(); gl.bindTexture(flat, cells); gl.texStorage2D(flat, 1, gl.R8, CELLS, CELLS); some(flat); bytes = new Uint8Array(CELLS * CELLS); fb = gl.createFramebuffer();
        C.ready = true; C.look(); return true;
      }
      if (sizes.length) steps = start(); else C.whole = true;
    } catch (e) { console.warn('The globe of the map:', e); C.failed = true; }
    return false;
  };

  /** Take in what has been explored since it was last asked (systems/explored.js). Says whether anything was new. */
  C.look = () => {
    if (!C.ready) return false; const newest = [0, 0, 0, 0, 0, 0]; eachPiece((P) => { newest[P.face] = Math.max(newest[P.face], P.rev); }); let any = false;
    for (let f = 0; f < 6; f++) {
      if (looked[f] === newest[f]) continue; looked[f] = newest[f]; any = true; bytes.fill(0);
      eachPiece((P) => { if (P.face !== f) return; const x = P.col * SPAN, y = P.row * SPAN, w = Math.min(SPAN, CELLS - x), t = Math.min(SPAN, CELLS - y); for (let j = 0; j < t; j++) for (let i = 0; i < w; i++) { const k = j * SPAN + i; if ((P.bits[k >> 3] >> (k & 7)) & 1) bytes[(y + j) * CELLS + x + i] = 255; } });
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(flat, cells); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(flat, 0, 0, 0, CELLS, CELLS, gl.RED, gl.UNSIGNED_BYTE, bytes);
      const n = faces[f].f.n, side = n[0] * 2 + (n[1] < 0 ? 1 : 0), m = [0, 1, 2].flatMap((i) => { const e = [0, 0, 0]; e[i] = 1; return [...CUBE[side](e), i === n[0] ? n[1] : 0]; });
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + side, seen, 0); gl.viewport(0, 0, SEEN, SEEN); gl.disable(gl.BLEND);
      S.seen.use(); gl.uniformMatrix3fv(S.seen.u('uSide'), false, m); gl.uniform1i(S.seen.u('uCells'), 0); sheets[f].draw(); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    return any;
  };

  /** Draw it as an eye sees it (ui/mapsheet.js), `w` x `h` points large with `dots` pixels to a point; `sun`: the way out to where the sun stands overhead; `year`: the time of the year by it. */
  C.draw = (V, w, h, dots, sun, year) => {
    if (!C.ready) return; const W = Math.max(1, Math.round(w * dots)), H = Math.max(1, Math.round(h * dots)); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.BLEND);
    const P = V.curl >= 1 ? S.ball : S.sheet, R = BALL * V.scale; P.use();
    [['uColour', paint.colour], ['uData', paint.data], ['uSeen', seen]].forEach(([name, t], k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(cube, t); gl.uniform1i(P.u(name), k); });
    const l = [0, 1, 2].map((i) => V.h[i] * 0.72 - V.right[i] * 0.48 + V.up[i] * 0.5); gl.uniform3fv(P.u('uLamp'), l); gl.uniform3fv(P.u('uSun'), sun); gl.uniform3fv(P.u('uPole'), POLE); gl.uniform1f(P.u('uYear'), year);
    gl.uniform3fv(P.u('uRight'), V.right); gl.uniform3fv(P.u('uUp'), V.up); gl.uniform2f(P.u('uHalf'), w / 2, h / 2); gl.uniform1f(P.u('uR'), R);
    if (P === S.ball) { gl.uniform3fv(P.u('uEye'), V.h); gl.uniform1f(P.u('uDot'), 1 / dots); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); return; }
    gl.uniform1f(P.u('uCurl'), V.curl); const far = Math.hypot(w, h) / 2 * 1.4;
    for (const { face, q, cut, m } of V.squares()) {
      const x = [m[0] * HALF, m[1] * HALF, m[2] * HALF, m[3] * HALF]; if (Math.hypot(m[4], m[5]) > far + Math.hypot(x[0], x[1]) * 1.42) continue; // (out of the picture)
      let own = [0, 0, 1]; if (cut) { const at = (u, v) => { const s = fold.placedIn(q, u * HALF, v * HALF); return cut[0] * s.x + cut[1] * s.z + cut[2]; }, o = at(0, 0); own = [at(1, 0) - o, at(0, 1) - o, o]; }
      gl.uniform4fv(P.u('uFlat'), x); gl.uniform2f(P.u('uAt'), m[4], m[5]); gl.uniform3fv(P.u('uCut'), own); sheets[face].draw();
    }
  };
  /** Give everything back. */
  C.end = () => { C.ready = false; C.failed = true; canvas.remove(); const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); };
  return C;
}
